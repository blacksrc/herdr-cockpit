// The one answer Cockpit is opened for, at the top of Claude's page: will the
// limit last? It's the 5-hour limit's, unless the weekly one stops you first.
// Once one is used up, it's when you can go on.

import { CLOSE_SEC, type Forecast } from "./forecast.ts";
import { formatMoment, formatPercent, formatSpan, formatWhen, type Clock } from "./format.ts";
import { RESUME_DELAY_SEC } from "./hold.ts";
import type { AgentHold, FuelModel, Level } from "./model.ts";
import { FIVE_HOURS } from "./pace.ts";

export interface Outlook {
  /** "Runs out around 15:50", "Lasts until the reset", or "Back at 14:41". */
  title: string;
  level: Level;
  /** Under it: "49m before the reset at 16:39, if you go on like this". */
  detail: string;
  /** What's worth knowing of the weekly limit, when the answer is about the other one. */
  more: { text: string; level: Level } | null;
  /** How Cockpit knows, for the tooltip. */
  why: string;
  /** There's nothing to do but wait until then. */
  waiting?: true;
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
  back: "Claude Code says when a limit resets. ",
  resume: `Most versions of it wake the agents it stopped. Into one it hasn't, Cockpit types "continue" ${RESUME_DELAY_SEC / 60} minutes after the reset.`,
  noResume:
    "Cockpit doesn't wake the agents it stopped: Resume at reset is off (Settings → Warnings).",
  extra:
    "Your agents still get answers after the limit was used up. Usage credits pay for that, or an API key in one of them: both cost money on top of your plan.",
};

/** A limit that runs out before its reset, if you go on like this. */
type Early = FuelModel & { forecast: Forecast & { dryAt: number }; resetsAt: number };

export function runsOut(f: FuelModel | null): f is Early {
  return f !== null && f.forecast?.early === true && f.forecast.dryAt !== null;
}

/** A limit with nothing left until its reset. */
type UsedUp = FuelModel & { resetsAt: number };

export function isUsedUp(f: FuelModel | null): f is UsedUp {
  return f?.usedUp === true;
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

/** The same once it's used up: "back 14:41", "back Tue". */
export function backShort(f: UsedUp, now: number, clock: Clock): string {
  return `back ${formatMoment(f.resetsAt, now, clock)}`;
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

/** What a used-up limit means for the agents. */
export interface Stopped {
  /** The ones a limit stopped, or that landed before it. */
  held: readonly AgentHold[];
  /** Others go on, and that costs extra. */
  extra: boolean;
  /** Resume at reset is on. */
  resume: boolean;
}

const agents = (n: number, one: string, more: string): string =>
  n === 1 ? `1 agent ${one}` : `${n} agents ${more}`;

/** "Back at 14:41", and who goes on then. */
function usedUp(f: UsedUp, now: number, clock: Clock, stop: Stopped): Omit<Outlook, "more"> {
  const at = formatWhen(f.resetsAt, now, clock);
  const resets = `resets in ${formatSpan(f.resetsAt - now)}`;
  if (stop.extra)
    return {
      title: `Used up until ${at.replace(/^(at|on) /, "")}`,
      level: "warn",
      detail: `The ${f.name} limit ${resets}. What your agents use until then costs extra`,
      why: WHY.extra,
    };
  const held = stop.held.filter((h) => Math.abs(h.until - f.resetsAt) < 600);
  const auto = held.filter((h) => h.auto).length;
  const then =
    auto > 0
      ? `, and ${agents(auto, "goes on by itself", "go on by themselves")} then`
      : held.length > 0
        ? `, and ${agents(held.length, "is", "are")} stopped until then`
        : "";
  return {
    title: `Back ${at}`,
    level: "ok",
    detail: `The ${f.name} limit is used up. It ${resets}${then}`,
    why: WHY.back + (stop.resume ? WHY.resume : WHY.noResume),
    waiting: true,
  };
}

/** Null without limits. */
export function outlookOf(
  five: FuelModel | null,
  seven: FuelModel | null,
  now: number,
  clock: Clock,
  stop: Stopped = { held: [], extra: false, resume: true },
): Outlook | null {
  // Nothing goes before the last of them has reset.
  const [last] = [five, seven].filter(isUsedUp).toSorted((a, b) => b.resetsAt - a.resetsAt);
  if (last) {
    const later = last === five && runsOut(seven) ? weekly(seven, now, clock) : null;
    return { ...usedUp(last, now, clock, stop), more: later };
  }
  // Until when the 5-hour limit is the one that counts.
  const until = runsOut(five) ? five.forecast.dryAt : (five?.resetsAt ?? now + FIVE_HOURS);
  const main = runsOut(seven) && seven.forecast.dryAt < until ? seven : (five ?? seven);
  if (main === null) return null;
  const more = main === five ? weekly(seven, now, clock) : null;
  const why = WHY[main.id];
  // The 5-hour limit goes without saying.
  const own = main.id === "sevenDay";
  const { resetsAt } = main;
  if (resetsAt === null) {
    const waking = stop.held.filter((h) => h.auto && h.until <= now).length;
    return {
      title: "Full again",
      level: "ok",
      detail: waking
        ? `The ${main.name} limit has reset, and ${agents(waking, "goes on by itself", "go on by themselves")} in a few minutes`
        : `The ${main.name} limit has reset. It counts again from your next message`,
      more,
      why: waking ? WHY.back + WHY.resume : why,
    };
  }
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
