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
const SAME_WINDOW_SEC = 120;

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

  /** Samples from the last `windowSec` that belong to the latest window. */
  recent(now: number, windowSec: number): LimitSample[] {
    const latest = this.samples[this.samples.length - 1];
    if (!latest) return [];
    return this.samples.filter(
      (s) => s.t >= now - windowSec && Math.abs(s.resetsAt - latest.resetsAt) <= SAME_WINDOW_SEC,
    );
  }

  get size(): number {
    return this.samples.length;
  }
}

/**
 * Tokens per percentage point of the 5-hour window, from samples that moved
 * at least `minDeltaPct`. `tokensBetween` counts transcript tokens in
 * (from, to], in unix seconds.
 */
export function calibrate(
  samples: readonly LimitSample[],
  tokensBetween: (fromSec: number, toSec: number) => number,
  minDeltaPct: number,
): number | null {
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (!first || !last || last.t <= first.t) return null;
  const delta = last.usedPct - first.usedPct;
  if (delta < minDeltaPct) return null;
  const tokens = tokensBetween(first.t, last.t);
  return tokens > 0 ? tokens / delta : null;
}

/**
 * Tokens per percentage point over the whole current window: every token
 * since it opened over everything used. Ready as soon as the transcripts have
 * been read back to the window's start (`coveredFrom`, unix seconds), so the
 * speed limit shows right after Herdr starts. Other devices' usage only makes
 * it more cautious. Null below `minUsedPct`, where a point is too coarse.
 */
export function windowCalibration(
  usedPct: number,
  resetsAt: number | null,
  windowSec: number,
  coveredFrom: number | null,
  tokensBetween: (fromSec: number, toSec: number) => number,
  now: number,
  minUsedPct = 3,
): number | null {
  if (resetsAt === null || coveredFrom === null || usedPct < minUsedPct) return null;
  const opened = resetsAt - windowSec;
  if (coveredFrom > opened || opened >= now) return null;
  const tokens = tokensBetween(opened, now);
  return tokens > 0 ? tokens / usedPct : null;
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
