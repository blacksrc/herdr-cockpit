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

import type { LimitWindow, SpendWindow, TapReading } from "./tap.ts";

/** Two reset times this close apart are the same window. */
const SAME_WINDOW_SEC = 120;

export interface Seen<W extends LimitWindow> {
  window: W;
  /** When this level was first seen (unix seconds). */
  firstSeen: number;
}

export interface AccountLimits {
  fiveHour: Seen<LimitWindow> | null;
  sevenDay: Seen<LimitWindow> | null;
  spend: Seen<SpendWindow> | null;
}

export const NO_LIMITS: AccountLimits = { fiveHour: null, sevenDay: null, spend: null };

/** The newest window among the candidates, as it was reported. */
function pickNewest<W extends LimitWindow>(
  candidates: Iterable<{ window: W; at: number }>,
): Seen<W> | null {
  let best: { window: W; firstSeen: number } | null = null;
  for (const c of candidates) {
    const w = c.window;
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
  return best;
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
  return { fiveHour: pickNewest(five), sevenDay: pickNewest(seven), spend: pickNewest(spend) };
}

function newer<W extends LimitWindow>(x: Seen<W> | null, y: Seen<W> | null): Seen<W> | null {
  return pickNewest(
    [x, y]
      .filter((v): v is Seen<W> => v !== null)
      .map((v) => ({ window: v.window, at: v.firstSeen })),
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

function parseSeen(v: unknown): Seen<LimitWindow> | null {
  if (!isObj(v) || !isObj(v.window)) return null;
  const usedPct = num(v.window.usedPct);
  const resetsAt = numOrNull(v.window.resetsAt);
  const firstSeen = num(v.firstSeen);
  if (usedPct === null || resetsAt === undefined || firstSeen === null) return null;
  return { window: { usedPct, resetsAt }, firstSeen };
}

function parseSpend(v: unknown): Seen<SpendWindow> | null {
  const seen = parseSeen(v);
  if (!seen || !isObj(v) || !isObj(v.window)) return null;
  const w = v.window;
  const period = typeof w.period === "string" ? w.period : null;
  return {
    window: { ...seen.window, usedUsd: num(w.usedUsd), limitUsd: num(w.limitUsd), period },
    firstSeen: seen.firstSeen,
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
