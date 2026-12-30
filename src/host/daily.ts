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
  /** What days.json held after the last pass, for the charts; null before the first load. */
  history: History | null = null;
  /** The same for logbook.json, and its page. */
  logbook: Logbook | null = null;
  /** A pass is running (cleared by the job that runs it, however it stops). */
  busy = false;
  private next = 0;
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
    this.history = parseHistory(await this.read("days"));
    this.logbook = parseLogbook(await this.read("logbook"));
  }

  /** A page shows the counts, so they should be fresh. */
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
    const daysText = await this.read("days");
    const bookText = await this.read("logbook");
    const h = parseHistory(daysText) ?? emptyHistory(now);
    const b = parseLogbook(bookText) ?? emptyLogbook();
    // The first time, a month of transcripts; then those written since the last pass.
    const listedAt = Math.min(h.listedAt, b.listedAt);
    const minutes =
      h.scanned && b.scanned
        ? Math.min(SCAN_DAYS * 1440, Math.ceil((now - listedAt + LIST_SLACK_SEC) / 60))
        : SCAN_DAYS * 1440;
    const listing = await exec(
      "find",
      [`${claudeDir}/projects`, "-type", "f", "-name", "*.jsonl", "-mmin", `-${minutes}`],
      { timeout: 30_000 },
    ).catch(() => null);
    if (listing === null) {
      this.next = startMs + RETRY_MS;
      return;
    }
    // Found after the first scan, a transcript counts from when the last pass
    // looked: what it holds from before was copied from another (a fork).
    const from = (c: History | Logbook) => (c.scanned ? c.listedAt - LIST_SLACK_SEC : 0);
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
      this.history = h;
    } else this.costs = [...costs, ...this.costs];
    const bookSaved = await this.save("logbook", serializeLogbook(b), bookText);
    if (bookSaved) {
      bookIds.saved();
      this.logbook = b;
    }
    this.next = startMs + (whole && daysSaved && bookSaved ? EVERY_MS : SCAN_GAP_MS);
  }

  /** False when another window wrote the file since it was read as `was`: this pass counts again from what it saved. */
  private async save(name: "days" | "logbook", text: string, was: string | null): Promise<boolean> {
    if (text === was) return true;
    try {
      await fs.mkdir(paths().configDir, { recursive: true });
      await writeTextFile(this.file(name), text, was ?? (await this.create(name)));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Makes a file only its owner can read (600), since it says what they worked
   * on: empty, and a rewrite keeps its mode. What it holds then; null when
   * there is one already.
   */
  private async create(name: "days" | "logbook"): Promise<string | null> {
    const args = ["-c", 'umask 077 && set -C && : > "$1"', "sh", this.file(name)];
    const made = await exec("sh", args).catch(() => null);
    return made?.code === 0 ? "" : null;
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
      const r = await exec("sh", args, { timeout: 30_000 }).catch(() => null);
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
