// Usage limits are account-wide, but each Claude Code session only learns them
// from its own replies, so an idle session keeps reporting old numbers. This
// picks the newest reading of each window across every session, the way a
// person would: a later reset time is a newer window, and within one window
// the higher usage is the newer one (usage only grows until the reset).
//
// Once a window resets, Claude Code leaves it out of a session's status line
// until that session's next reply. So Cockpit also keeps what it knew before
// (`known`, saved across restarts): a known window past its reset shows as a
// fresh one, rather than vanishing just as it starts over.
//
// Usage falls before the reset too, if rarely: a bigger plan, a raised spend
// limit, limits that Anthropic resets early. Only a reply that was asked for
// after the higher level was known can tell (`afterReply`).

import { SAME_WINDOW_SEC } from "./pace.ts";
import type { LimitWindow, SpendWindow, TapReading } from "./tap.ts";

/** A level as a session reports it: [percent used, when the window resets]. */
type Level = readonly [usedPct: number, resetsAt: number | null];

export interface Seen<W extends LimitWindow> {
  window: W;
  /** When this level was first seen (unix seconds). */
  firstSeen: number;
  /** Levels from before the usage fell: sessions without a reply since still report them. */
  outdated?: readonly Level[];
}

export interface AccountLimits {
  fiveHour: Seen<LimitWindow> | null;
  sevenDay: Seen<LimitWindow> | null;
  spend: Seen<SpendWindow> | null;
}

export const NO_LIMITS: AccountLimits = { fiveHour: null, sevenDay: null, spend: null };

/** Whether a level would be taken for a newer one than the window `w`. */
function beats([usedPct, resetsAt]: Level, w: LimitWindow): boolean {
  if (resetsAt === null) return false;
  if (w.resetsAt === null || resetsAt > w.resetsAt + SAME_WINDOW_SEC) return true;
  return resetsAt >= w.resetsAt - SAME_WINDOW_SEC && usedPct > w.usedPct;
}

/** The newest window among the candidates, as it was reported; `outdated` levels don't count. */
function pickNewest<W extends LimitWindow>(
  candidates: Iterable<{ window: W; at: number }>,
  outdated: readonly Level[] = [],
): Seen<W> | null {
  let best: { window: W; firstSeen: number } | null = null;
  for (const c of candidates) {
    const w = c.window;
    if (outdated.some(([pct, resetsAt]) => pct === w.usedPct && resetsAt === w.resetsAt)) continue;
    if (!best) {
      best = { window: w, firstSeen: c.at };
      continue;
    }
    const a = w.resetsAt;
    const b = best.window.resetsAt;
    if (a !== null && (b === null || a > b + SAME_WINDOW_SEC)) {
      best = { window: w, firstSeen: c.at };
    } else if (b !== null && (a === null || a < b - SAME_WINDOW_SEC)) {
      // an older window: ignore it
    } else if (w.usedPct > best.window.usedPct) {
      best = { window: w, firstSeen: c.at };
    } else if (w.usedPct === best.window.usedPct) {
      best.firstSeen = Math.min(best.firstSeen, c.at);
    }
  }
  if (!best) return null;
  const { window } = best;
  const still = outdated.filter((level) => beats(level, window));
  return still.length > 0 ? { ...best, outdated: still } : best;
}

/** What a window shows at `now`: once past its reset, nothing is used and the next reset is unknown. */
export function windowAt<W extends LimitWindow>(seen: Seen<W> | null, now: number): Seen<W> | null {
  if (!seen) return null;
  const resetsAt = seen.window.resetsAt;
  if (resetsAt !== null && resetsAt <= now) {
    // Nothing used yet; the next reset is only known once a session replies again.
    return { window: { ...seen.window, usedPct: 0, resetsAt: null }, firstSeen: resetsAt };
  }
  return seen;
}

export function newestWindow<W extends LimitWindow>(
  candidates: Iterable<{ window: W; at: number }>,
  now: number,
): Seen<W> | null {
  return windowAt(pickNewest(candidates), now);
}

/** The newest of each window across the readings and what was known before, as reported. */
export function latestLimits(
  readings: Iterable<TapReading>,
  known: AccountLimits = NO_LIMITS,
): AccountLimits {
  const five: Array<{ window: LimitWindow; at: number }> = [];
  const seven: Array<{ window: LimitWindow; at: number }> = [];
  const spend: Array<{ window: SpendWindow; at: number }> = [];
  if (known.fiveHour) five.push({ window: known.fiveHour.window, at: known.fiveHour.firstSeen });
  if (known.sevenDay) seven.push({ window: known.sevenDay.window, at: known.sevenDay.firstSeen });
  if (known.spend) spend.push({ window: known.spend.window, at: known.spend.firstSeen });
  for (const r of readings) {
    if (r.fiveHour) five.push({ window: r.fiveHour, at: r.at });
    if (r.sevenDay) seven.push({ window: r.sevenDay, at: r.at });
    if (r.spend) spend.push({ window: r.spend, at: r.at });
  }
  return {
    fiveHour: pickNewest(five, known.fiveHour?.outdated),
    sevenDay: pickNewest(seven, known.sevenDay?.outdated),
    spend: pickNewest(spend, known.spend?.outdated),
  };
}

/** Points a limit must fall by to count: replies that come out of order differ a little too. */
const FALL_PCT = 5;

/** The window `after` a reply, when it tells that the usage fell; null when it doesn't. */
function fallen<W extends LimitWindow>(
  known: Seen<W> | null,
  before: LimitWindow | null,
  after: W | null,
  askedAt: number,
  at: number,
  others: ReadonlyArray<LimitWindow | null>,
): Seen<W> | null {
  if (!known || !after || known.firstSeen > askedAt) return null;
  const [was, is] = [known.window.resetsAt, after.resetsAt];
  if (was === null || is === null || is <= at) return null;
  if (before?.usedPct === after.usedPct && before.resetsAt === is) return null;
  if (is < was - SAME_WINDOW_SEC) {
    // An earlier reset is another account's, unless this very session had the later one.
    const had = before?.resetsAt ?? null;
    if (had === null || Math.abs(had - was) > SAME_WINDOW_SEC) return null;
  } else if (known.window.usedPct - after.usedPct < FALL_PCT) return null;
  const levels: Level[] = [known.window, ...others.filter((w) => w !== null)].map(
    (w) => [w.usedPct, w.resetsAt] as const,
  );
  const outdated = [...(known.outdated ?? []), ...levels]
    .filter((level) => beats(level, after))
    .filter((x, i, all) => all.findIndex((y) => y[0] === x[0] && y[1] === x[1]) === i);
  return { window: after, firstSeen: at, outdated };
}

/**
 * The known limits after a reading of a session, given the one `before` it.
 * When it had a reply in between (its time on the API grew) that says less
 * than what's known, the usage really fell, and what the other `readings`
 * still say is outdated. A slow reply can bring numbers from its start, so it
 * only counts when the known level was there before it was asked for.
 */
export function afterReply(
  known: AccountLimits,
  before: TapReading | undefined,
  after: TapReading,
  readings: Iterable<TapReading>,
): AccountLimits {
  if (!before || before.terminal !== after.terminal) return known;
  if (before.apiMs === null || after.apiMs === null || after.apiMs <= before.apiMs) return known;
  const askedAt = after.at - (after.apiMs - before.apiMs) / 1000;
  const others = [...readings].filter((r) => r.sessionId !== after.sessionId);
  const five = others.map((r) => r.fiveHour);
  const seven = others.map((r) => r.sevenDay);
  const spend = others.map((r) => r.spend);
  const { at } = after;
  return {
    fiveHour:
      fallen(known.fiveHour, before.fiveHour, after.fiveHour, askedAt, at, five) ?? known.fiveHour,
    sevenDay:
      fallen(known.sevenDay, before.sevenDay, after.sevenDay, askedAt, at, seven) ?? known.sevenDay,
    spend: fallen(known.spend, before.spend, after.spend, askedAt, at, spend) ?? known.spend,
  };
}

function newer<W extends LimitWindow>(x: Seen<W> | null, y: Seen<W> | null): Seen<W> | null {
  const both = [x, y].filter((v): v is Seen<W> => v !== null);
  return pickNewest(
    both.map((v) => ({ window: v.window, at: v.firstSeen })),
    both.flatMap((v) => v.outdated ?? []),
  );
}

/** The newer of each window between two sets of known limits. */
export function mergeKnown(a: AccountLimits, b: AccountLimits): AccountLimits {
  return {
    fiveHour: newer(a.fiveHour, b.fiveHour),
    sevenDay: newer(a.sevenDay, b.sevenDay),
    spend: newer(a.spend, b.spend),
  };
}

/** Every window as it stands at `now`. */
export function limitsAt(known: AccountLimits, now: number): AccountLimits {
  return {
    fiveHour: windowAt(known.fiveHour, now),
    sevenDay: windowAt(known.sevenDay, now),
    spend: windowAt(known.spend, now),
  };
}

export function mergeLimits(
  readings: Iterable<TapReading>,
  now: number,
  known: AccountLimits = NO_LIMITS,
): AccountLimits {
  return limitsAt(latestLimits(readings, known), now);
}

// ---- saved between runs --------------------------------------------------------

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function numOrNull(v: unknown): number | null | undefined {
  return v === null ? null : (num(v) ?? undefined);
}

function parseLevels(v: unknown): Level[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((level): Level[] => {
    if (!Array.isArray(level)) return [];
    const [usedPct, resetsAt] = [num(level[0]), numOrNull(level[1])];
    return usedPct === null || resetsAt === undefined ? [] : [[usedPct, resetsAt]];
  });
}

function parseSeen(v: unknown): Seen<LimitWindow> | null {
  if (!isObj(v) || !isObj(v.window)) return null;
  const usedPct = num(v.window.usedPct);
  const resetsAt = numOrNull(v.window.resetsAt);
  const firstSeen = num(v.firstSeen);
  if (usedPct === null || resetsAt === undefined || firstSeen === null) return null;
  const outdated = parseLevels(v.outdated);
  return {
    window: { usedPct, resetsAt },
    firstSeen,
    ...(outdated.length > 0 ? { outdated } : {}),
  };
}

function parseSpend(v: unknown): Seen<SpendWindow> | null {
  const seen = parseSeen(v);
  if (!seen || !isObj(v) || !isObj(v.window)) return null;
  const w = v.window;
  const period = typeof w.period === "string" ? w.period : null;
  return {
    ...seen,
    window: { ...seen.window, usedUsd: num(w.usedUsd), limitUsd: num(w.limitUsd), period },
  };
}

/** Reads what limits.json saved; anything unreadable is simply not known. */
export function parseKnownLimits(text: string | null): AccountLimits {
  if (text === null) return NO_LIMITS;
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    return NO_LIMITS;
  }
  if (!isObj(root) || root.v !== 1) return NO_LIMITS;
  return {
    fiveHour: parseSeen(root.fiveHour),
    sevenDay: parseSeen(root.sevenDay),
    spend: parseSpend(root.spend),
  };
}

export function serializeKnownLimits(known: AccountLimits): string {
  return `${JSON.stringify({ v: 1, ...known }, null, 2)}\n`;
}
