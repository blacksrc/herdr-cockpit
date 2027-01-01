// Daily use and the logbook (see core/history.ts and core/logbook.ts): reads
// what's new in the transcripts every few minutes and keeps the totals in
// days.json and logbook.json. Each pass is one read-count-write of both files.
// A file is written only if nobody wrote it since it was read (another Herdr
// window counting too): otherwise this pass's counts for it are dropped and
// read again next time, so nothing is counted twice.

import * as fs from "fs/promises";
import { exec, readTextFile, writeTextFile } from "herdr";
import {
  COUNT_SCRIPT,
  parseFound,
  transcriptAt,
  type Found,
  type Marks,
  type Seen,
  type Transcript,
} from "../core/counting.ts";
import {
  addCost,
  countEvents,
  dayKey,
  emptyHistory,
  endPass,
  parseHistory,
  pruneHistory,
  SCAN_DAYS,
  serializeHistory,
  type History,
} from "../core/history.ts";
import {
  countFound,
  emptyLogbook,
  endLogbookPass,
  parseLogbook,
  pruneLogbook,
  serializeLogbook,
  type Logbook,
} from "../core/logbook.ts";
import { BoundedSet } from "../core/speed.ts";
import { nextOffset, parseTailOutput } from "../core/transcript.ts";
import { paths } from "./env.ts";
import { createPrivate } from "./private-file.ts";

const READ_CAP = 4 * 1024 * 1024;
/** Read in one pass at most: the first scan takes several, a moment apart. */
const PASS_BYTES = 24 * 1024 * 1024;
/** How often to look for new lines once the past is read; and while a page shows the counts. */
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
/** Message ids kept of those counted in this run. */
const RUN_IDS = 40_000;

interface CostSeen {
  sid: string;
  usd: number;
  at: number;
}

/** One of the two counts, during a pass. */
interface Tally {
  marks: Marks;
  count(transcript: Transcript, found: Found, next: number): void;
}

/** Message ids counted in this run or, until they're saved, in this pass. */
class PassIds implements Seen {
  private readonly fresh = new Set<string>();
  constructor(private readonly counted: BoundedSet<string>) {}
  has(id: string): boolean {
    return this.counted.has(id) || this.fresh.has(id);
  }
  add(id: string): void {
    this.fresh.add(id);
  }
  saved(): void {
    for (const id of this.fresh) this.counted.add(id);
  }
}

export class DailyUse {
  /** What days.json held after the last pass, with the costs seen since, for the charts; null before the first load. */
  history: History | null = null;
  /** The same for logbook.json, and its page. */
  logbook: Logbook | null = null;
  /** A pass is running (cleared by the job that runs it, however it stops). */
  busy = false;
  private next = 0;
  /** Asked for while a pass runs: another one follows at once. */
  private again = false;
  private lastPass = 0;
  private lookingAt = 0;
  /** Against one message counted from two transcripts. */
  private readonly countedDays = new BoundedSet<string>(RUN_IDS);
  private readonly countedBook = new BoundedSet<string>(RUN_IDS);
  /** Session totals seen since the last save, oldest first. */
  private costs: CostSeen[] = [];

  private file(name: "days" | "logbook"): string {
    return `${paths().configDir}/${name}.json`;
  }

  private read(name: "days" | "logbook"): Promise<string | null> {
    return readTextFile(this.file(name)).catch(() => null);
  }

  async load(): Promise<void> {
    this.show(parseHistory(await this.read("days")));
    this.logbook = parseLogbook(await this.read("logbook"));
  }

  /** What was spent since the file was saved counts right away. */
  private show(h: History | null): void {
    if (h) for (const c of this.costs) addCost(h, c.sid, c.usd, c.at);
    this.history = h;
  }

  /** A page shows the counts, so they should be fresh. */
  looking(): void {
    this.lookingAt = Date.now();
  }

  /** The next pass comes at once. */
  soon(): void {
    this.next = 0;
    this.again = this.busy;
  }

  /** The next pass starts this long after the last one did, unless it's wanted at once. */
  private wait(ms: number): void {
    this.next = this.again ? 0 : this.lastPass + ms;
  }

  due(nowMs: number): boolean {
    if (this.busy) return false;
    const open = nowMs - this.lookingAt < LOOK_MS;
    return nowMs >= (open ? Math.min(this.next, this.lastPass + OPEN_EVERY_MS) : this.next);
  }

  /** A session's running cost, from its status line. */
  noteCost(sid: string, usd: number | null, at: number): void {
    if (usd === null || !Number.isFinite(usd)) return;
    if (this.history) {
      // Where a new session starts from is saved soon: what it costs would be lost without.
      if (this.history.costs[sid] === undefined) this.soon();
      addCost(this.history, sid, usd, at);
    }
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
    this.again = false;
    const daysText = await this.read("days");
    const bookText = await this.read("logbook");
    const h = parseHistory(daysText) ?? emptyHistory(now);
    const b = parseLogbook(bookText) ?? emptyLogbook();
    // The first time, a month of transcripts; then those written since the last pass.
    const since = now - Math.min(h.listedAt, b.listedAt) + LIST_SLACK_SEC;
    const minutes = Math.min(SCAN_DAYS * 1440, Math.ceil(since / 60));
    const listing = await exec(
      "find",
      // -H: the folder may be a link to where they really are.
      ["-H", `${claudeDir}/projects`, "-type", "f", "-name", "*.jsonl", "-mmin", `-${minutes}`],
      { timeout: 30_000 },
    ).catch(() => null);
    if (listing === null) {
      this.wait(RETRY_MS);
      return;
    }
    // Found after the first scan, a transcript counts from when the last pass
    // looked: what it holds from before was copied from another (a fork).
    const from = (c: History | Logbook) => Math.max(0, c.listedAt - LIST_SLACK_SEC);
    const [daysFrom, bookFrom] = [from(h), from(b)];
    const daysIds = new PassIds(this.countedDays);
    const bookIds = new PassIds(this.countedBook);
    const tallies: Tally[] = [
      {
        marks: h.files,
        count: (t, { events }, next) => countEvents(h, t, events, next, now, daysFrom, daysIds),
      },
      {
        marks: b.files,
        count: (t, found, next) => countFound(b, t, found, next, now, bookFrom, bookIds),
      },
    ];
    let budget = PASS_BYTES;
    let whole = true;
    for (const path of listing.stdout.split("\n").filter((l) => l.startsWith("/"))) {
      if (budget <= 0) {
        whole = false;
        break;
      }
      budget -= await this.readFile(tallies, path, budget);
    }
    if (budget <= 0) whole = false;
    if (whole) {
      endPass(h, now);
      endLogbookPass(b, now);
    }
    const costs = this.costs;
    this.costs = [];
    for (const c of costs) addCost(h, c.sid, c.usd, c.at);
    pruneHistory(h, now);
    pruneLogbook(b, now);

    const daysSaved = await this.save("days", serializeHistory(h), daysText);
    if (daysSaved) {
      daysIds.saved();
      this.show(h);
    } else this.costs = [...costs, ...this.costs];
    const bookSaved = await this.save("logbook", serializeLogbook(b), bookText);
    if (bookSaved) {
      bookIds.saved();
      this.logbook = b;
    }
    // What couldn't be saved (a full disk, say) is read again: not over and over at once.
    if (!daysSaved || !bookSaved) this.wait(RETRY_MS);
    else this.wait(whole ? EVERY_MS : SCAN_GAP_MS);
  }

  /** False when another window wrote the file since it was read as `was`: this pass counts again from what it saved. */
  private async save(name: "days" | "logbook", text: string, was: string | null): Promise<boolean> {
    if (text === was) return true;
    try {
      await fs.mkdir(paths().configDir, { recursive: true });
      await writeTextFile(this.file(name), text, was ?? (await createPrivate(this.file(name))));
      return true;
    } catch {
      return false;
    }
  }

  /** Counts one transcript, up to `budget` bytes, for each tally from where that one stopped; the bytes read. */
  private async readFile(tallies: readonly Tally[], path: string, budget: number): Promise<number> {
    const transcript = transcriptAt(path);
    let read = 0;
    for (;;) {
      const marks = tallies.map((t) => t.marks[transcript.key]?.at ?? 0);
      const at = Math.min(...marks);
      const furthest = Math.max(...marks);
      const cap = Math.min(READ_CAP, budget - read);
      if (cap <= 0) return read;
      // One that's behind (the logbook is new, or couldn't be saved) first catches up by itself.
      const end = furthest > at ? furthest : 0;
      const args = ["-c", COUNT_SCRIPT, "sh", path, String(at), String(cap), String(end)];
      const run = () => exec("sh", args, { timeout: 30_000 }).catch(() => null);
      // Once more when it was cut off: the computer went to sleep meanwhile, say.
      const r = (await run()) ?? (await run());
      if (!r || r.code !== 0) return read;
      const chunk = parseTailOutput(r.stdout);
      if (!chunk) return read;
      read += Math.max(chunk.length, 1);
      if (chunk.size < furthest) {
        // Shorter than counted: written anew, so it counts from its start, as found now.
        for (const t of tallies) delete t.marks[transcript.key];
        continue;
      }
      const found = parseFound(chunk.lines);
      const next = nextOffset(chunk, READ_CAP);
      tallies.forEach((t, i) => {
        if (marks[i] === at) t.count(transcript, found, next);
      });
      if (next <= chunk.start || next >= chunk.size) return read;
    }
  }
}
