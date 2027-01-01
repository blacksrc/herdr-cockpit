// What you spend, for those whom no limit stops. With an API key, or a cloud
// provider, you pay Claude Code by use: its status line has no 5-hour and no
// 7-day limit then, but it says what each session has cost so far, as an
// estimate at list prices. days.json adds that up by day.

import {
  aboutUsd,
  formatClock,
  formatDate,
  formatPercent,
  formatUsd,
  formatWhen,
  type Clock,
} from "./format.ts";
import { dayKey, HISTORY_DAYS, historyDays, type Counted } from "./history.ts";
import type { AccountLimits } from "./limits.ts";
import type { Outlook } from "./outlook.ts";

/** Less than this is as good as nothing, $. */
const LEAST_USD = 0.005;
/** A spend limit this far used up is worth a look, %. */
const SPEND_WARN_PCT = 80;

const WHY =
  "What your conversations cost: Claude Code's own estimate, at list prices, so your bill can differ. It reports no 5-hour or 7-day limit here, as with an API key. The average is of the days you used it, without today.";

/** What Cockpit knows of the use so far. */
type Costs = Pick<Counted, "days" | "since">;

/**
 * Whether you pay by use: sessions have cost something, and none has told a
 * limit. One that was known before is over by then, for a day at least: until
 * the first reply after a reset Claude Code leaves it out as well.
 */
export function paidByUse(
  connected: boolean | null,
  { fiveHour, sevenDay }: AccountLimits,
  days: Costs["days"],
): boolean {
  if (connected !== true) return false;
  const known = [fiveHour, sevenDay].filter((l) => l !== null);
  if (known.some((l) => l.window.resetsAt !== null)) return false;
  const over = known.length > 0 ? dayKey(Math.max(...known.map((l) => l.firstSeen))) : "";
  return Object.entries(days).some(
    ([day, { costUsd }]) => day > over && (costUsd ?? 0) >= LEAST_USD,
  );
}

export interface Spent {
  /** "$9.40". */
  today: string;
  /** The line at the top: "$9.40 today", and what a usual day costs. */
  outlook: Outlook;
}

export function spentOf(
  { days, since }: Costs,
  spend: AccountLimits["spend"],
  now: number,
  clock: Clock,
): Spent {
  const two = historyDays(days, now);
  const costs = two.filter((d) => !d.today).map((d) => d.totals.costUsd ?? 0);
  const used = costs.filter((usd) => usd >= LEAST_USD);
  const today = two.find((d) => d.today)?.totals.costUsd ?? 0;
  const from = formatDate(since);
  const detail =
    used.length > 0
      ? `About ${aboutUsd(used.reduce((sum, usd) => sum + usd, 0) / used.length)} a day ${since > (two[0]?.from ?? 0) ? `since ${from}` : `over the last ${HISTORY_DAYS} days`}`
      : `Counted since ${dayKey(since) === dayKey(now) ? formatClock(since, clock) : from}`;
  return {
    today: formatUsd(today),
    outlook: {
      title: today < LEAST_USD ? "Nothing spent today" : `${formatUsd(today)} today`,
      level: "ok",
      detail,
      more: spendLimit(spend, now, clock),
      why: WHY,
    },
  };
}

/** The limit an organization can set for you, when Claude Code reports one. */
function spendLimit(spend: AccountLimits["spend"], now: number, clock: Clock): Outlook["more"] {
  const limit = spend?.window;
  if (!limit || limit.resetsAt === null) return null;
  const { usedPct, usedUsd, limitUsd, period, resetsAt } = limit;
  const which = period === null ? "spend limit" : `${period} spend limit`;
  const at = formatWhen(resetsAt, now, clock);
  if (usedPct >= 100) return { text: `Your ${which} is used up. It resets ${at}.`, level: "crit" };
  const of =
    usedUsd !== null && limitUsd !== null
      ? ` (${formatUsd(usedUsd)} of ${formatUsd(limitUsd)})`
      : "";
  return {
    text: `${formatPercent(usedPct)} of your ${which} is used${of}. It resets ${at}.`,
    level: usedPct >= SPEND_WARN_PCT ? "warn" : "idle",
  };
}
