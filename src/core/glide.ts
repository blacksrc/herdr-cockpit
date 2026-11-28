// The glide path of a limit window: the straight line from nothing used when
// it opens to everything used when it resets. Above the line you burn too fast
// to last until the reset; below it you have fuel to spare. Plus range (how
// long what's left lasts at the current speed) and the chart's data.

import { clamp } from "./format.ts";

export type GlideMark = "above" | "on" | "below";

export interface Glide {
  /** Where the glide path is now: the share of the window that has passed, 0–100. */
  idealPct: number;
  /** Used minus ideal, in percentage points: positive is above the path. */
  deviation: number;
  mark: GlideMark;
}

/** How a window stands against its glide path; null before its reset is known. */
export function glideSlope(
  usedPct: number,
  resetsAt: number | null,
  windowSec: number,
  now: number,
  band: number,
): Glide | null {
  if (resetsAt === null || resetsAt <= now || windowSec <= 0) return null;
  const elapsed = clamp(now - (resetsAt - windowSec), 0, windowSec);
  const idealPct = (100 * elapsed) / windowSec;
  const deviation = usedPct - idealPct;
  const mark: GlideMark = deviation > band ? "above" : deviation < -band ? "below" : "on";
  return { idealPct, deviation, mark };
}

export const GLIDE_SYMBOL: Record<GlideMark, string> = { above: "▲", on: "◆", below: "▼" };

/** "▲ 8 pts above", "◆ on the glide path", "▼ 12 pts below". */
export function glideLabel(g: Glide): string {
  const pts = Math.round(Math.abs(g.deviation));
  if (g.mark === "on") return `${GLIDE_SYMBOL.on} on the glide path`;
  return `${GLIDE_SYMBOL[g.mark]} ${pts} ${pts === 1 ? "pt" : "pts"} ${g.mark}`;
}

/**
 * Seconds what's left of the 5-hour limit lasts at `perMin` tokens a minute,
 * given what one percentage point costs; null when either isn't known or
 * nothing is being used.
 */
export function rangeSec(
  usedPct: number,
  tokensPerPct: number | null,
  perMin: number | null,
): number | null {
  if (tokensPerPct === null || tokensPerPct <= 0 || perMin === null || !(perMin > 0)) return null;
  return ((Math.max(0, 100 - usedPct) * tokensPerPct) / perMin) * 60;
}

export interface CurvePoint {
  /** Unix seconds. */
  t: number;
  /** Percentage used. */
  pct: number;
}

/**
 * The window's use over time, from token counts added up at evenly spaced
 * moments (`cum`, the last one now). With the cost of a point known, it's
 * anchored at the current percentage and walked back token by token; without
 * it, it's the token curve scaled to end at the current percentage, which
 * needs the counts to reach back to the window's opening (`fromStart`).
 */
export function glideCurve(
  cum: ReadonlyArray<{ t: number; tokens: number }>,
  usedPct: number,
  tokensPerPct: number | null,
  fromStart: boolean,
): CurvePoint[] {
  const last = cum[cum.length - 1];
  if (!last) return [];
  if (tokensPerPct !== null && tokensPerPct > 0) {
    return cum.map((c) => ({
      t: c.t,
      pct: clamp(usedPct - (last.tokens - c.tokens) / tokensPerPct, 0, 100),
    }));
  }
  if (!fromStart || last.tokens <= 0) return [];
  return cum.map((c) => ({ t: c.t, pct: clamp((usedPct * c.tokens) / last.tokens, 0, 100) }));
}

/**
 * Where the current speed takes the window: 100% at the moment it runs dry,
 * if that's before the reset, or else the level it reaches at the reset.
 */
export function projection(
  usedPct: number,
  now: number,
  resetsAt: number | null,
  range: number | null,
): CurvePoint | null {
  if (resetsAt === null || range === null || range <= 0 || usedPct >= 100 || resetsAt <= now)
    return null;
  const emptyAt = now + range;
  if (emptyAt <= resetsAt) return { t: emptyAt, pct: 100 };
  return { t: resetsAt, pct: usedPct + ((100 - usedPct) * (resetsAt - now)) / range };
}
