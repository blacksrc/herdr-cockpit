// The glide path of a limit window: the straight line from nothing used when
// it opens to everything used when it resets. Above the line you burn too fast
// to last until the reset; below it you have some to spare. Plus the chart's line
// of real use.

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

export interface CurvePoint {
  /** Unix seconds. */
  t: number;
  /** Percentage used. */
  pct: number;
}

/**
 * The window's use over time, from token counts added up at evenly spaced
 * moments (`cum`, the last one now). Counts that reach back to the window's
 * opening (`fromStart`) go from nothing used there to the current percentage.
 * Without them, it's walked back from the current percentage, token by token,
 * which needs the cost of a point.
 */
export function glideCurve(
  cum: ReadonlyArray<{ t: number; tokens: number }>,
  usedPct: number,
  tokensPerPct: number | null,
  fromStart: boolean,
): CurvePoint[] {
  const last = cum[cum.length - 1];
  if (!last) return [];
  if (fromStart && last.tokens > 0) {
    return cum.map((c) => ({ t: c.t, pct: clamp((usedPct * c.tokens) / last.tokens, 0, 100) }));
  }
  if (tokensPerPct === null || tokensPerPct <= 0) return [];
  return cum.map((c) => ({
    t: c.t,
    pct: clamp(usedPct - (last.tokens - c.tokens) / tokensPerPct, 0, 100),
  }));
}
