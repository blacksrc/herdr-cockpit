// Number and time formatting. Herdr's QuickJS runtime has no Intl, so this is
// done by hand, in local time through Date's getters (which QuickJS supports).

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

/** "2" for "2.0". */
export function trimZero(s: string): string {
  return s.endsWith(".0") ? s.slice(0, -2) : s;
}

/** 950, 9.5k, 18.4k, 412k, 1.2M, 120M. */
export function formatTokens(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "–";
  if (n < 999.5) return String(Math.round(n));
  if (n < 99_950) return `${trimZero((n / 1e3).toFixed(1))}k`;
  if (n < 999_500) return `${Math.round(n / 1e3)}k`;
  if (n < 99_950_000) return `${trimZero((n / 1e6).toFixed(1))}M`;
  return `${Math.round(n / 1e6)}M`;
}

export function formatPercent(p: number): string {
  return Number.isFinite(p) ? `${Math.round(p)}%` : "–";
}

/** A part of something, 0–1, as "19%", or "<1%" for very little. */
export function formatShare(share: number): string {
  return share > 0 && share < 0.005 ? "<1%" : formatPercent(share * 100);
}

/** 42m, 2h12m, 3d4h. `spaced` puts a space between the parts: 2h 12m. */
export function formatDuration(sec: number, spaced = false): string {
  if (!Number.isFinite(sec) || sec <= 0) return "0m";
  if (sec < 60) return "<1m";
  const totalMin = Math.round(sec / 60);
  if (totalMin < 60) return `${totalMin}m`;
  const sp = spaced ? " " : "";
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h < 24) return m === 0 ? `${h}h` : `${h}h${sp}${m}m`;
  const d = Math.floor(h / 24);
  const hh = h % 24;
  return hh === 0 ? `${d}d` : `${d}d${sp}${hh}h`;
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** The most letters on a line of a hover text: about 400 px. */
const HOVER_LINE = 72;

/** A hover text in lines: Herdr shows it as it comes, and a long one would run off the screen. */
export function hoverText(text: string): string {
  const lines: string[] = [];
  let rest = text;
  while (rest.length > HOVER_LINE) {
    let end = rest.lastIndexOf(" ", HOVER_LINE);
    // A word longer than a line, such as a path, stays whole.
    if (end <= 0) end = rest.indexOf(" ", HOVER_LINE);
    if (end < 0) break;
    lines.push(rest.slice(0, end));
    rest = rest.slice(end + 1);
  }
  lines.push(rest);
  return lines.join("\n");
}

export type Clock = "24h" | "12h";

/** 16:40, or 4:40 PM on a 12-hour clock, in local time. */
export function formatClock(epochSec: number, clock: Clock = "24h"): string {
  const d = new Date(epochSec * 1000);
  const h = d.getHours();
  if (clock === "12h") return `${h % 12 || 12}:${pad2(d.getMinutes())} ${h < 12 ? "AM" : "PM"}`;
  return `${pad2(h)}:${pad2(d.getMinutes())}`;
}

/** Sun, Mon, …, in local time. */
export function formatWeekday(epochSec: number): string {
  return WEEKDAYS[new Date(epochSec * 1000).getDay()] ?? "?";
}

/** "Tue 22 Dec", in local time. */
export function formatDate(epochSec: number): string {
  const d = new Date(epochSec * 1000);
  return `${formatWeekday(epochSec)} ${d.getDate()} ${MONTHS[d.getMonth()] ?? ""}`;
}

export function sameLocalDay(a: number, b: number): boolean {
  const x = new Date(a * 1000);
  const y = new Date(b * 1000);
  return (
    x.getFullYear() === y.getFullYear() &&
    x.getMonth() === y.getMonth() &&
    x.getDate() === y.getDate()
  );
}

/**
 * How long until a moment, for reset countdowns: "42m" or "2h12m" within a
 * day, then the weekday ("Sun"), or "7d" when that weekday is today's.
 */
export function formatUntil(epochSec: number, now: number, spaced = false): string {
  const delta = epochSec - now;
  if (delta <= 0) return "now";
  if (delta < 86_400) return formatDuration(delta, spaced);
  const day = formatWeekday(epochSec);
  return day === formatWeekday(now) ? `${Math.round(delta / 86_400)}d` : day;
}

/** When a moment falls, for "empty by …": "16:40" today, "Fri" within a week, else "9d". */
export function formatMoment(epochSec: number, now: number, clock: Clock = "24h"): string {
  if (sameLocalDay(epochSec, now)) return formatClock(epochSec, clock);
  const delta = epochSec - now;
  if (delta > 0 && delta < 6.5 * 86_400) return formatWeekday(epochSec);
  return `${Math.round(Math.abs(delta) / 86_400)}d`;
}

/** "at 16:40" today, "by Thu 04:52" later in the week, "in 9d" beyond: for when something runs out. */
export function formatDeadline(epochSec: number, now: number, clock: Clock = "24h"): string {
  if (sameLocalDay(epochSec, now)) return `at ${formatClock(epochSec, clock)}`;
  const delta = epochSec - now;
  if (delta > 0 && delta < 6.5 * 86_400)
    return `by ${formatWeekday(epochSec)} ${formatClock(epochSec, clock)}`;
  return `in ${Math.round(Math.abs(delta) / 86_400)}d`;
}

export interface TimeStyle {
  clock: Clock;
  /** A reset as the time left ("in 2h 12m") or the time of day ("at 07:20"). */
  resets: "relative" | "clock";
}

export const DEFAULT_TIME: TimeStyle = { clock: "24h", resets: "relative" };

/**
 * A reset, long ("resets in 2h 12m", "resets Thu", "resets at 07:20",
 * "resets Thu 07:20") and short for the status bar ("2h12m", "Thu", "07:20").
 */
export function formatReset(
  epochSec: number,
  now: number,
  style: TimeStyle = DEFAULT_TIME,
): { long: string; short: string } {
  const delta = epochSec - now;
  if (delta <= 0) return { long: "resets now", short: "now" };
  if (style.resets === "clock") {
    const at = formatClock(epochSec, style.clock);
    if (sameLocalDay(epochSec, now)) return { long: `resets at ${at}`, short: at };
    if (delta < 6.5 * 86_400) {
      const day = formatWeekday(epochSec);
      return { long: `resets ${day} ${at}`, short: day };
    }
    const days = `${Math.round(delta / 86_400)}d`;
    return { long: `resets in ${days}`, short: days };
  }
  const short = formatUntil(epochSec, now);
  return {
    long: delta < 86_400 ? `resets in ${formatUntil(epochSec, now, true)}` : `resets ${short}`,
    short,
  };
}

export function formatAgo(deltaSec: number): string {
  if (!Number.isFinite(deltaSec) || deltaSec < 5) return "just now";
  if (deltaSec < 60) return `${Math.floor(deltaSec)}s ago`;
  if (deltaSec < 3600) return `${Math.floor(deltaSec / 60)}m ago`;
  if (deltaSec < 86_400) return `${Math.floor(deltaSec / 3600)}h ago`;
  return `${Math.floor(deltaSec / 86_400)}d ago`;
}

/** The smallest of 1, 2, 2.5 and 5 × 10ⁿ that is at least `x`: a round scale end. */
export function niceCeil(x: number): number {
  if (!Number.isFinite(x) || x <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(x));
  for (const m of [1, 2, 2.5, 5, 10]) {
    if (m * p >= x * (1 - 1e-9)) return m * p;
  }
  return 10 * p;
}
