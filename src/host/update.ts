// Cockpit's updater (see src/core/update.ts). One copy of the view (the
// owner) asks GitHub once a day for the newest release and, when Settings
// say so, installs a newer one by itself. Moving the new files in makes
// Herdr reload the mod; the new version then says it was updated (the old one
// leaves a note in update.json first). Every copy redraws when it publishes.

import * as fs from "fs/promises";
import type { AsyncContext } from "gpui-kit";
import { checking, exec, notify, readTextFile, window as herdrWindow, writeTextFile } from "herdr";
import {
  ASSET,
  CHECK_AGAIN_MS,
  CHECK_EVERY_MS,
  DEV_COPY_TEST,
  FIRST_CHECK_MS,
  INSTALL_ERRORS,
  isNewer,
  isRelease,
  MAX_SWAP_TRIES,
  LATEST_URL,
  LIST_URL,
  newsSince,
  parseRelease,
  RELEASES_PAGE,
  RETRY_CHECK_MS,
  RETRY_INSTALL_MS,
  SUMS,
  sumFor,
  SWAP_BUSY,
  SWAP_SCRIPT,
  SWAP_WAIT_MS,
  UNPACK_SCRIPT,
  versionOf,
  type Release,
} from "../core/update.ts";
import { paths } from "./env.ts";
import { Jobs } from "./jobs.ts";

/** Sent with every request to GitHub, which asks for one: a name, nothing about the person. */
const USER_AGENT = "herdr-cockpit";
/** How long GitHub may take to answer, s: when somebody waits for it, and for the news after an update. */
const ANSWER_SEC = 20;
const NEWS_SEC = 8;
/** How long the note after an update shows: about one version, and about several. */
const NOTE_MS = 10_000;
const LONG_NOTE_MS = 20_000;

export type UpdateStatus =
  | "starting"
  | "checking"
  | "current"
  | "none"
  | "available"
  | "installing"
  | "updated"
  | "failed"
  | "unreachable";

/** What's worth keeping of a newer release, to show until it's installed. */
type Found = Pick<Release, "version" | "url" | "summary">;

/** What Settings shows about updates. */
export interface UpdateInfo {
  /** This copy's version, from its mod.json. */
  version: string | null;
  status: UpdateStatus;
  /** The newest release, while it's newer than this copy. */
  latest: Found | null;
  /** When GitHub last answered, ms. */
  checkedAt: number | null;
  /** Why the last check or install didn't work. */
  error: string | null;
  /** The version that failed to install. */
  failedVersion: string | null;
  /** A link or a git checkout: a developer's copy, which never installs. */
  dev: boolean;
  /** The version this one was updated from, and its notes, after an update. */
  updatedFrom: string | null;
  notesUrl: string | null;
}

export interface UpdateOptions {
  check: boolean;
  auto: boolean;
}

/** update.json: when GitHub answered, and with what, a failed install, a swap under way, and what was just installed. */
interface Saved {
  checkedAt?: number;
  /** A newer release that waits for a click: the next look at GitHub is a day away, and Herdr may start again before. */
  found?: Found;
  failed?: { version: string; at: number; why: string };
  /** A swap under way, and how often a start has tried to finish it. */
  swapping?: { to: string; at: number; tries: number };
  updated?: { from: string; to: string; at: number; url: string; summary: string; told: boolean };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const num = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;
const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

/** update.json, keeping only the parts that have the right shape: a damaged file is no worse than none. */
function parseSaved(text: string | null): Saved {
  let v: unknown;
  try {
    v = text === null ? null : JSON.parse(text);
  } catch {
    return {};
  }
  if (!isObj(v)) return {};
  const out: Saved = {};
  const checkedAt = num(v.checkedAt);
  if (checkedAt !== undefined) out.checkedAt = checkedAt;
  const n = isObj(v.found) ? v.found : null;
  const nVersion = str(n?.version);
  if (nVersion !== undefined)
    out.found = { version: nVersion, url: str(n?.url) ?? "", summary: str(n?.summary) ?? "" };
  const f = isObj(v.failed) ? v.failed : null;
  const fVersion = str(f?.version);
  const fAt = num(f?.at);
  if (fVersion !== undefined && fAt !== undefined)
    out.failed = { version: fVersion, at: fAt, why: str(f?.why) ?? "it failed" };
  const w = isObj(v.swapping) ? v.swapping : null;
  const wTo = str(w?.to);
  if (wTo !== undefined) out.swapping = { to: wTo, at: num(w?.at) ?? 0, tries: num(w?.tries) ?? 0 };
  const u = isObj(v.updated) ? v.updated : null;
  const uFrom = str(u?.from);
  const uTo = str(u?.to);
  if (uFrom !== undefined && uTo !== undefined) {
    out.updated = {
      from: uFrom,
      to: uTo,
      at: num(u?.at) ?? 0,
      url: str(u?.url) ?? "",
      summary: str(u?.summary) ?? "",
      told: u?.told === true,
    };
  }
  return out;
}

/** Downloads `url` to `to`; whether it worked. */
async function download(url: string, to: string): Promise<boolean> {
  const r = await exec("curl", ["-fsSL", "-m", "120", "-A", USER_AGENT, "-o", to, url], {
    timeout: 150_000,
  }).catch(() => null);
  return r !== null && r.code === 0;
}

class Updater {
  private readonly jobs = new Jobs();
  private owner: object | null = null;
  /** Settings let Cockpit ask GitHub by itself. */
  private asks = false;
  private startedAt = 0;
  private started = false;
  /** A start whose reads failed (right after a reload, say) is tried again from this time. */
  private startAgainAt = 0;
  private startTries = 0;
  private busy = false;
  /** Checks now, from Settings or `cockpit.update`; `install` installs whatever it finds. */
  private wanted: { install: boolean } | null = null;
  /** GitHub couldn't be reached: not asked again before this (ms). */
  private retryAt = 0;
  /** A swap another copy was busy with: looked at again from this time (ms). */
  private swapAt = 0;
  /** A check cut short (its copy closed): asked again from this time (ms), waiting longer each time. */
  private againAt = 0;
  private againDelay = CHECK_AGAIN_MS;
  private saved: Saved = {};
  private info: UpdateInfo = {
    version: null,
    status: "starting",
    latest: null,
    checkedAt: null,
    error: null,
    failedVersion: null,
    dev: false,
    updatedFrom: null,
    notesUrl: null,
  };
  private waiters: Array<() => void> = [];

  changed(): Promise<void> {
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  private publish(): void {
    const waiting = this.waiters;
    this.waiters = [];
    for (const wake of waiting) wake();
  }

  get state(): UpdateInfo {
    return this.info;
  }

  /** A newer version waits for a click (or failed): Settings in the panel's menu shows a dot. */
  get waiting(): boolean {
    return !this.info.dev && (this.info.status === "available" || this.info.status === "failed");
  }

  detach(view: object): void {
    this.jobs.release(view);
    if (this.owner === view) this.owner = null;
  }

  /** Checks GitHub at the next tick; `install` installs a newer version even with that switched off. */
  checkNow(install: boolean): void {
    this.wanted = { install };
    this.retryAt = 0;
    this.publish();
  }

  /** The notes of the newer version that's out, or else of the one just installed. */
  notesUrl(): string | null {
    return this.info.latest?.url ?? this.info.notesUrl;
  }

  private set(patch: Partial<UpdateInfo>): void {
    this.info = { ...this.info, ...patch };
    this.publish();
  }

  private file(): string {
    return `${paths().configDir}/update.json`;
  }

  private work(): string {
    return `${paths().configDir}/update`;
  }

  /**
   * Changes update.json: reads it, applies `edit` and writes it back only if
   * it hasn't changed since (another try if it has), so what this copy has in
   * memory never overwrites more than the change itself.
   */
  private async change(edit: (s: Saved) => void): Promise<void> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = await readTextFile(this.file()).catch(() => null);
      const next = parseSaved(current);
      edit(next);
      try {
        await fs.mkdir(paths().configDir, { recursive: true });
        await writeTextFile(this.file(), `${JSON.stringify(next, null, 2)}\n`, current);
        this.saved = next;
        return;
      } catch {
        // Changed underneath (or unreadable for a moment): read it again.
      }
    }
    // Not saved: kept in memory at least.
    edit(this.saved);
  }

  /** Called by every copy every second; only the owner works. */
  tick(view: object, cx: AsyncContext, opts: UpdateOptions, modName: string): void {
    if (checking()) return;
    if (this.owner !== null && this.owner !== view) return;
    this.owner = view;
    this.asks = opts.check;
    if (this.busy) return;
    const run = (body: () => Promise<void>, end: () => void = () => {}) => {
      this.busy = true;
      this.jobs.run(view, cx, body, () => {
        this.busy = false;
        end();
      });
    };
    /** A swap cut short is looked at again, like one that another copy is busy with. */
    const swapLater = () => {
      if (this.saved.swapping && this.swapAt === 0) this.swapAt = Date.now() + SWAP_WAIT_MS;
    };
    const now = Date.now();
    if (!this.started) {
      if (this.startedAt === 0) this.startedAt = now;
      if (now < this.startAgainAt) return;
      // Marked when it's done, not before: one cut short is made again.
      run(async () => {
        this.started = await this.start(modName).catch(() => true);
      });
      return;
    }
    if (this.swapAt > 0 && now >= this.swapAt) {
      this.swapAt = 0;
      run(() => this.finishSwap(modName), swapLater);
      return;
    }
    if (this.saved.swapping) return;
    if (herdrWindow()?.visible === false && this.wanted === null) return;
    const again = this.againAt > 0 && now >= this.againAt;
    const due =
      opts.check &&
      now - this.startedAt >= FIRST_CHECK_MS &&
      now >= this.retryAt &&
      now - (this.saved.checkedAt ?? 0) >= CHECK_EVERY_MS;
    if (this.wanted === null && !due && !again) return;
    const manual = this.wanted?.install === true;
    this.wanted = null;
    this.againAt = 0;
    let finished = false;
    run(
      async () => {
        await this.checkAndInstall(opts.auto || manual, manual);
        finished = true;
      },
      () => {
        if (finished) return;
        swapLater();
        // Cut short (its copy closed, a layout switch say) or it failed
        // unexpectedly: look again later, longer each time.
        if (!this.saved.swapping) {
          this.againAt = Date.now() + this.againDelay;
          this.againDelay = Math.min(this.againDelay * 4, RETRY_CHECK_MS);
        }
        if (this.info.status === "checking" || this.info.status === "installing")
          this.set({ status: this.info.version ? "current" : "starting" });
      },
    );
  }

  /**
   * This copy's version, whether it's a developer's, and a word about an update
   * just installed. False when it couldn't read them yet and should be asked again.
   */
  private async start(modName: string): Promise<boolean> {
    const dir = paths().modDir;
    // Its own mod.json is always there: when it can't be read, nothing read
    // now can be trusted (it happens for a moment after a reload), so try again.
    if ((await this.ownVersion()) === null && this.startTries < 5) {
      this.startTries++;
      this.startAgainAt = Date.now() + 3000;
      return false;
    }
    const text = await readTextFile(this.file()).catch(() => null);
    if (text === null && this.startTries < 5 && (await fs.exists(this.file()).catch(() => false))) {
      this.startTries++;
      this.startAgainAt = Date.now() + 3000;
      return false;
    }
    const dev = await exec("sh", ["-c", `if ${DEV_COPY_TEST}; then echo dev; fi`, "sh", dir], {
      timeout: 5000,
    })
      .then((r) => r.stdout.trim() === "dev")
      .catch(() => false);
    this.saved = parseSaved(text);
    this.info = {
      ...this.info,
      dev,
      checkedAt: this.saved.checkedAt ?? null,
      status: "current",
    };
    await (this.saved.swapping ? this.finishSwap(modName) : this.settle(modName));
    return true;
  }

  /** This copy's version, from its mod.json; null when it can't be read. */
  private async ownVersion(): Promise<string | null> {
    return versionOf(await readTextFile(`${paths().modDir}/mod.json`).catch(() => null));
  }

  /** Reads this copy's version and says so once if it's the one just installed. */
  private async settle(modName: string): Promise<void> {
    const version = await this.ownVersion();
    const u = this.saved.updated;
    const fresh = u !== undefined && u.to === version;
    // A failure counts while that version is still ahead of this one.
    const failed =
      this.saved.failed && version !== null && isNewer(this.saved.failed.version, version)
        ? this.saved.failed
        : null;
    const found = this.saved.found;
    const latest = found && version !== null && isNewer(found.version, version) ? found : null;
    this.set({
      version,
      latest,
      // What's still to do goes before what was done: this version may be an update itself.
      status: failed ? "failed" : latest ? "available" : fresh ? "updated" : "current",
      updatedFrom: fresh ? u.from : null,
      notesUrl: fresh ? u.url : null,
      error: failed ? failed.why : null,
      failedVersion: failed ? failed.version : null,
    });
    if (u && fresh && !u.told) await this.tell(u, modName);
  }

  /** Says once what an update brought, with the versions it skipped. */
  private async tell(u: NonNullable<Saved["updated"]>, modName: string): Promise<void> {
    const list = this.asks ? await this.getJson(LIST_URL, NEWS_SEC) : null;
    const news = newsSince(list, u.from, u.to);
    const several = news !== null && news.versions > 1;
    const url = several ? RELEASES_PAGE : u.url;
    this.set({ notesUrl: url });
    notify({
      title: `Cockpit updated to ${u.to}`,
      body: news?.text || u.summary || "Click for what's new.",
      level: "success",
      timeout: several ? LONG_NOTE_MS : NOTE_MS,
      action: { name: `${modName}.whatsnew` },
    });
    await this.change((s) => {
      if (s.updated?.to === u.to) Object.assign(s.updated, { told: true, url });
    });
  }

  /**
   * Finishes a swap that was cut short or that another copy is busy with. A
   * failed swap puts the old files back, which reloads the mod, possibly before
   * the failure is noted: tries are counted first, so that can't go on forever.
   * Every reload of the update itself comes by here too, so one that finds
   * nothing left to do is no try.
   */
  private async finishSwap(modName: string): Promise<void> {
    const swapping = this.saved.swapping;
    if (!swapping) return;
    if (await this.filesLeft()) {
      if (swapping.tries >= MAX_SWAP_TRIES) {
        await this.fail(swapping.to, "its files couldn't be moved in");
        return;
      }
      await this.change((s) => {
        if (s.swapping) s.swapping.tries++;
      });
      this.set({ status: "installing", latest: null });
      const r = await exec("sh", ["-c", SWAP_SCRIPT, "sh", paths().modDir, this.work()], {
        timeout: 120_000,
      }).catch(() => null);
      if (r?.code === SWAP_BUSY) {
        this.swapAt = Date.now() + SWAP_WAIT_MS;
        return;
      }
      if (!r || r.code !== 0) {
        await this.fail(
          swapping.to,
          INSTALL_ERRORS[r?.code ?? -1] ?? "its files couldn't be moved in",
        );
        return;
      }
    }
    await this.change((s) => {
      delete s.swapping;
    });
    await this.settle(modName);
  }

  /** Whether an update still has files to move in: the script takes their folder away last. */
  private async filesLeft(): Promise<boolean> {
    return exec("sh", ["-c", '[ -d "$1" ]', "sh", `${this.work()}/new`], { timeout: 5000 })
      .then((r) => r.code === 0)
      .catch(() => true);
  }

  /**
   * Asks GitHub for the newest release; installs it when it's newer and
   * `install` allows. A version that failed to install waits a few hours
   * before the next try by itself; asked by hand (`manual`) it tries at once.
   */
  private async checkAndInstall(install: boolean, manual: boolean): Promise<void> {
    this.set({ status: "checking", error: null });
    const answer = await this.getJson(LATEST_URL);
    if (answer === null) {
      this.retryAt = Date.now() + RETRY_CHECK_MS;
      // One found before still waits.
      if (this.info.latest && !manual) this.set({ status: "available" });
      else this.set({ status: "unreachable", error: "couldn't reach GitHub" });
      return;
    }
    this.againDelay = CHECK_AGAIN_MS;
    const checkedAt = Date.now();
    const current = this.info.version;
    // GitHub answers 404 until the first release is out.
    const release = answer === "missing" ? null : parseRelease(answer);
    const newer = release !== null && current !== null && isNewer(release.version, current);
    await this.change((s) => {
      s.checkedAt = checkedAt;
      if (newer) s.found = { version: release.version, url: release.url, summary: release.summary };
      else delete s.found;
    });
    if (!newer) {
      this.set({
        status: answer === "missing" ? "none" : this.info.updatedFrom ? "updated" : "current",
        checkedAt: this.saved.checkedAt,
        latest: null,
        error: null,
        failedVersion: null,
      });
      return;
    }
    this.set({ status: "available", latest: release, checkedAt: this.saved.checkedAt });
    if (!install || this.info.dev) return;
    const failed = this.saved.failed;
    if (
      !manual &&
      failed?.version === release.version &&
      Date.now() - failed.at < RETRY_INSTALL_MS
    ) {
      this.set({ status: "failed", error: failed.why, failedVersion: failed.version });
      return;
    }
    await this.install(release, current);
  }

  /** GitHub's answer as JSON; "missing" for a 404; null when it couldn't be read. */
  private async getJson(url: string, seconds = ANSWER_SEC): Promise<unknown> {
    const r = await exec(
      "curl",
      [
        "-sS",
        "-m",
        String(seconds),
        "-A",
        USER_AGENT,
        "-H",
        "Accept: application/vnd.github+json",
        "-w",
        "\\n@@%{http_code}",
        url,
      ],
      { timeout: 30_000 },
    ).catch(() => null);
    if (r === null) {
      // No curl: Herdr's own fetch.
      try {
        const res = await fetch(url, {
          headers: { Accept: "application/vnd.github+json", "User-Agent": USER_AGENT },
        });
        if (res.status === 404) return "missing";
        return res.ok ? await res.json() : null;
      } catch {
        return null;
      }
    }
    const at = r.stdout.lastIndexOf("\n@@");
    if (at < 0) return null;
    const code = Number(r.stdout.slice(at + 3).trim());
    if (code === 404) return "missing";
    if (code !== 200) return null;
    try {
      return JSON.parse(r.stdout.slice(0, at));
    } catch {
      return null;
    }
  }

  private async fail(version: string, why: string): Promise<void> {
    await this.change((s) => {
      s.failed = { version, at: Date.now(), why };
      delete s.updated;
      delete s.swapping;
    });
    this.set({ status: "failed", error: why, failedVersion: version });
  }

  private async install(release: Release, from: string): Promise<void> {
    const dir = paths().modDir;
    const work = this.work();
    this.set({ status: "installing", error: null });
    await fs.mkdir(work, { recursive: true }).catch(() => null);
    const tarball = `${work}/${ASSET}`;
    const sumsFile = `${work}/${SUMS}`;
    if (!(await download(release.asset, tarball)) || !(await download(release.sums, sumsFile))) {
      await this.fail(release.version, "the download didn't finish");
      return;
    }
    const sum = sumFor((await readTextFile(sumsFile).catch(() => null)) ?? "", ASSET);
    if (sum === null) {
      await this.fail(release.version, "the release has no SHA-256 sum for its download");
      return;
    }
    const unpacked = await exec("sh", ["-c", UNPACK_SCRIPT, "sh", dir, work, tarball, sum], {
      timeout: 60_000,
    }).catch(() => null);
    if (unpacked?.code === SWAP_BUSY) {
      this.set({ status: "available" });
      return;
    }
    if (!unpacked || unpacked.code !== 0) {
      await this.fail(
        release.version,
        INSTALL_ERRORS[unpacked?.code ?? -1] ?? "it couldn't be unpacked",
      );
      return;
    }
    const modJson = await readTextFile(`${work}/new/cockpit/mod.json`).catch(() => null);
    if (!isRelease(modJson, release.version)) {
      await this.fail(release.version, INSTALL_ERRORS[13] ?? "it isn't a Cockpit release");
      return;
    }
    // Left for the new version, which says it was updated once Herdr reloads
    // it, and for the next start, which finishes a swap cut short.
    await this.change((s) => {
      s.updated = {
        from,
        to: release.version,
        at: Date.now(),
        url: release.url,
        summary: release.summary,
        told: false,
      };
      s.swapping = { to: release.version, at: Date.now(), tries: 0 };
      delete s.failed;
    });
    const swapped = await exec("sh", ["-c", SWAP_SCRIPT, "sh", dir, work], {
      timeout: 120_000,
    }).catch(() => null);
    if (swapped?.code === SWAP_BUSY) {
      this.swapAt = Date.now() + SWAP_WAIT_MS;
      return;
    }
    if (!swapped || swapped.code !== 0) {
      await this.fail(
        release.version,
        INSTALL_ERRORS[swapped?.code ?? -1] ?? "its files couldn't be moved in",
      );
      return;
    }
    await this.change((s) => {
      delete s.swapping;
    });
    // Herdr reloads the mod now; until it does, this copy says so.
    this.set({
      status: "updated",
      version: release.version,
      updatedFrom: from,
      notesUrl: release.url,
      latest: null,
    });
  }
}

export const updater = new Updater();
