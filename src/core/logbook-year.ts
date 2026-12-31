// The year on top of the Logbook page: a small calendar for each month, the
// more a day used the brighter. The days by project stay in logbook.json for
// good, so it fills up as the year goes on.

import { formatShare, formatTokens, MONTHS, pad2, WEEKDAYS } from "./format.ts";
import { dayKey } from "./history.ts";
import type { Folder } from "./logbook-folders.ts";
import type { Logbook } from "./logbook.ts";

/** Months shown at first, and all of them. */
export const SOME_MONTHS = 4;
export const ALL_MONTHS = 12;
/** Steps of brightness for a day with some use; 0 has none. */
export const LEVELS = 4;
/** Projects named in a day's tooltip. */
const NAMED = 3;

export interface YearDay {
  /** Its local date: "2026-12-22". */
  key: string;
  level: number;
  /** False before the first day in the logbook: nobody counted then. */
  known: boolean;
  today: boolean;
  picked: boolean;
  tip: string;
}

export interface YearMonth {
  /** "2026-12". */
  key: string;
  name: string;
  /** Places left empty before its first day, in weeks that begin on Monday. */
  lead: number;
  /** Up to today. */
  days: YearDay[];
  /** The month in one sentence, for a screen reader. */
  sum: string;
}

export interface YearView {
  /** "The last 4 months", or "shop-api, the last 12 months". */
  title: string;
  months: YearMonth[];
}

/** What the year is asked for. */
export interface YearAsk {
  /** A day that was clicked. */
  day: string | null;
  /** All twelve months, not only the last four. */
  whole: boolean;
}

/** A day's step: by the square root, so one huge day doesn't darken all the others. */
export function levelOf(weight: number, most: number): number {
  if (weight <= 0 || most <= 0) return 0;
  return Math.min(LEVELS, Math.max(1, Math.ceil(Math.sqrt(weight / most) * LEVELS)));
}

/** What one day used, in all and by folder. */
interface Used {
  weight: number;
  tokens: number;
  parts: Array<{ folder: Folder; weight: number }>;
}

const NOTHING: Used = { weight: 0, tokens: 0, parts: [] };

/** A day's use, or only one project's part of it. */
function usedOn(
  day: Readonly<Logbook["days"][string]>,
  folders: ReadonlyMap<string, Folder>,
  project: Folder | null,
): Used {
  const used: Used = { weight: 0, tokens: 0, parts: [] };
  for (const [id, [weight, tokens]] of Object.entries(day)) {
    const folder = folders.get(id);
    if (!folder || (project !== null && folder.key !== project.key)) continue;
    used.weight += weight;
    used.tokens += tokens;
    const same = used.parts.find((p) => p.folder.key === folder.key);
    if (same) same.weight += weight;
    else used.parts.push({ folder, weight });
  }
  return used;
}

/** What a day used: "1.2M new tokens. shop-api 60%, website 30%, infra 8% and 2 more." */
function told({ weight, tokens, parts }: Used, project: Folder | null): string {
  const inIt = project === null ? "" : ` in ${project.name}`;
  if (parts.length === 0) return `nothing used${inIt}.`;
  const all = `${formatTokens(tokens)} new tokens`;
  if (project !== null) return `${all}${inIt}.`;
  if (parts.length === 1) return `${all}, all in ${parts[0]?.folder.name ?? "?"}.`;
  const named = parts
    .toSorted((a, b) => b.weight - a.weight)
    .slice(0, NAMED)
    .map((p) => `${p.folder.name} ${formatShare(weight > 0 ? p.weight / weight : 0)}`)
    .join(", ");
  const more = parts.length - NAMED;
  return `${all}. ${named}${more > 0 ? ` and ${more} more` : ""}.`;
}

/**
 * The logbook's last months, for all projects or one of them. Its dates are
 * put together as text: a Date for each day is slow in Herdr.
 */
export function yearView(
  b: Logbook,
  folders: ReadonlyMap<string, Folder>,
  project: Folder | null,
  ask: YearAsk,
  now: number,
): YearView {
  const today = dayKey(now);
  const d = new Date(now * 1000);
  const monthAt = (back: number) => {
    const start = new Date(d.getFullYear(), d.getMonth() - back, 1);
    const [year, month] = [start.getFullYear(), start.getMonth()];
    return {
      key: `${year}-${pad2(month + 1)}`,
      name: MONTHS[month] ?? "",
      lead: (start.getDay() + 6) % 7,
      count: new Date(year, month + 1, 0).getDate(),
    };
  };
  // Every day of the twelve months counts for how bright one is, shown or not.
  const from = `${monthAt(ALL_MONTHS - 1).key}-01`;
  const used = new Map<string, Used>();
  let most = 0;
  let first = today;
  for (const [key, day] of Object.entries(b.days)) {
    if (key < first) first = key;
    if (key < from || key > today) continue;
    const its = usedOn(day, folders, project);
    used.set(key, its);
    most = Math.max(most, its.weight);
  }

  const shown = ask.whole ? ALL_MONTHS : SOME_MONTHS;
  const months = Array.from({ length: shown }, (_, i): YearMonth => {
    const { key: month, name, lead, count } = monthAt(shown - 1 - i);
    const days: YearDay[] = [];
    let tokens = 0;
    let busy = 0;
    for (let date = 1; date <= count; date++) {
      const key = `${month}-${pad2(date)}`;
      if (key > today) break;
      const its = used.get(key) ?? NOTHING;
      tokens += its.tokens;
      if (its.weight > 0) busy += 1;
      const known = key >= first;
      const day = `${WEEKDAYS[(lead + date) % 7] ?? ""} ${date} ${name}`;
      days.push({
        key,
        level: levelOf(its.weight, most),
        known,
        today: key === today,
        picked: key === ask.day,
        tip: `${day}${key === today ? ", today" : ""}: ${known ? told(its, project) : "before the logbook began."}`,
      });
    }
    const on = `${busy} day${busy === 1 ? "" : "s"}`;
    const sum = `${name}: ${busy === 0 ? "nothing used" : `${formatTokens(tokens)} new tokens on ${on}`}`;
    return { key: month, name, lead, days, sum };
  });
  const span = `the last ${shown} months`;
  return {
    title: project === null ? `T${span.slice(1)}` : `${project.name}, ${span}`,
    months,
  };
}
