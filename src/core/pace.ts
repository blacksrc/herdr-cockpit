// Pace: will a limit run dry before it resets, and how fast may you go?
//
// - Run-dry time: the average pace since the window opened, as Claude Code's
//   own numbers show it (usedPct over the time elapsed in the window).
// - Speed limit: how many tokens per minute the rest of the 5-hour budget can
//   take until it resets. It's learned by matching how far the 5-hour
//   percentage moved with how many tokens the transcripts show in that time.

export const FIVE_HOURS = 5 * 3600;
export const SEVEN_DAYS = 7 * 86_400;

/** Too early to tell during the first 5% of a window. */
const MIN_ELAPSED_SHARE = 0.05;
/** Two reset times this close apart are the same window's. */
export const SAME_WINDOW_SEC = 120;

export interface PaceInfo {
  /** Percentage points per minute, averaged since the window opened. */
  pctPerMin: number;
  /** Unix seconds when it would reach 100% at that pace; null when it never would. */
  dryAt: number | null;
  /** Runs dry before the window resets. */
  alarm: boolean;
}

export function averagePace(
  usedPct: number,
  resetsAt: number | null,
  windowSec: number,
  now: number,
): PaceInfo | null {
  if (resetsAt === null || resetsAt <= now) return null;
  const elapsed = now - (resetsAt - windowSec);
  if (elapsed < windowSec * MIN_ELAPSED_SHARE || elapsed > windowSec) return null;
  const pctPerMin = usedPct / (elapsed / 60);
  if (usedPct >= 100) return { pctPerMin, dryAt: now, alarm: true };
  if (pctPerMin <= 0) return { pctPerMin: 0, dryAt: null, alarm: false };
  const dryAt = now + ((100 - usedPct) / pctPerMin) * 60;
  return { pctPerMin, dryAt, alarm: dryAt < resetsAt };
}

/** The 5-hour pace from the last 30 minutes of tokens (`perMin`), when the cost of a point is known. */
export function recentPace(
  usedPct: number,
  resetsAt: number | null,
  tokensPerPct: number | null,
  perMin: number | null,
  now: number,
): PaceInfo | null {
  if (resetsAt === null || resetsAt <= now) return null;
  if (tokensPerPct === null || tokensPerPct <= 0 || perMin === null) return null;
  const pctPerMin = perMin / tokensPerPct;
  if (usedPct >= 100) return { pctPerMin, dryAt: now, alarm: true };
  if (pctPerMin <= 0) return { pctPerMin: 0, dryAt: null, alarm: false };
  const dryAt = now + ((100 - usedPct) / pctPerMin) * 60;
  return { pctPerMin, dryAt, alarm: dryAt < resetsAt };
}

export interface LimitSample {
  /** Unix seconds when this level was first seen. */
  t: number;
  usedPct: number;
  resetsAt: number;
}

/** The 5-hour percentage over time, one sample per change. */
export class LimitHistory {
  private samples: LimitSample[] = [];

  constructor(private readonly keepSec = 6 * 3600) {}

  add(s: LimitSample): void {
    const last = this.samples[this.samples.length - 1];
    if (
      last &&
      Math.abs(last.resetsAt - s.resetsAt) <= SAME_WINDOW_SEC &&
      last.usedPct === s.usedPct
    ) {
      return;
    }
    let i = this.samples.length;
    while (i > 0 && (this.samples[i - 1]?.t ?? 0) > s.t) i--;
    this.samples.splice(i, 0, s);
  }

  prune(now: number): void {
    const cutoff = now - this.keepSec;
    this.samples = this.samples.filter((s) => s.t >= cutoff);
  }

  /** Samples from the last `windowSec` that belong to the latest window, since the limit last fell in it. */
  recent(now: number, windowSec: number): LimitSample[] {
    const latest = this.samples[this.samples.length - 1];
    if (!latest) return [];
    const same = this.samples.filter(
      (s) => s.t >= now - windowSec && Math.abs(s.resetsAt - latest.resetsAt) <= SAME_WINDOW_SEC,
    );
    const fell = same.findLastIndex((s, i) => s.usedPct < (same[i - 1]?.usedPct ?? 0));
    return same.slice(Math.max(0, fell));
  }

  get size(): number {
    return this.samples.length;
  }
}

/** Tokens used here while the 5-hour limit moved by `pct` points. */
export interface Moved {
  tokens: number;
  pct: number;
}

/**
 * How far the samples moved, when that's at least `minDeltaPct`, and what was
 * used meanwhile. `tokensBetween` counts transcript tokens in (from, to], in
 * unix seconds.
 */
export function movedLately(
  samples: readonly LimitSample[],
  tokensBetween: (fromSec: number, toSec: number) => number,
  minDeltaPct: number,
): Moved | null {
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (!first || !last || last.t <= first.t) return null;
  const pct = last.usedPct - first.usedPct;
  if (pct < minDeltaPct) return null;
  return { tokens: tokensBetween(first.t, last.t), pct };
}

/**
 * The same over the whole current window: everything used, and every token
 * since it opened. Known as soon as the transcripts have been read back to the
 * window's start (`coveredFrom`, unix seconds), which is right after Herdr starts.
 */
export function movedInWindow(
  usedPct: number,
  resetsAt: number | null,
  windowSec: number,
  coveredFrom: number | null,
  tokensBetween: (fromSec: number, toSec: number) => number,
  now: number,
): Moved | null {
  if (resetsAt === null || coveredFrom === null) return null;
  const opened = resetsAt - windowSec;
  if (coveredFrom > opened || opened >= now) return null;
  return { tokens: tokensBetween(opened, now), pct: usedPct };
}

/** From this many points on, what one costs stands on its own. */
const SURE_PCT = 20;
/** With nothing to lean on it takes this many: what the first few cost can be a hundred times off. */
const ALONE_PCT = 5;
/** Use elsewhere moves the limit too, without tokens here: so far from the usual cost at most. */
const MAX_STRAY = 4;

/** What a point costs by `m`, leaning on a `steady` cost for the points it's short of SURE_PCT. */
function lean(m: Moved | null, steady: number | null): number | null {
  if (m === null || m.pct <= 0 || m.tokens <= 0) return steady;
  if (steady === null) return m.pct >= ALONE_PCT ? m.tokens / m.pct : null;
  const rest = Math.max(0, SURE_PCT - m.pct);
  return (m.tokens + steady * rest) / (m.pct + rest);
}

/**
 * Tokens per percentage point of the 5-hour limit. The last hour (`lately`)
 * follows the work best, but it leans on the whole window as long as it has
 * few points to go by, and the window on what a point usually costs. Null
 * until enough is known.
 */
export function pointCost(
  lately: Moved | null,
  window: Moved | null,
  usual: number | null,
): number | null {
  const near = (cost: number | null) =>
    cost === null || usual === null
      ? cost
      : Math.min(usual * MAX_STRAY, Math.max(usual / MAX_STRAY, cost));
  return near(lean(lately, near(lean(window, usual))));
}

/** From this part of the speed limit on, the speed shows amber. */
export const NEAR_LIMIT = 0.85;

/** Tokens per minute that would use exactly what's left of the window by its reset. */
export function speedLimit(
  tokensPerPct: number | null,
  usedPct: number,
  resetsAt: number | null,
  now: number,
): number | null {
  if (tokensPerPct === null || resetsAt === null) return null;
  const minutes = (resetsAt - now) / 60;
  if (minutes <= 0) return null;
  return (Math.max(0, 100 - usedPct) * tokensPerPct) / minutes;
}
