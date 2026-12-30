// Soft landing: shortly before a limit runs dry, Cockpit asks each agent at
// work to finish its step and stop with a note, so the limit doesn't stop it
// half-way. Once the limit has reset, it tells them to go on, as part of
// Resume at reset (hold.ts, for agents the limit did stop).
//
// Each agent asked is noted in landings.json before anything is typed: a
// restart or another Herdr window then neither asks it twice nor forgets it.

import { formatClock, formatDate, formatPercent, sameLocalDay, type Clock } from "./format.ts";
import { limitName, MAX_TRIES, RESUME_WITHIN_SEC, RETRY_SEC } from "./hold.ts";
import type { AccountLimits, Seen } from "./limits.ts";
import { averagePace, FIVE_HOURS, SAME_WINDOW_SEC, SEVEN_DAYS, type PaceInfo } from "./pace.ts";
import type { LimitWindow } from "./tap.ts";

/** Of the weekly limit, 1% is about as much work as 10% of the 5-hour one. */
export const WEEK_LEFT_PCT = 1;
/** An agent that has just started gets this long before it's asked: a small job is done by then. */
export const FRESH_SEC = 120;
/** Its turn counts as over once it has been quiet this long: a queued message can start the next one at once. */
export const SETTLE_SEC = 5;
/** Work this long after it landed means someone talked to it; less is a flicker. */
export const STIR_SEC = 2;
/** How long after the reset Cockpit tells it to go on. */
export const GO_ON_DELAY_SEC = 60;

export type LandingKind = "five_hour" | "seven_day";

/** A limit nearly used up that won't last until its reset. */
export interface LowLimit {
  kind: LandingKind;
  usedPct: number;
  /** Unix seconds. */
  resetsAt: number;
}

/** An agent asked to land before a limit. */
export interface Landing {
  /** Its Claude Code session. */
  session: string;
  kind: LandingKind;
  /** The limit's reset. All times are unix seconds. */
  resetsAt: number;
  /** When Cockpit last tried to type into it, and how often since that worked. */
  tried: number;
  tries: number;
  /** When it was asked; null until the message is in. */
  asked: number | null;
  /** When its turn ended after that; null while it finishes its step. */
  landed: number | null;
  /** Cockpit is done with it: it was told to go on, or someone talked to it first. */
  over: boolean;
}

/**
 * The limit to land before now, if any: at most `left` percent of the 5-hour
 * one is left, or 1% of the weekly one, and it runs dry before its reset. The
 * weekly one first, since its reset is the one to wait for. `recent` is the
 * 5-hour pace to judge by when it isn't the window's average.
 */
export function landBefore(
  limits: AccountLimits,
  left: number,
  now: number,
  recent: PaceInfo | null = null,
): LowLimit | null {
  const low = (
    kind: LandingKind,
    seen: Seen<LimitWindow> | null,
    most: number,
    windowSec: number,
  ): LowLimit | null => {
    if (!seen) return null;
    const { usedPct, resetsAt } = seen.window;
    if (resetsAt === null || resetsAt <= now) return null;
    if (usedPct >= 100 || 100 - usedPct > most) return null;
    const pace =
      (kind === "five_hour" ? recent : null) ?? averagePace(usedPct, resetsAt, windowSec, now);
    // No pace yet, just after it opened: with this much used, it runs dry.
    return pace === null || pace.alarm ? { kind, usedPct, resetsAt } : null;
  };
  return (
    low("seven_day", limits.sevenDay, WEEK_LEFT_PCT, SEVEN_DAYS) ??
    low("five_hour", limits.fiveHour, left, FIVE_HOURS)
  );
}

/** Whether a session's own reading is of that limit: another account's agents have other limits. */
export function sharesLimit(
  reading: { fiveHour: LimitWindow | null; sevenDay: LimitWindow | null },
  low: LowLimit,
): boolean {
  const own = low.kind === "five_hour" ? reading.fiveHour : reading.sevenDay;
  return own?.resetsAt != null && sameReset(own.resetsAt, low.resetsAt);
}

function sameReset(a: number, b: number): boolean {
  return Math.abs(a - b) <= SAME_WINDOW_SEC;
}

/** What Cockpit types into an agent to land it. */
export function landText(low: LowLimit, now: number, clock: Clock): string {
  const at = formatClock(low.resetsAt, clock);
  const near = sameLocalDay(low.resetsAt, now) || low.resetsAt - now < 12 * 3600;
  const when = near ? `at ${at}` : `on ${formatDate(low.resetsAt)} at ${at}`;
  return (
    `Automatic message from Cockpit: ${formatPercent(Math.floor(low.usedPct))} of the ${limitName(low.kind)} limit is used. ` +
    `It resets ${when}. Finish the step you are on, leave the files in a working state and start nothing new. ` +
    "Then stop with a short note: what is done, and what comes next."
  );
}

/** What it types after the reset. */
export function goOnText(kind: string | null): string {
  return (
    `Automatic message from Cockpit: the ${limitName(kind)} limit has reset, so you can go on with your work. ` +
    "If nothing is left to do, say so and stop."
  );
}

const change = (l: Landing, to: Partial<Landing>): Landing => ({ ...l, ...to });

/** The landing Cockpit still follows for a session: asked, and not over. */
export function landingOf(list: readonly Landing[], session: string): Landing | null {
  return list.find((l) => l.session === session && l.asked !== null && !l.over) ?? null;
}

/** Whether another try is allowed: a claim keeps two Herdr windows from typing at once. */
function mayTry(l: Landing, now: number): boolean {
  return l.tries === 0 || (l.tries < MAX_TRIES && now - l.tried >= RETRY_SEC);
}

/**
 * Whether to ask an agent now that has worked for `workedSec` without a stop:
 * once per session and limit, and never while an earlier landing isn't over.
 */
export function askDue(
  list: readonly Landing[],
  session: string,
  low: LowLimit,
  workedSec: number,
  now: number,
): boolean {
  if (workedSec < FRESH_SEC) return false;
  return list.every(
    (l) =>
      l.session !== session ||
      (sameReset(l.resetsAt, low.resetsAt) ? l.asked === null && mayTry(l, now) : l.over),
  );
}

/** Notes a try to ask an agent, before typing; null when it isn't this window's turn any more. */
export function claimAsk(
  list: readonly Landing[],
  session: string,
  low: LowLimit,
  now: number,
): Landing[] | null {
  if (!askDue(list, session, low, FRESH_SEC, now)) return null;
  const same = (l: Landing) => l.session === session && sameReset(l.resetsAt, low.resetsAt);
  const { kind, resetsAt } = low;
  const tries = (list.find(same)?.tries ?? 0) + 1;
  return [
    ...list.filter((l) => !same(l)),
    { session, kind, resetsAt, tried: now, tries, asked: null, landed: null, over: false },
  ];
}

/** The message is in. */
export function noteAsked(
  list: readonly Landing[],
  session: string,
  low: LowLimit,
  now: number,
): Landing[] {
  return list.map((l) =>
    l.session === session && sameReset(l.resetsAt, low.resetsAt)
      ? change(l, { asked: now, tries: 0 })
      : l,
  );
}

/** How an agent looks now, for following its landing. */
export interface Look {
  /** Done or idle; false while it works or asks something. */
  quiet: boolean;
  /** For how long it has been so. */
  sec: number;
  /** The limit stopped it after all. */
  held: boolean;
}

/**
 * Follows the agents asked: one that ends its turn has landed, and one at work
 * again after that, before its reset, is somebody else's. Drops those whose
 * reset is long past. Null when nothing changed.
 */
export function followLandings(
  list: readonly Landing[],
  look: (session: string) => Look | null,
  now: number,
): Landing[] | null {
  const kept = list.filter((l) => now <= l.resetsAt + RESUME_WITHIN_SEC);
  const next = kept.map((l) => {
    const seen = l.asked === null || l.over ? null : look(l.session);
    if (seen === null) return l;
    // It stopped at the limit, half-way: that isn't a landing.
    if (seen.held) return l.landed === null ? l : change(l, { landed: null });
    if (l.landed === null) {
      return seen.quiet && seen.sec >= SETTLE_SEC
        ? change(l, { landed: Math.max(l.asked ?? 0, now - seen.sec) })
        : l;
    }
    return !seen.quiet && seen.sec >= STIR_SEC ? change(l, { over: true }) : l;
  });
  return kept.length === list.length && next.every((l, i) => l === kept[i]) ? null : next;
}

/** Whether to tell an agent now that its limit has reset. */
export function goOnDue(l: Landing | null, now: number): boolean {
  if (l === null || l.asked === null || l.over) return false;
  if (now < l.resetsAt + GO_ON_DELAY_SEC || now > l.resetsAt + RESUME_WITHIN_SEC) return false;
  return mayTry(l, now);
}

/** Notes a try to tell an agent to go on, before typing; null when it isn't due any more. */
export function claimGoOn(
  list: readonly Landing[],
  session: string,
  now: number,
): Landing[] | null {
  const mine = landingOf(list, session);
  if (!goOnDue(mine, now)) return null;
  return list.map((l) => (l === mine ? change(l, { tried: now, tries: l.tries + 1 }) : l));
}

/** Cockpit is done with a session's landing; null when it was already. */
export function endLanding(list: readonly Landing[], session: string): Landing[] | null {
  const mine = landingOf(list, session);
  if (mine === null) return null;
  return list.map((l) => (l === mine ? change(l, { over: true }) : l));
}

// ---- landings.json ------------------------------------------------------------

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function parseLanding(v: unknown): Landing | null {
  if (!isObj(v) || typeof v.session !== "string" || v.session === "") return null;
  if (v.kind !== "five_hour" && v.kind !== "seven_day") return null;
  const resetsAt = num(v.resetsAt);
  const tried = num(v.tried);
  if (resetsAt === null || tried === null) return null;
  return {
    session: v.session,
    kind: v.kind,
    resetsAt,
    tried,
    tries: num(v.tries) ?? 0,
    asked: num(v.asked),
    landed: num(v.landed),
    over: v.over === true,
  };
}

/** Reads landings.json; what can't be read is left out. */
export function parseLandings(text: string | null): Landing[] {
  let root: unknown;
  try {
    root = JSON.parse(text ?? "");
  } catch {
    return [];
  }
  if (!isObj(root) || root.v !== 1 || !Array.isArray(root.landings)) return [];
  return root.landings.map(parseLanding).filter((l) => l !== null);
}

export function serializeLandings(list: readonly Landing[]): string {
  return `${JSON.stringify({ v: 1, landings: list }, null, 2)}\n`;
}
