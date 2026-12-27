// Daily use (see core/history.ts): reads what's new in the transcripts every
// few minutes and keeps the totals in days.json. Each pass is one
// read-count-write of that file, written only if nobody wrote it since it
// was read (another Herdr window counting too): otherwise this pass's counts
// are dropped and read again next time, so nothing is counted twice.

import * as fs from "fs/promises";
import { exec, readTextFile, writeTextFile } from "herdr";
import {
  addCost,
  countEvents,
  dayKey,
  emptyHistory,
  endPass,
  HISTORY_SCRIPT,
  parseHistory,
  parseHistoryRecord,
  pruneHistory,
  SCAN_DAYS,
  serializeHistory,
  transcriptAt,
  type History,
} from "../core/history.ts";
import { BoundedSet } from "../core/speed.ts";
import { nextOffset, parseTailOutput, type UsageEvent } from "../core/transcript.ts";
import { paths } from "./env.ts";

const READ_CAP = 4 * 1024 * 1024;
/** Read in one pass at most: the first scan takes several, a moment apart. */
const PASS_BYTES = 24 * 1024 * 1024;
/** How often to look for new lines once the past is read; and while the CO₂ page is open. */
const EVERY_MS = 5 * 60_000;
const OPEN_EVERY_MS = 60_000;
/** The page was drawn this recently (it is every 5 s): it's open. */
const LOOK_MS = 10_000;
/** Between the passes of the first scan. */
const SCAN_GAP_MS = 2_000;
/** After a pass that failed to read or save. */
const RETRY_MS = 60_000;
/** Slack on when the last pass listed the transcripts. */
const LIST_SLACK_SEC = 120;

interface CostSeen {
  sid: string;
  usd: number;
  at: number;
}

export class DailyUse {
  /** What days.json held after the last pass, for the charts; null before the first load. */
  history: History | null = null;
  /** A pass is running (cleared by the job that runs it, however it stops). */
  busy = false;
  private next = 0;
  private lastPass = 0;
  private lookingAt = 0;
  /** Message ids counted in this run, against one message counted from two transcripts. */
  private readonly counted = new BoundedSet<string>(40_000);
  /** Session totals seen since the last save, oldest first. */
  private costs: CostSeen[] = [];

  private file(): string {
    return `${paths().configDir}/days.json`;
  }

  async load(): Promise<void> {
    this.history = parseHistory(await readTextFile(this.file()).catch(() => null));
  }

  /** The CO₂ page shows the counts, so they should be fresh. */
  looking(): void {
    this.lookingAt = Date.now();
  }

  due(nowMs: number): boolean {
    if (this.busy) return false;
    const open = nowMs - this.lookingAt < LOOK_MS;
    return nowMs >= (open ? Math.min(this.next, this.lastPass + OPEN_EVERY_MS) : this.next);
  }

  /** A session's running cost, from its status line. */
  noteCost(sid: string, usd: number | null, at: number): void {
    if (usd === null || !Number.isFinite(usd)) return;
    const last = this.costs.findLast((c) => c.sid === sid);
    // One per session and day is enough, unless the total went down (started over).
    if (last && last.at <= at && usd >= last.usd && dayKey(last.at) === dayKey(at)) {
      last.usd = usd;
      last.at = at;
      return;
    }
    this.costs.push({ sid, usd, at });
    if (this.costs.length > 5000) this.costs.shift();
  }

  /** Reads what's new in the transcripts under `claudeDir` and saves the counts. */
  async pass(claudeDir: string): Promise<void> {
    const startMs = Date.now();
    const now = startMs / 1000;
    this.lastPass = startMs;
    const file = this.file();
    const text = await readTextFile(file).catch(() => null);
    const h = parseHistory(text) ?? emptyHistory(now);
    // The first time, a month of transcripts; then those written since the last pass.
    const minutes = h.scanned
      ? Math.min(SCAN_DAYS * 1440, Math.ceil((now - h.listedAt + LIST_SLACK_SEC) / 60))
      : SCAN_DAYS * 1440;
    const found = await exec(
      "find",
      [`${claudeDir}/projects`, "-type", "f", "-name", "*.jsonl", "-mmin", `-${minutes}`],
      { timeout: 30_000 },
    ).catch(() => null);
    if (found === null) {
      this.next = startMs + RETRY_MS;
      return;
    }
    const listed = found.stdout.split("\n").filter((l) => l.startsWith("/"));
    const fresh = new Set<string>();
    const seen = {
      has: (id: string) => this.counted.has(id) || fresh.has(id),
      add: (id: string) => fresh.add(id),
    };
    let budget = PASS_BYTES;
    let whole = true;
    for (const path of listed) {
      if (budget <= 0) {
        whole = false;
        break;
      }
      budget -= await this.readFile(h, path, now, budget, seen);
    }
    if (budget <= 0) whole = false;
    if (whole) endPass(h, now);
    const costs = this.costs;
    this.costs = [];
    for (const c of costs) addCost(h, c.sid, c.usd, c.at);
    pruneHistory(h, now);
    const out = serializeHistory(h);
    try {
      if (out !== text) {
        await fs.mkdir(paths().configDir, { recursive: true });
        await writeTextFile(file, out, text);
      }
      for (const id of fresh) this.counted.add(id);
      this.history = h;
      this.next = startMs + (whole ? EVERY_MS : SCAN_GAP_MS);
    } catch {
      // Written by another window since it was read: count again from what it saved.
      this.costs = [...costs, ...this.costs];
      this.next = startMs + SCAN_GAP_MS;
    }
  }

  /** Counts one transcript from its mark, up to `budget` bytes; the bytes read. */
  private async readFile(
    h: History,
    path: string,
    now: number,
    budget: number,
    seen: { has(id: string): boolean; add(id: string): unknown },
  ): Promise<number> {
    const transcript = transcriptAt(path);
    const { key } = transcript;
    // Found after the first scan, a transcript counts from when the last pass
    // looked: what it holds from before was copied from another (a fork).
    const from = h.scanned ? h.listedAt - LIST_SLACK_SEC : 0;
    let read = 0;
    for (;;) {
      const at = h.files[key]?.at ?? 0;
      const cap = Math.min(READ_CAP, budget - read);
      if (cap <= 0) return read;
      const r = await exec("sh", ["-c", HISTORY_SCRIPT, "sh", path, String(at), String(cap)], {
        timeout: 30_000,
      }).catch(() => null);
      if (!r || r.code !== 0) return read;
      const chunk = parseTailOutput(r.stdout);
      if (!chunk) return read;
      // Shorter than counted: written anew, so it counts as found now.
      if (chunk.start < at) delete h.files[key];
      const events = chunk.lines.map(parseHistoryRecord).filter((e): e is UsageEvent => e !== null);
      const next = nextOffset(chunk, READ_CAP);
      countEvents(h, transcript, events, next, now, from, seen);
      read += Math.max(chunk.length, 1);
      if (next <= chunk.start || next >= chunk.size) return read;
    }
  }
}
