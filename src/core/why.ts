// What the speed and the limits on Claude's page mean, in whole sentences: for
// whoever points at one. (The answer above them explains itself in outlook.ts.)

import type { CockpitConfig } from "./config.ts";
import { clamp, formatPercent, formatSpan, formatWhen, type Clock } from "./format.ts";

const COUNTS: Readonly<Record<CockpitConfig["speed"]["count"], string>> = {
  new: "New tokens leave out those read again from the cache.",
  all: "All tokens count, also those read again from the cache.",
  output: "Only the tokens Claude writes count.",
};

/** What follows "over the last": "minute", "2 minutes", "90 seconds". */
function stretch(sec: number): string {
  if (sec === 60) return "minute";
  return sec % 60 === 0 ? `${sec / 60} minutes` : `${sec} seconds`;
}

/** `asShare`: as a part of the 5-hour limit per hour; "later" while that can't be told yet. */
export function speedWhy(speed: CockpitConfig["speed"], asShare: boolean | "later"): string {
  const what =
    asShare === true
      ? "How much of your 5-hour limit goes in an hour at this speed."
      : "How many tokens a minute you use.";
  const who = `All your Claude Code sessions together, over the last ${stretch(speed.windowSec)}.`;
  const later =
    "It shows as a share of the 5-hour limit once the speed limit is learned (Settings → Speed).";
  return [what, who, COUNTS[speed.count], asShare === "later" ? later : null]
    .filter(Boolean)
    .join(" ");
}

/** A limit: how much is used, how much would be at an even pace, and when it resets. */
export function limitWhy(
  usedPct: number,
  resetsAt: number | null,
  windowSec: number,
  now: number,
  clock: Clock,
): string {
  if (resetsAt === null) return "Full again. Your next message opens a new window.";
  const toReset = Math.max(0, resetsAt - now);
  const when = formatWhen(resetsAt, now, clock);
  const reset = `It resets ${when}${when.startsWith("in ") ? "" : `, in ${formatSpan(toReset)}`}.`;
  if (usedPct >= 100) return `Used up. ${reset}`;
  const left = Math.round(100 - usedPct);
  const even = clamp(100 * (1 - toReset / windowSec), 0, 100);
  return `${100 - left}% used, ${left}% left. At an even pace it would be ${formatPercent(even)} used by now. ${reset}`;
}
