// The logbook: what each project and each conversation used, day by day, kept
// in data/cockpit/logbook.json. The days by project stay for good; the
// conversations for a month, as long as Claude Code keeps their transcripts.
//
// Unlike days.json it needs names: the folders you worked in, and the titles
// of your conversations. They stay in that file, and Privacy mode hides them.
//
// Tokens aren't alike: one read again from the cache costs a twentieth of a new
// one, one of the answer five times as much, and a big model's more than a
// small one's. So a use is weighed by what it costs on Claude's API. The
// logbook shows only shares of that, never money.

import { byVersion, modelKey, modelVersion, type ModelKey } from "./catalog.ts";
import {
  entries,
  isObj,
  marksOf,
  newEvents,
  num,
  pruneMarks,
  type Found,
  type Marks,
  type Seen,
  type Transcript,
} from "./counting.ts";
import { DAY_KEY, dayKey, oldestKey } from "./history.ts";
import { countTokens, type UsageEvent } from "./transcript.ts";

/**
 * From a version on: dollars per million new tokens, and the part of that for
 * one read again from the cache (Anthropic's price list, December 2026).
 */
const PRICES: Readonly<Record<ModelKey, ReadonlyArray<readonly [string, number, number]>>> = {
  fable: [
    ["5.2", 8, 0.025],
    ["5.1", 10, 0.025],
    ["0", 10, 0.1],
  ],
  opus: [
    ["5.5", 4, 0.05],
    ["4.5", 5, 0.1],
    ["0", 15, 0.1],
  ],
  sonnet: [
    ["5.5", 2, 0.05],
    ["5", 2, 0.1],
    ["0", 3, 0.1],
  ],
  haiku: [
    ["5.5", 0.1, 0.1],
    ["0", 1, 0.1],
  ],
};
/** Weights are in thousandths of a dollar. */
const UNIT = 1000;
/** Against a new token: one of the answer, and one written to the cache for 5 minutes or for an hour. */
const OUTPUT = 5;
const WRITE = 1.25;
const WRITE_HOUR = 2;

/** Everything over this many tokens counts as the long part of a conversation. */
export const LONG = 100_000;
/** From this length on a conversation is a big one. */
export const BIG = 200_000;
/** A conversation at least this long that goes cold is worth a word. */
const COLD_FROM = 50_000;

/** Conversations kept, the biggest and the latest: a script can start hundreds a day. */
const MOST_CONVERSATIONS = 400;
/** Projects kept for a day that's over; the smaller ones become `OTHERS`. */
const MOST_PROJECTS = 20;
/** The id of all projects too small to keep on a day. */
export const OTHERS = "0";
/** Projects kept over all days: past that the oldest days go, since Herdr doesn't read a file over 1 MiB. */
const MOST_DAY_PROJECTS = 15_000;
/** Letters kept of a title. */
const MOST_TITLE = 200;

/** What new tokens of this model cost, and what one read again does, against each other. */
function priceOf(model: string | null): { fresh: number; again: number } {
  const key = modelKey(model);
  // A model Cockpit doesn't know counts as the newest Opus.
  const version = key === null ? "99" : (modelVersion(model) ?? "0");
  const [, fresh = 4, part = 0.05] =
    PRICES[key ?? "opus"].find(([from]) => byVersion(version, from) <= 0) ?? [];
  return { fresh: fresh / UNIT, again: (fresh * part) / UNIT };
}

/** What a conversation used on a day, weighed. */
export interface Spent {
  all: number;
  /** Of that: in messages sent while it was over `BIG` tokens long. */
  big: number;
  /** For reading its long part again with every message. */
  long: number;
  /** For writing it to the cache again after a break in which that ran out, and how often. */
  cold: number;
  breaks: number;
}

export interface Conversation {
  /** The id of its project. */
  project: string;
  /** The person's own title for it (/rename), or else Claude Code's. */
  title: string | null;
  named: boolean;
  /** When it was last used, unix seconds. */
  at: number;
  /** By local date, the last KEEP_DAYS. */
  days: Record<string, Spent>;
}

export interface Project {
  /** Its short name in `days`. */
  id: string;
  /** Its folder; null while no transcript has named it. */
  dir: string | null;
}

/** What a project used on a day: weighed, and in new tokens. */
export type DayUse = [weight: number, tokens: number];

export interface Logbook {
  /** By `Transcript.folder`. */
  projects: Record<string, Project>;
  /** By local date, then by project id: for good. */
  days: Record<string, Record<string, DayUse>>;
  /** By session id. */
  conversations: Record<string, Conversation>;
  files: Marks;
  /** When the last whole pass listed the transcripts (0: none yet, or there were none). */
  listedAt: number;
  /** Every transcript of the last month has been read once. */
  scanned: boolean;
}

export function emptyLogbook(): Logbook {
  return { projects: {}, days: {}, conversations: {}, files: {}, listedAt: 0, scanned: false };
}

/** What Claude Code makes of a path to name its folder: a hash follows after 200 characters. */
const MOST_LETTERS = 200;
export const folderOf = (dir: string): string =>
  dir.replace(/[^a-zA-Z0-9]/g, "-").slice(0, MOST_LETTERS);

/** The project of a transcript's folder. Agents go to other folders too, so only one with that name is its own. */
function projectAt(b: Logbook, folder: string, dirs: readonly string[]): Project {
  const ids = Object.values(b.projects).map((p) => Number(p.id));
  const project = (b.projects[folder] ??= { id: String(Math.max(0, ...ids) + 1), dir: null });
  project.dir ??= dirs.find((d) => folderOf(d) === folder.slice(0, MOST_LETTERS)) ?? null;
  return project;
}

/** A session's conversation; one with only a title so far counts as used now. */
function conversationAt(b: Logbook, session: string, project: string, now: number): Conversation {
  const blank = { project, title: null, named: false, at: now, days: {} };
  const c = (b.conversations[session] ??= blank);
  c.project = project;
  return c;
}

const contextOf = (e: UsageEvent): number => e.input + e.cacheCreate + e.cacheRead;

/**
 * Weighs one message of a conversation. `before` is the one before it: when,
 * and how long the conversation was; null for a subagent's, which nobody can
 * keep short or warm.
 */
function weigh(e: UsageEvent, before: { t: number; context: number } | null, main: boolean): Spent {
  const { fresh, again } = priceOf(e.model);
  const hour = e.cacheHour ?? 0;
  const written = (e.cacheCreate - hour) * WRITE + hour * WRITE_HOUR;
  const all = (e.input + written + e.output * OUTPUT) * fresh + e.cacheRead * again;
  const context = contextOf(e);
  const spent: Spent = { all, big: 0, long: 0, cold: 0, breaks: 0 };
  if (!main) return spent;
  if (context > BIG) spent.big = all;
  spent.long = Math.min(e.cacheRead, Math.max(0, context - LONG)) * again;
  const pause = before === null ? 0 : e.t / 1000 - before.t;
  if (
    before !== null &&
    before.context >= COLD_FROM &&
    pause > (hour > 0 ? 3600 : 300) &&
    e.cacheCreate > before.context / 2
  ) {
    spent.cold = written * fresh - e.cacheCreate * again;
    spent.breaks = 1;
  }
  return spent;
}

function plus(to: Spent, more: Spent): void {
  to.all += more.all;
  to.big += more.big;
  to.long += more.long;
  to.cold += more.cold;
  to.breaks += more.breaks;
}

export const nothingSpent = (): Spent => ({ all: 0, big: 0, long: 0, cold: 0, breaks: 0 });

/** Adds up some days of a conversation. */
export function spentOn(c: Conversation, days: Iterable<string>): Spent {
  const sum = nothingSpent();
  for (const day of days) {
    const spent = c.days[day];
    if (spent) plus(sum, spent);
  }
  return sum;
}

/** Counts what a read of a transcript found, and moves its mark to `next` (see `newEvents`). */
export function countFound(
  b: Logbook,
  t: Transcript,
  found: Found,
  next: number,
  now: number,
  from: number,
  seen?: Seen,
): void {
  const was = b.files[t.key];
  let before = was?.t === undefined ? null : { t: was.t, context: was.context ?? 0 };
  const fresh = new Set(newEvents(b.files, t.key, found.events, next, now, from, seen));
  const titled = !t.subagent && (found.title !== null || found.named !== null);
  if (found.events.length === 0 && !titled) return;
  const project = projectAt(b, t.folder, found.dirs).id;
  const c = t.session === null ? null : conversationAt(b, t.session, project, now);
  const unused = c !== null && Object.keys(c.days).length === 0;
  const oldest = oldestKey(now);
  let last = 0;
  for (const e of found.events) {
    const context = contextOf(e);
    // Claude Code's own notes among the messages (a limit reached, say) used nothing.
    if (context + e.output === 0) continue;
    const day = dayKey(e.t / 1000);
    if (fresh.delete(e) && day >= oldest) {
      const spent = weigh(e, before, !t.subagent);
      const use = ((b.days[day] ??= {})[project] ??= [0, 0]);
      use[0] += spent.all;
      use[1] += countTokens(e, "new");
      if (c !== null) plus((c.days[day] ??= nothingSpent()), spent);
      last = Math.max(last, e.t / 1000);
    }
    before = { t: e.t / 1000, context };
  }
  const mark = b.files[t.key];
  if (!t.subagent && mark && before) Object.assign(mark, before);

  if (c === null) return;
  if (last > 0) c.at = unused ? last : Math.max(c.at, last);
  if (!titled) return;
  if (found.named !== null) c.named = found.named !== "";
  const title = found.named || (c.named ? null : found.title);
  if (title) c.title = title.slice(0, MOST_TITLE);
}

/** Notes that a pass listed the transcripts at `now` and read them all (see `endPass` in history.ts). */
export function endLogbookPass(b: Logbook, now: number): void {
  b.listedAt = Object.keys(b.days).length + Object.keys(b.files).length === 0 ? 0 : now;
  b.scanned = true;
}

/** Lets go of conversations older than a month, and of what would make the file too big. */
export function pruneLogbook(b: Logbook, now: number): void {
  const oldest = oldestKey(now);
  const today = dayKey(now);
  for (const [sid, c] of Object.entries(b.conversations)) {
    for (const day of Object.keys(c.days)) if (day < oldest) delete c.days[day];
    if (dayKey(c.at) < oldest) delete b.conversations[sid];
  }
  const all = Object.entries(b.conversations);
  if (all.length > MOST_CONVERSATIONS) {
    const weight = ([, c]: [string, Conversation]) =>
      dayKey(c.at) === today ? Infinity : spentOn(c, Object.keys(c.days)).all;
    const least = all.toSorted((x, y) => weight(x) - weight(y));
    for (const [sid] of least.slice(0, all.length - MOST_CONVERSATIONS))
      delete b.conversations[sid];
  }
  for (const [day, use] of Object.entries(b.days)) {
    if (day === today || Object.keys(use).length <= MOST_PROJECTS) continue;
    const small = Object.entries(use)
      .filter(([id]) => id !== OTHERS)
      .toSorted(([, x], [, y]) => y[0] - x[0])
      .slice(MOST_PROJECTS);
    const others = (use[OTHERS] ??= [0, 0]);
    for (const [id, [weight, tokens]] of small) {
      others[0] += weight;
      others[1] += tokens;
      delete use[id];
    }
  }
  let kept = 0;
  for (const day of Object.keys(b.days).toSorted().toReversed()) {
    kept += Object.keys(b.days[day] ?? {}).length;
    if (kept > MOST_DAY_PROJECTS) delete b.days[day];
  }
  const used = new Set(Object.values(b.days).flatMap((use) => Object.keys(use)));
  for (const c of Object.values(b.conversations)) used.add(c.project);
  for (const [folder, p] of Object.entries(b.projects))
    if (!used.has(p.id)) delete b.projects[folder];
  if (pruneMarks(b.files, now) && !b.scanned) endLogbookPass(b, now);
}

/** Weights to a tenth: they run from tens to millions. */
const tenth = (v: number): number => Math.round(v * 10) / 10;

/** Numbers in lists, without their names: the file holds years of them. */
export function serializeLogbook(b: Logbook): string {
  const days = Object.fromEntries(
    Object.entries(b.days).map(([day, use]) => [
      day,
      Object.fromEntries(Object.entries(use).map(([id, [w, tokens]]) => [id, [tenth(w), tokens]])),
    ]),
  );
  const conversations = Object.fromEntries(
    Object.entries(b.conversations).map(([sid, c]) => [
      sid,
      {
        ...c,
        days: Object.fromEntries(
          Object.entries(c.days).map(([day, s]) => [
            day,
            [tenth(s.all), tenth(s.big), tenth(s.long), tenth(s.cold), s.breaks],
          ]),
        ),
      },
    ]),
  );
  return `${JSON.stringify({ version: 1, ...b, days, conversations })}\n`;
}

const numbers = (v: unknown): number[] => (Array.isArray(v) ? v.map(num) : []);

/** An object's parts by date. */
const dated = (v: unknown): Array<[string, unknown]> =>
  Object.entries(isObj(v) ? v : {}).filter(([day]) => DAY_KEY.test(day));

/** What logbook.json holds; null when it's missing or unreadable (counting starts over). */
export function parseLogbook(text: string | null): Logbook | null {
  let o: unknown;
  try {
    o = JSON.parse(text ?? "null");
  } catch {
    return null;
  }
  if (!isObj(o) || o.version !== 1) return null;
  const b = emptyLogbook();
  for (const [folder, p] of entries(o.projects)) {
    if (typeof p.id === "string")
      b.projects[folder] = { id: p.id, dir: typeof p.dir === "string" ? p.dir : null };
  }
  for (const [day, use] of dated(o.days)) {
    const parts = Object.entries(isObj(use) ? use : {}).map(([id, v]): [string, DayUse] => {
      const [weight = 0, tokens = 0] = numbers(v);
      return [id, [weight, tokens]];
    });
    b.days[day] = Object.fromEntries(parts);
  }
  for (const [sid, c] of entries(o.conversations)) {
    if (typeof c.project !== "string") continue;
    b.conversations[sid] = {
      project: c.project,
      title: typeof c.title === "string" ? c.title : null,
      named: c.named === true,
      at: num(c.at),
      days: Object.fromEntries(
        dated(c.days).map(([day, v]) => {
          const [all = 0, big = 0, long = 0, cold = 0, breaks = 0] = numbers(v);
          return [day, { all, big, long, cold, breaks }];
        }),
      ),
    };
  }
  b.files = marksOf(o.files);
  b.listedAt = num(o.listedAt);
  b.scanned = o.scanned === true;
  return b;
}
