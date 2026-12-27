// Daily use: tokens and cost per day over the last month, kept in
// data/cockpit/days.json: dates, numbers and opaque keys only. The daily use
// chart shows two weeks of it. The CO₂ page needs more: which size of model
// used the tokens, the whole month, everything since counting began, and
// today's use by session.
//
// Each transcript is counted from where its count stopped (a byte offset,
// kept under a hash of its path, never the path), so nothing is counted twice
// across restarts; the first time, from the start of every transcript of the
// last month (Claude Code deletes older ones). Transcripts reach 100 MB and
// more, and Herdr's QuickJS is slow at JSON, so HISTORY_SCRIPT reads them
// outside Herdr and prints only a few words per message. Cost is Claude Code's
// own estimate from its status line (each session's running total), counted
// from when Cockpit first saw it.

import { pad2 } from "./format.ts";
import { sessionOfTranscript, type TokenCounts, type UsageEvent } from "./transcript.ts";

/** Days the charts show, today's included. */
export const HISTORY_DAYS = 14;
/** Days kept one by one, today's included: enough for any whole month. */
export const KEEP_DAYS = 31;
/** Transcripts written to this many days back are read. */
export const SCAN_DAYS = KEEP_DAYS + 1;
/** Transcripts and sessions not seen for this many days are forgotten. */
const FORGET_DAYS = 15;
/** Message ids kept per transcript: one message's lines can straddle two reads. */
const LAST_IDS = 4;
const DAY_SEC = 86_400;

/**
 * POSIX sh. Arguments: file, offset, cap. Prints "#SIZE <size> <start>
 * <length>", then one line per assistant message line with usage,
 * "<timestamp> <message id> <input> <cache writes> <cache reads> <output>
 * <model>" ("-" with no model), then "#END <offset>", the offset just past the
 * last whole line read. A file shorter than the offset is read from its start.
 *
 * Only a line whose first "role" is the assistant's counts (a user line can
 * carry a subagent's usage in its tool result). The usage is the line's last
 * "usage" object, read key by key at its own depth (its "iterations" repeat
 * the same keys); the time is the line's last "timestamp" (the top-level one
 * follows the message); the model is the line's first (it comes before what
 * the message says). Checked against Claude Code's transcripts with a JSON
 * parser: the same totals, day by day and model by model.
 */
export const HISTORY_SCRIPT = `f=$1; o=$2; cap=$3
s=$(wc -c < "$f") || exit 1
s=\${s##* }
[ "$s" -lt "$o" ] && o=0
n=$((s - o)); [ "$n" -gt "$cap" ] && n=$cap; [ "$n" -lt 0 ] && n=0
printf '#SIZE %s %s %s\\n' "$s" "$o" "$n"
[ "$n" -le 0 ] && exit 0
tail -c +$((o + 1)) "$f" | head -c "$n" | LC_ALL=C awk -v o="$o" -v n="$n" '
function lastAt(t,   i, j, rest) {
  i = 0; rest = $0
  while ((j = index(rest, t)) > 0) { i += j; rest = substr(rest, j + 1) }
  return i
}
function valueAt(i,   v) { v = substr($0, i, 200); return substr(v, 1, index(v, "\\"") - 1) }
function usage(p,   seg, m, i, c, d, str, esc, k0, key, v) {
  seg = substr($0, p, 4000); m = length(seg)
  d = 0; str = 0; esc = 0; key = ""
  ui = uc = ur = uo = -1
  for (i = 1; i <= m; i++) {
    c = substr(seg, i, 1)
    if (str) {
      if (esc) esc = 0
      else if (c == "\\\\") esc = 1
      else if (c == "\\"") { str = 0; if (d == 1) key = substr(seg, k0, i - k0) }
      continue
    }
    if (c == "\\"") { str = 1; k0 = i + 1 }
    else if (c == "{" || c == "[") d++
    else if (c == "}" || c == "]") { d--; if (d == 0) return 1 }
    else if (c == ":" && d == 1 && key != "") {
      v = substr(seg, i + 1, 24); sub(/^ +/, "", v)
      if (match(v, /^[0-9]+/)) {
        v = substr(v, 1, RLENGTH) + 0
        if (key == "input_tokens") ui = v
        else if (key == "cache_creation_input_tokens") uc = v
        else if (key == "cache_read_input_tokens") ur = v
        else if (key == "output_tokens") uo = v
      }
      key = ""
    }
    else if (c == ",") key = ""
  }
  return 0
}
{ len = length($0) + 1; if (pos + len > n) exit; pos += len
  if (!index($0, "\\"usage\\"") || !index($0, "\\"assistant\\"")) next
  r = index($0, "\\"role\\":\\""); if (!r || substr($0, r + 8, 10) != "assistant\\"") next
  u = lastAt("\\"usage\\":{"); if (!u || !usage(u + 8) || (ui < 0 && uo < 0)) next
  t = lastAt("\\"timestamp\\":\\""); if (!t) next
  ts = valueAt(t + 13)
  i = index($0, "\\"id\\":\\"msg_"); id = i ? valueAt(i + 6) : ""
  if (id == "") { i = index($0, "\\"requestId\\":\\""); if (i) id = valueAt(i + 13) }
  if (id == "") { i = index($0, "\\"uuid\\":\\""); if (i) id = valueAt(i + 8) }
  if (id == "" || ts == "") next
  i = index($0, "\\"model\\":\\""); m = i ? valueAt(i + 9) : ""; gsub(/[^!-~]/, "_", m)
  print ts, id, (ui < 0 ? 0 : ui), (uc < 0 ? 0 : uc), (ur < 0 ? 0 : ur), (uo < 0 ? 0 : uo), (m == "" ? "-" : m)
}
END { print "#END " (o + pos) }'
`;

function tokensOf(s: string | undefined): number {
  const v = Number(s);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/** One line of HISTORY_SCRIPT's output. */
export function parseHistoryRecord(line: string): UsageEvent | null {
  const f = line.split(" ");
  if (f.length !== 7) return null;
  const [ts = "", id = ""] = f;
  const model = f[6] ?? "-";
  const t = Date.parse(ts);
  if (!Number.isFinite(t) || id === "") return null;
  return {
    id,
    t,
    model: model === "-" ? null : model,
    sidechain: false,
    input: tokensOf(f[2]),
    cacheCreate: tokensOf(f[3]),
    cacheRead: tokensOf(f[4]),
    output: tokensOf(f[5]),
  };
}

/** How big a model is: a smaller one takes less energy per token (see co2.ts). */
export type ModelSize = "large" | "medium" | "small";

/** Haiku is small and Sonnet medium; the rest count as large, one Cockpit doesn't know too. */
export function sizeOf(model: string | null): ModelSize {
  const id = model?.toLowerCase() ?? "";
  return id.includes("haiku") ? "small" : id.includes("sonnet") ? "medium" : "large";
}

/** Tokens used, by every model; `medium` and `small` say how many of them were smaller models'. */
export interface Use extends TokenCounts {
  medium?: TokenCounts;
  small?: TokenCounts;
}

const KINDS = ["input", "cacheCreate", "cacheRead", "output"] as const;
const SMALLER = ["medium", "small"] as const;

export function noUse(): Use {
  return { input: 0, cacheCreate: 0, cacheRead: 0, output: 0 };
}

function plus(to: TokenCounts, tokens: TokenCounts): void {
  for (const kind of KINDS) to[kind] += tokens[kind];
}

/** Adds one message's tokens. */
function addEvent(to: Use, e: UsageEvent): void {
  plus(to, e);
  const size = sizeOf(e.model);
  if (size !== "large") plus((to[size] ??= noUse()), e);
}

/** Adds all of one to another. */
export function addUse(to: Use, more: Use): void {
  plus(to, more);
  for (const size of SMALLER) {
    const part = more[size];
    if (part) plus((to[size] ??= noUse()), part);
  }
}

export interface DayTotals extends Use {
  /** Claude Code's estimate, from the status line; null on days before cost was counted. */
  costUsd: number | null;
}

/** How far a transcript was counted. */
export interface FileMark {
  /** The byte offset just past the last line counted. */
  at: number;
  /** The last few message ids counted in it. */
  last: string[];
  /** Messages before this moment (unix seconds) aren't counted: a transcript found after the first scan may start with ones copied from another. */
  from: number;
  /** When it last grew, unix seconds. */
  grew: number;
}

export interface SessionCost {
  /** The session's running total, as last seen. */
  usd: number;
  /** When it was seen, unix seconds. */
  at: number;
}

export interface History {
  /** The last KEEP_DAYS, by local date: "2026-12-24". */
  days: Record<string, DayTotals>;
  /** All that was used on the days before those. */
  older: Use;
  /** The first day anything was counted on; null before there's one. */
  first: string | null;
  /** The use of one day, today, by session id (its subagents' included). */
  sessions: { day: string; use: Record<string, Use> };
  /** By pathKey(transcript). */
  files: Record<string, FileMark>;
  /** By session id. */
  costs: Record<string, SessionCost>;
  /** When counting began, unix seconds: cost is known from then on. */
  since: number;
  /** When the last whole pass listed the transcripts (0: none yet). */
  listedAt: number;
  /** Every transcript of the last month has been read once. */
  scanned: boolean;
  /** Until then: the days as a version before 0.7.0 counted them, without the models. */
  before?: Record<string, TokenCounts>;
}

/** What the daily use chart and the CO₂ page show of it. */
export type Counted = Pick<History, "days" | "older" | "first" | "sessions" | "since" | "scanned">;

export function emptyHistory(now: number): History {
  return {
    days: {},
    older: noUse(),
    first: null,
    sessions: { day: dayKey(now), use: {} },
    files: {},
    costs: {},
    since: now,
    listedAt: 0,
    scanned: false,
  };
}

/** The local date of a moment (unix seconds): "2026-12-24". */
export function dayKey(t: number): string {
  const d = new Date(t * 1000);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** The local midnights of the last `count` days, oldest first, today's last (unix seconds). */
export function lastDays(now: number, count = HISTORY_DAYS): number[] {
  const d = new Date(now * 1000);
  const out: number[] = [];
  for (let back = count - 1; back >= 0; back--) {
    out.push(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime() / 1000);
  }
  return out;
}

function oldestKey(now: number): string {
  return dayKey(lastDays(now, KEEP_DAYS)[0] ?? now);
}

/**
 * A short key for a transcript's path, so days.json names no folders
 * (cyrb53: 53 bits, base 36).
 */
export function pathKey(path: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < path.length; i++) {
    const c = path.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** What a transcript goes by in days.json: its key, and the session it belongs to. */
export interface Transcript {
  key: string;
  session: string | null;
}

export function transcriptAt(path: string): Transcript {
  return { key: pathKey(path), session: sessionOfTranscript(path) };
}

function zero(): DayTotals {
  return { ...noUse(), costUsd: null };
}

/** Ids counted already: this run's, or this pass's. */
export interface Seen {
  has(id: string): boolean;
  add(id: string): unknown;
}

/**
 * Counts what a read of a transcript found and moves its mark to `next`.
 * A message counted before (its other lines, or `seen`), one older than the
 * days kept, and one before the mark's `from` are left out. `from` is set
 * when the mark is made.
 */
export function countEvents(
  h: History,
  { key, session }: Transcript,
  events: readonly UsageEvent[],
  next: number,
  now: number,
  from: number,
  seen?: Seen,
): void {
  const mark = h.files[key] ?? { at: 0, last: [], from, grew: now };
  const oldest = oldestKey(now);
  const sessions = todaysSessions(h, now);
  const last = [...mark.last];
  for (const e of events) {
    if (last.includes(e.id) || seen?.has(e.id)) continue;
    seen?.add(e.id);
    last.push(e.id);
    if (last.length > LAST_IDS) last.shift();
    const t = e.t / 1000;
    if (t < mark.from) continue;
    const day = dayKey(t);
    if (day < oldest) continue;
    addEvent((h.days[day] ??= zero()), e);
    noteFirst(h, day);
    if (session !== null && day === sessions.day) addEvent((sessions.use[session] ??= noUse()), e);
  }
  const grew = next > mark.at;
  h.files[key] = {
    at: Math.max(mark.at, next),
    last,
    from: mark.from,
    grew: grew ? now : mark.grew,
  };
}

function noteFirst(h: History, day: string): void {
  if (h.first === null || day < h.first) h.first = day;
}

/** Today's use by session, starting anew at midnight. */
function todaysSessions(h: History, now: number): History["sessions"] {
  const day = dayKey(now);
  if (h.sessions.day !== day) h.sessions = { day, use: {} };
  return h.sessions;
}

/**
 * Notes that a pass listed the transcripts at `now` and read them all. After
 * the first one the days an older version counted are done with; where Claude
 * Code has deleted transcripts since, what it had counted stays.
 */
export function endPass(h: History, now: number): void {
  h.listedAt = now;
  h.scanned = true;
  for (const [key, was] of Object.entries(h.before ?? {})) {
    const day = (h.days[key] ??= zero());
    for (const kind of KINDS) day[kind] = Math.max(day[kind], was[kind]);
    noteFirst(h, key);
  }
  delete h.before;
}

/**
 * Adds what a session spent since it was last seen to the day it was seen.
 * A session seen for the first time only sets where it starts from (its
 * total may hold days of work); a lower total after a later reading means
 * Claude Code started it over, so all of it is new. A reading older than the
 * one kept is ignored.
 */
export function addCost(h: History, sessionId: string, usd: number, at: number): void {
  if (!Number.isFinite(usd) || usd < 0 || !Number.isFinite(at)) return;
  const before = h.costs[sessionId];
  if (before !== undefined && at <= before.at) return;
  h.costs[sessionId] = { usd, at };
  if (before === undefined) return;
  const spent = usd < before.usd ? usd : usd - before.usd;
  if (spent <= 0) return;
  const day = dayKey(at);
  if (day < oldestKey(at)) return;
  const totals = h.days[day] ?? zero();
  totals.costUsd = (totals.costUsd ?? 0) + spent;
  h.days[day] = totals;
}

/** Adds up the days older than the ones kept, and drops transcripts and sessions not seen for two weeks. */
export function pruneHistory(h: History, now: number): void {
  const oldest = oldestKey(now);
  const stale = now - FORGET_DAYS * DAY_SEC;
  for (const [key, day] of Object.entries(h.days)) {
    if (key >= oldest) continue;
    addUse(h.older, day);
    delete h.days[key];
  }
  todaysSessions(h, now);
  for (const [key, m] of Object.entries(h.files)) if (m.grew < stale) delete h.files[key];
  for (const [sid, c] of Object.entries(h.costs)) if (c.at < stale) delete h.costs[sid];
}

/** One day of the chart. */
export interface HistoryDay {
  /** Local midnight, unix seconds. */
  from: number;
  totals: DayTotals;
  today: boolean;
}

/** The chart's days, oldest first: a day with nothing used is all zeros. */
export function historyDays(days: Readonly<Record<string, DayTotals>>, now: number): HistoryDay[] {
  const all = lastDays(now);
  return all.map((from, i) => ({
    from,
    totals: days[dayKey(from)] ?? zero(),
    today: i === all.length - 1,
  }));
}

/** days.json's text. */
export function serializeHistory(h: History): string {
  return `${JSON.stringify({ version: 2, ...h })}\n`;
}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0;
}

function entries(v: unknown): Array<[string, Obj]> {
  return isObj(v) ? Object.entries(v).filter((e): e is [string, Obj] => isObj(e[1])) : [];
}

function countsOf(v: Obj): TokenCounts {
  return {
    input: num(v.input),
    cacheCreate: num(v.cacheCreate),
    cacheRead: num(v.cacheRead),
    output: num(v.output),
  };
}

function useOf(v: unknown): Use {
  if (!isObj(v)) return noUse();
  const use: Use = countsOf(v);
  for (const size of SMALLER) {
    const part = v[size];
    if (isObj(part)) use[size] = countsOf(part);
  }
  return use;
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

function dayEntries(v: unknown): Array<[string, Obj]> {
  return entries(v).filter(([key]) => DAY_KEY.test(key));
}

/**
 * What days.json holds; null when it's missing or unreadable (counting starts
 * over). Version 1, before 0.7.0, didn't note the models: the transcripts are
 * read again for them. Its costs can't be read again, so they stay.
 */
export function parseHistory(text: string | null): History | null {
  if (text === null) return null;
  let o: unknown;
  try {
    o = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(o) || typeof o.since !== "number") return null;
  if (o.version !== 1 && o.version !== 2) return null;
  const old = o.version === 1;
  const h = emptyHistory(o.since);
  for (const [key, v] of dayEntries(o.days)) {
    const costUsd = typeof v.costUsd === "number" && Number.isFinite(v.costUsd) ? v.costUsd : null;
    if (!old) h.days[key] = { ...useOf(v), costUsd };
    else if (costUsd !== null) h.days[key] = { ...zero(), costUsd };
  }
  for (const [key, v] of dayEntries(old ? o.days : o.before)) (h.before ??= {})[key] = countsOf(v);
  for (const [sid, v] of entries(o.costs)) h.costs[sid] = { usd: num(v.usd), at: num(v.at) };
  if (old) return h;
  h.older = useOf(o.older);
  if (typeof o.first === "string" && DAY_KEY.test(o.first)) h.first = o.first;
  if (isObj(o.sessions) && typeof o.sessions.day === "string") {
    h.sessions = {
      day: o.sessions.day,
      use: Object.fromEntries(entries(o.sessions.use).map(([sid, v]) => [sid, useOf(v)])),
    };
  }
  for (const [key, v] of entries(o.files)) {
    const last = Array.isArray(v.last)
      ? v.last.filter((x): x is string => typeof x === "string").slice(-LAST_IDS)
      : [];
    h.files[key] = { at: num(v.at), last, from: num(v.from), grew: num(v.grew) };
  }
  h.listedAt = num(o.listedAt);
  h.scanned = o.scanned === true;
  return h;
}
