// The forecast: when a limit runs out if you go on like this. Everything that
// says so asks here, so it's the same time everywhere: the line at the top of
// Claude's page, the status bar, the chart's dashed line, the warning, the fuel
// saver and Soft landing.
//
// The 5-hour limit goes by two speeds, half and half: the average since its
// window opened, and the last 30 minutes. Against recorded windows that came
// closest to the truth; the average alone is slow to see a change, and the last
// minutes alone jump about. The weekly limit goes by whole days, so a night
// doesn't count as a break, nor an afternoon as a whole day.

import { clamp } from "./format.ts";
import { findWindow, usedAt, type WindowRecord } from "./ghost.ts";
import type { AccountLimits } from "./limits.ts";
import { FIVE_HOURS, SEVEN_DAYS } from "./pace.ts";

export type LimitId = "fiveHour" | "sevenDay";

export interface Forecast {
  /** Percentage points a minute. */
  pctPerMin: number;
  /** When the limit runs out at that speed, unix seconds, as it shows; null when it never would. */
  dryAt: number | null;
  /** That's before its reset, and not just before. */
  early: boolean;
  /** Percent used at the reset, 0–100. */
  endPct: number;
}

export interface ForecastInput {
  /** Unix seconds. */
  now: number;
  limits: AccountLimits;
  speed: {
    /** What a point of the 5-hour limit costs, in tokens; null until it's learned. */
    tokensPerPct: number | null;
    /** Tokens per minute over the last 30 minutes. */
    recentPerMin?: number | null;
  };
  /** The weekly windows Cockpit recorded. */
  weeks?: readonly WindowRecord[];
  /** The times shown last. One stays until the forecast has really moved. */
  shown?: Readonly<Partial<Record<LimitId, number | null>>>;
}

/** Too early to tell: so short after a window opened, with so little used. */
const EARLY_SEC = 15 * 60;
const EARLY_PCT = 10;
/** Running out this close to the reset is lasting until it. */
const MARGIN: Record<LimitId, number> = { fiveHour: 5 * 60, sevenDay: 3600 };
const DAY_MIN = 1440;

/** Up to here a forecast is good to the minute. */
export const CLOSE_SEC = 30 * 60;

/** Farther away it's known less well, and shows in bigger steps (seconds). */
function stepOf(ahead: number): number {
  return ahead <= CLOSE_SEC ? 60 : ahead <= 6 * 3600 ? 300 : 1800;
}

/** The time as it shows: in steps, and the one `shown` stays while the forecast is still near it. */
export function steady(at: number, now: number, shown: number | null = null): number {
  const step = stepOf(at - now);
  if (shown !== null && shown > now && shown % step === 0 && Math.abs(at - shown) < step * 0.8)
    return shown;
  return Math.max(Math.round(at / step), Math.floor(now / step) + 1) * step;
}

function fiveHourSpeed(used: number, elapsedMin: number, speed: ForecastInput["speed"]): number {
  const whole = used / elapsedMin;
  const { tokensPerPct, recentPerMin = null } = speed;
  if (tokensPerPct === null || !(tokensPerPct > 0) || recentPerMin === null) return whole;
  return (whole + recentPerMin / tokensPerPct) / 2;
}

/** The average of the last whole days since the week opened; on its first day, what was used so far. */
function weekSpeed(used: number, elapsedMin: number, week: WindowRecord | undefined): number {
  const span = Math.max(1, Math.floor(elapsedMin / DAY_MIN)) * DAY_MIN;
  if (elapsedMin <= span) return used / span;
  // Without a record of it, the week so far is a straight line.
  const seen = (week?.samples ?? []).filter(([m]) => m < elapsedMin);
  const before = usedAt([...seen, [elapsedMin, used]], elapsedMin - span);
  return Math.max(0, used - before) / span;
}

/** How a limit goes on; null when it's used up, has just reset, or it's too early to tell. */
export function forecast(id: LimitId, input: ForecastInput): Forecast | null {
  const { now } = input;
  const seen = input.limits[id];
  const resetsAt = seen?.window.resetsAt ?? null;
  if (!seen || resetsAt === null || resetsAt <= now) return null;
  const used = clamp(seen.window.usedPct, 0, 100);
  const length = id === "fiveHour" ? FIVE_HOURS : SEVEN_DAYS;
  const elapsed = now - (resetsAt - length);
  if (used >= 100 || elapsed < 60) return null;
  if (id === "fiveHour" && elapsed < EARLY_SEC && used < EARLY_PCT) return null;
  const pctPerMin =
    id === "fiveHour"
      ? fiveHourSpeed(used, elapsed / 60, input.speed)
      : weekSpeed(used, elapsed / 60, findWindow(input.weeks ?? [], resetsAt));
  if (!(pctPerMin > 0)) return { pctPerMin: 0, dryAt: null, early: false, endPct: used };
  // Claude Code counts in whole points: since this one was reached, up to one more was used.
  const from = clamp(seen.firstSeen, now - 60 / pctPerMin, now);
  const dryAt = steady(from + ((100 - used) / pctPerMin) * 60, now, input.shown?.[id]);
  const early = dryAt < resetsAt - MARGIN[id];
  const endPct = early ? 100 : clamp(used + (pctPerMin * (resetsAt - from)) / 60, used, 100);
  return { pctPerMin, dryAt, early, endPct };
}
