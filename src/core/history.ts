// Daily use: tokens and cost per day over the last month, kept in
// data/cockpit/days.json: dates, numbers and opaque keys only. The daily use
// chart shows two weeks of it. The CO₂ page needs more: which size of model
// used the tokens, the whole month, everything since counting began, and
// today's use by session.
//
// Each transcript is counted from where its count stopped (see counting.ts); the
// first time, from the start of every transcript of the last month (Claude Code
// deletes older ones). Cost is Claude Code's own estimate from its status line
// (each session's running total), counted from when Cockpit first saw it.

import {
  entries,
  forgottenBefore,
  isObj,
  marksOf,
  newEvents,
  num,
  pruneMarks,
  type Marks,
  type Obj,
  type Seen,
  type Transcript,
} from "./counting.ts";
import { pad2 } from "./format.ts";
import type { TokenCounts, UsageEvent } from "./transcript.ts";

/** Days the charts show, today's included. */
export const HISTORY_DAYS = 14;
/** Days kept one by one, today's included: enough for any whole month. */
export const KEEP_DAYS = 31;
/** Transcripts written to this many days back are read. */
export const SCAN_DAYS = KEEP_DAYS + 1;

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
  files: Marks;
  /** By session id. */
  costs: Record<string, SessionCost>;
  /** When counting began, unix seconds: cost is known from then on. */
  since: number;
  /** When the last whole pass listed the transcripts (0: none yet, or there were none). */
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

/** The local midnight a date begins with ("2026-12-24"), unix seconds. */
export function dayStart(key: string): number {
  const [year = 1970, month = 1, date = 1] = key.split("-").map(Number);
  return new Date(year, month - 1, date).getTime() / 1000;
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

/** The first of the days kept one by one. */
export function oldestKey(now: number): string {
  return dayKey(lastDays(now, KEEP_DAYS)[0] ?? now);
}

function zero(): DayTotals {
  return { ...noUse(), costUsd: null };
}

/**
 * Counts what a read of a transcript found and moves its mark to `next` (see
 * `newEvents` for the messages left out). One older than the days kept is, too.
 */
export function countEvents(
  h: History,
  { key, session }: Pick<Transcript, "key" | "session">,
  events: readonly UsageEvent[],
  next: number,
  now: number,
  from: number,
  seen?: Seen,
): void {
  const oldest = oldestKey(now);
  const sessions = todaysSessions(h, now);
  for (const e of newEvents(h.files, key, events, next, now, from, seen)) {
    const day = dayKey(e.t / 1000);
    if (day < oldest) continue;
    addEvent((h.days[day] ??= zero()), e);
    noteFirst(h, day);
    if (session !== null && day === sessions.day) addEvent((sessions.use[session] ??= noUse()), e);
  }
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
 * Code has deleted transcripts since, what it had counted stays. While it has
 * never found one, nothing can be counted twice: those that turn up later
 * (Claude Code's folder is set to another one, say) count from their start.
 */
export function endPass(h: History, now: number): void {
  h.scanned = true;
  for (const [key, was] of Object.entries(h.before ?? {})) {
    const day = (h.days[key] ??= zero());
    for (const kind of KINDS) day[kind] = Math.max(day[kind], was[kind]);
    noteFirst(h, key);
  }
  delete h.before;
  h.listedAt = h.first === null && Object.keys(h.files).length === 0 ? 0 : now;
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
  for (const [key, day] of Object.entries(h.days)) {
    if (key >= oldest) continue;
    addUse(h.older, day);
    delete h.days[key];
  }
  todaysSessions(h, now);
  // More transcripts than it can keep track of: the rest of the past isn't read.
  if (pruneMarks(h.files, now) && !h.scanned) endPass(h, now);
  const stale = forgottenBefore(now);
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

/** "2026-12-24". */
export const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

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
  h.files = marksOf(o.files);
  h.listedAt = num(o.listedAt);
  h.scanned = o.scanned === true;
  return h;
}
