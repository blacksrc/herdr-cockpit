// Your usual 5-hour window: how much of the limit you had used by each point
// of the windows Cockpit has seen. It records the 5-hour limit as Claude Code
// reports it (a sample whenever it moves, and every few minutes), keeps the
// last windows in data/cockpit/windows.json, and the glide chart draws their
// median faintly: "faster than usual today". The weekly limit is recorded the
// same way, less often, in weeks.json: the weekly chart's line of real use.
//
// With each 5-hour window go the tokens used here in it, which tells what a
// point of the limit usually costs: at a window's start there's little else to
// go by.

import { usePrice } from "./prices.ts";
import type { TokenCounts } from "./transcript.ts";

/** What was used in a window, and what it cost (see prices.ts). */
export interface Used extends TokenCounts {
  /** Not in windows recorded before Cockpit looked at it. */
  price?: number;
}

/** One window as Cockpit saw it. */
export interface WindowRecord {
  /** When it reset, unix seconds; it opened a window's length before. */
  resetsAt: number;
  /** [minutes since it opened, percent used], oldest first. */
  samples: Array<[number, number]>;
  /** What was used here from its opening until `pct` percent was, when that's known. */
  used?: Used & { pct: number };
}

/** The usual window: percent used by each point, the median of the windows seen. */
export interface UsualWindow {
  /** [minutes since opening, percent used], every STEP_MIN minutes from 0 to 300. */
  points: Array<[number, number]>;
  /** How many windows it's the median of. */
  count: number;
}

/** How a limit's windows are recorded. */
export interface WindowShape {
  /** How long a window lasts, minutes. */
  lengthMin: number;
  /** A sample at least this often while the limit doesn't move, minutes. */
  sampleMin: number;
  /** Windows kept, newest; and none older than `keepDays`. */
  keep: number;
  keepDays: number;
}

export const WINDOW_MIN = 300;
/** The 5-hour limit: a sample every 5 minutes at least, the last 30 windows. */
export const FIVE_HOUR_SHAPE: WindowShape = {
  lengthMin: WINDOW_MIN,
  sampleMin: 5,
  keep: 30,
  keepDays: 21,
};
/** The weekly limit: a sample every 30 minutes at least, this week and the two before. */
export const WEEK_SHAPE: WindowShape = {
  lengthMin: 7 * 1440,
  sampleMin: 30,
  keep: 3,
  keepDays: 22,
};
/** Resets this close together are the same one, reported a little differently. */
const SAME_RESET_SEC = 120;
/** The usual line shows once this many windows were seen. */
export const MIN_WINDOWS = 3;
/** What a point usually costs is the median of this many windows, each with at least so much used. */
const COST_WINDOWS = 5;
const COST_MIN_PCT = 5;
const STEP_MIN = 5;

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function finite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * The windows with a reading of the limit added: `usedPct` at `now`, in the
 * window that resets at `resetsAt`, with the tokens used here since that
 * opened, if they're known. Null when nothing needs keeping (the limit hasn't
 * moved, and the last sample is recent).
 */
export function recordWindow(
  windows: readonly WindowRecord[],
  resetsAt: number,
  now: number,
  usedPct: number,
  shape: WindowShape = FIVE_HOUR_SHAPE,
  tokens: Used | null = null,
): WindowRecord[] | null {
  const w = findWindow(windows, resetsAt);
  const key = w?.resetsAt ?? Math.round(resetsAt / 60) * 60;
  const len = shape.lengthMin;
  const minutes = round1(Math.min(len, Math.max(0, (now - (key - len * 60)) / 60)));
  const pct = round1(Math.min(100, Math.max(0, usedPct)));
  if (!(now < key) || !finite(minutes)) return null;
  const last = w?.samples[w.samples.length - 1];
  if (last && pct === last[1] && minutes - last[0] < shape.sampleMin) return null;
  if (last && minutes <= last[0]) return null;
  const next: WindowRecord = {
    ...w,
    resetsAt: key,
    samples: [...(w?.samples ?? []), [minutes, pct]],
    ...(tokens === null ? {} : { used: { ...tokens, pct } }),
  };
  const out = windows.filter((x) => x.resetsAt !== key);
  out.push(next);
  return prune(out, now, shape);
}

/** The window recorded for the reset at `resetsAt`, give or take a little. */
export function findWindow(
  windows: readonly WindowRecord[],
  resetsAt: number,
): WindowRecord | undefined {
  return windows.find((w) => Math.abs(w.resetsAt - resetsAt) <= SAME_RESET_SEC);
}

/** The newest windows, none too old, oldest first. */
function prune(windows: WindowRecord[], now: number, shape: WindowShape): WindowRecord[] {
  return windows
    .filter((w) => now - w.resetsAt < shape.keepDays * 86_400)
    .toSorted((a, b) => a.resetsAt - b.resetsAt)
    .slice(-shape.keep);
}

/**
 * Percent used `minutes` into a window: straight from nothing at its opening
 * to the first sample, straight between samples, flat after the last.
 */
export function usedAt(samples: ReadonlyArray<readonly [number, number]>, minutes: number): number {
  let prev: readonly [number, number] = [0, 0];
  for (const s of samples) {
    if (minutes <= s[0]) {
      const span = s[0] - prev[0];
      return span <= 0 ? s[1] : prev[1] + ((s[1] - prev[1]) * (minutes - prev[0])) / span;
    }
    prev = s;
  }
  return prev[1];
}

/** A finished window seen well enough to count: from near its opening (or with little used then), with a few samples. */
function usable(w: WindowRecord, now: number): boolean {
  const first = w.samples[0];
  if (w.resetsAt > now || w.samples.length < 3 || !first) return false;
  return first[0] <= 60 || first[1] <= 10;
}

function median(values: number[]): number {
  const s = values.toSorted((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}

/** The usual window from the finished ones; null until MIN_WINDOWS of them were seen. */
export function usualWindow(windows: readonly WindowRecord[], now: number): UsualWindow | null {
  const seen = windows.filter((w) => usable(w, now));
  if (seen.length < MIN_WINDOWS) return null;
  const points: Array<[number, number]> = [];
  for (let m = 0; m <= WINDOW_MIN; m += STEP_MIN) {
    points.push([m, round1(median(seen.map((w) => usedAt(w.samples, m))))]);
  }
  return { points, count: seen.length };
}

/** What it cost. Without that on record: as if all of it was the newest Opus, with an hour's cache. */
export const priceOfUsed = (used: Used): number =>
  used.price ?? usePrice(null, used, used.cacheCreate);

/**
 * What a point of the 5-hour limit usually takes, in tokens or in money, as
 * `of` tells it: the median of the last finished windows. Null before there's
 * one to go by.
 */
export function usualCost(
  windows: readonly WindowRecord[],
  now: number,
  of: (used: Used) => number,
): number | null {
  const costs = windows
    .filter((w) => w.resetsAt <= now)
    .flatMap(({ used }) => (used && used.pct >= COST_MIN_PCT ? [of(used) / used.pct] : []))
    .filter((cost) => cost > 0)
    .slice(-COST_WINDOWS);
  return costs.length === 0 ? null : median(costs);
}

/** windows.json's (or weeks.json's) text: the windows, compact. */
export function serializeWindows(windows: readonly WindowRecord[]): string {
  return `${JSON.stringify({ version: 1, windows })}\n`;
}

const USED_KEYS = ["pct", "input", "cacheCreate", "cacheRead", "output"] as const;

function isUsed(v: unknown): v is NonNullable<WindowRecord["used"]> {
  return isObj(v) && USED_KEYS.every((k) => finite(v[k]) && v[k] >= 0);
}

/** The windows in windows.json (or weeks.json); anything unreadable is left out. */
export function parseWindows(
  text: string | null,
  shape: WindowShape = FIVE_HOUR_SHAPE,
): WindowRecord[] {
  if (text === null) return [];
  let o: unknown;
  try {
    o = JSON.parse(text);
  } catch {
    return [];
  }
  if (!isObj(o) || !Array.isArray(o.windows)) return [];
  const out: WindowRecord[] = [];
  for (const w of o.windows) {
    if (!isObj(w) || !finite(w.resetsAt) || !Array.isArray(w.samples)) continue;
    const samples = w.samples.filter(
      (s): s is [number, number] =>
        Array.isArray(s) && s.length === 2 && finite(s[0]) && finite(s[1]),
    );
    out.push({ resetsAt: w.resetsAt, samples, ...(isUsed(w.used) ? { used: w.used } : {}) });
  }
  return out.toSorted((a, b) => a.resetsAt - b.resetsAt).slice(-shape.keep);
}
