// The one answer Cockpit is opened for, at the top of Claude's page: will the
// limit last? It's the 5-hour limit's, unless the weekly one stops you first.

import { CLOSE_SEC, type Forecast } from "./forecast.ts";
import { formatMoment, formatPercent, formatSpan, formatWhen, type Clock } from "./format.ts";
import type { FuelModel, Level } from "./model.ts";
import { FIVE_HOURS } from "./pace.ts";

export interface Outlook {
  /** "Runs out around 15:50", or "Lasts until the reset". */
  title: string;
  level: Level;
  /** Under it: "49m before the reset at 16:39, if you go on like this". */
  detail: string;
  /** What's worth knowing of the weekly limit, when the answer is about the other one. */
  more: { text: string; level: Level } | null;
  /** How Cockpit knows, for the tooltip. */
  why: string;
}

const LIKE_THIS = "if you go on like this";
const BIG = "a good time to start something big";
/** Less than this to spare is hardly any. */
const HARDLY_PCT = 2.5;

const WHY = {
  fiveHour:
    "A forecast from two speeds, half and half: your average since this 5-hour window opened, and your last 30 minutes. A break makes the limit last longer. The further off the time is, the less exact it is.",
  sevenDay:
    "A forecast from your average day since the week opened. Quieter days make the limit last longer.",
};

/** A limit that runs out before its reset, if you go on like this. */
type Early = FuelModel & { forecast: Forecast & { dryAt: number }; resetsAt: number };

export function runsOut(f: FuelModel | null): f is Early {
  return f !== null && f.forecast?.early === true && f.forecast.dryAt !== null;
}

/** Red in the last half hour. */
export function outLevel(f: Early, now: number): Level {
  return f.forecast.dryAt - now < CLOSE_SEC ? "crit" : "warn";
}

/** "at 15:52" when it's close, "around 15:50" before that, "on Thu" days ahead. */
export function outWhen(f: Early, now: number, clock: Clock): string {
  const { dryAt } = f.forecast;
  return formatWhen(dryAt, now, clock, dryAt - now > CLOSE_SEC);
}

/** For the status bar, after the percentage: "out 15:50", "out Thu". */
export function outShort(f: Early, now: number, clock: Clock): string {
  return `out ${formatMoment(f.forecast.dryAt, now, clock)}`;
}

/** "49m before": between the two times as they show, to the minute. */
function before(f: Early): string {
  return `${formatSpan(Math.floor(f.resetsAt / 60) * 60 - f.forecast.dryAt)} before`;
}

/** In a sentence of its own: "The 5-hour limit runs out around 15:50, 49m before its reset". */
export function outSaid(f: Early, now: number, clock: Clock): string {
  return `The ${f.name} limit runs out ${outWhen(f, now, clock)}, ${before(f)} its reset`;
}

function weekly(seven: FuelModel | null, now: number, clock: Clock): Outlook["more"] {
  if (runsOut(seven))
    return { text: `${outSaid(seven, now, clock)}.`, level: outLevel(seven, now) };
  if (seven?.spare && seven.resetsAt !== null)
    return {
      text: `The weekly limit resets ${formatWhen(seven.resetsAt, now, clock)} with ${formatPercent(100 - seven.usedPct)} left: ${BIG}.`,
      level: "ok",
    };
  return null;
}

/** Null without limits, or once one is used up. */
export function outlookOf(
  five: FuelModel | null,
  seven: FuelModel | null,
  now: number,
  clock: Clock,
): Outlook | null {
  // Until when the 5-hour limit is the one that counts.
  const until = runsOut(five) ? five.forecast.dryAt : (five?.resetsAt ?? now + FIVE_HOURS);
  const main = runsOut(seven) && seven.forecast.dryAt < until ? seven : (five ?? seven);
  if (main === null || [five, seven].some((f) => f !== null && f.usedPct >= 100)) return null;
  const more = main === five ? weekly(seven, now, clock) : null;
  const why = WHY[main.id];
  // The 5-hour limit goes without saying.
  const own = main.id === "sevenDay";
  const { resetsAt } = main;
  if (resetsAt === null)
    return {
      title: "Full again",
      level: "ok",
      detail: `The ${main.name} limit has reset. It counts again from your next message`,
      more,
      why,
    };
  const reset = formatWhen(resetsAt, now, clock);
  if (runsOut(main)) {
    return {
      title: `Runs out ${outWhen(main, now, clock)}`,
      level: outLevel(main, now),
      detail: own
        ? `That's the weekly limit, ${before(main)} its reset ${reset}, ${LIKE_THIS}`
        : `${before(main)} the reset ${reset}, ${LIKE_THIS}`,
      more,
      why,
    };
  }
  if (main.forecast === null)
    return {
      title: "Just started",
      level: "ok",
      detail: `This ${own ? "week" : "5-hour window"} goes on until the reset ${reset}. In a few minutes Cockpit can tell if the limit lasts`,
      more,
      why,
    };
  const spare = 100 - main.forecast.endPct;
  const rest = main.spare
    ? `with about ${formatPercent(spare)} to spare. It doesn't carry over: ${BIG}`
    : spare < HARDLY_PCT
      ? `but only just, ${LIKE_THIS}`
      : `with about ${formatPercent(spare)} to spare ${LIKE_THIS}`;
  return {
    title: "Lasts until the reset",
    level: "ok",
    detail: own ? `The weekly limit resets ${reset}, ${rest}` : `${reset}, ${rest}`,
    more,
    why,
  };
}
