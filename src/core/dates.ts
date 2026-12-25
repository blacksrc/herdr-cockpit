// Dates: public holidays, flag and national days, traditions and people's days,
// from the calendars in ./calendars and the user's own dates.json. Each date has
// a rule, worked out on this computer, so nothing goes online until a date is
// clicked (a web search for it).
//
// A rule (`when`) is one of:
//   12-25              a fixed date, MM-DD
//   easter+1           days after Easter Sunday, up to 300 (easter-2 before it, easter the day)
//   fa:07-20           a date in the Persian (Solar Hijri) calendar: 20 Mehr
//   fri:06-19          the first such weekday on or after MM-DD (Midsummer Eve)
//   2-sun:11           the Nth such weekday of month MM: 1 to 5, or last (last-sun:05)
//   chaharshanbe-suri  the Tuesday evening before the last Wednesday of the Persian year
// and may end in @YYYY/N: only in the years YYYY, YYYY+N, YYYY+2N, ... (an election).
// Weekdays are mon, tue, wed, thu, fri, sat and sun. A date whose rule can't be
// read is skipped; checkCalendar() names it.

export type DateKind = "dayOff" | "flag" | "tradition" | "people";

/** In the order Settings lists them. */
export const DATE_KINDS: readonly DateKind[] = ["dayOff", "flag", "tradition", "people"];

export const KIND_LABELS: Readonly<Record<DateKind, string>> = {
  dayOff: "Days off",
  flag: "Flag and national days",
  tradition: "Traditions and food days",
  people: "People's days",
};

export interface DateEntry {
  /** Its name, as its calendar's own language says it: "Midsommarafton". */
  name: string;
  /** A few words in English: "Midsummer Eve", "poet". */
  about?: string;
  /** When it falls: see the rules above. */
  when: string;
  kind: DateKind;
  /** A day off that falls on a Saturday or Sunday also gives the next free weekday off (UK bank holidays). */
  substitute?: boolean;
  /** What clicking it searches the web for; its name and its calendar's search word otherwise. */
  search?: string;
}

export interface Calendar {
  id: string;
  /** Its lane's label and its checkbox in Settings: "Swedish". */
  label: string;
  /** Added to a date's name for a web search: "Sweden". */
  searchWord: string;
  dates: readonly DateEntry[];
}

/** One date on one day. */
export interface DateHit {
  /** The day: days since 1 January 1970, a calendar day rather than a moment. */
  day: number;
  calendar: Calendar;
  entry: DateEntry;
  /** The weekday off for a day off that fell on a weekend. */
  substitute: boolean;
}

const DAY_MS = 86_400_000;

/** The day number of a calendar date (month 1–12; days past the month's end roll over). */
export function dayOf(year: number, month: number, day: number): number {
  return Math.round(Date.UTC(year, month - 1, day) / DAY_MS);
}

/** [year, month 1–12, day of the month] of a day number. */
export function civil(day: number): [number, number, number] {
  const d = new Date(day * DAY_MS);
  return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
}

/** 0 for Sunday to 6 for Saturday (1 January 1970 was a Thursday). */
export function weekday(day: number): number {
  return mod(day + 4, 7);
}

/** The calendar day it is (or was) at that moment, where this computer is. */
export function localDay(epochSec: number): number {
  const d = new Date(epochSec * 1000);
  return dayOf(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

function mod(a: number, b: number): number {
  return ((a % b) + b) % b;
}

/** Easter Sunday of a year (the anonymous Gregorian algorithm). */
export function easter(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return dayOf(year, Math.floor(n / 31), (n % 31) + 1);
}

// The Persian (Solar Hijri) calendar, with the arithmetic of the jalaali-js
// library (Borkowski, Pournader), right for the years 1 to 3177.
const FIRST_BREAK = -61;
const BREAKS = [
  9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456,
  3178,
];

/** Division and remainder that round towards zero, as in the reference code. */
function div(a: number, b: number): number {
  return Math.trunc(a / b);
}

function rem(a: number, b: number): number {
  return a - div(a, b) * b;
}

/** Nowruz, 1 Farvardin, of a Persian year. */
export function nowruz(jy: number): number {
  let leapJ = -14;
  let jp = FIRST_BREAK;
  let jump = 0;
  for (const jm of BREAKS) {
    jump = jm - jp;
    if (jy < jm) break;
    leapJ += div(jump, 33) * 8 + div(rem(jump, 33), 4);
    jp = jm;
  }
  const n = jy - jp;
  leapJ += div(n, 33) * 8 + div(rem(n, 33) + 3, 4);
  if (rem(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const gy = jy + 621;
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  return dayOf(gy, 3, 20 + leapJ - leapG);
}

/** Day jd of month jm of a Persian year: months 1–6 have 31 days, 7–11 have 30, 12 has 29 or 30. */
export function persianDay(jy: number, jm: number, jd: number): number {
  return nowruz(jy) + (jm - 1) * 31 - Math.floor(jm / 7) * (jm - 7) + jd - 1;
}

type Rule =
  | { type: "date"; month: number; day: number }
  | { type: "easter"; offset: number }
  | { type: "persian"; month: number; day: number }
  | { type: "onOrAfter"; weekday: number; month: number; day: number }
  /** nth 0 is the last one of the month. */
  | { type: "nth"; weekday: number; month: number; nth: number }
  | { type: "suri" };

export interface When {
  rule: Rule;
  /** Only in the years from, from + step, from + 2 × step, .... */
  every: { from: number; step: number } | null;
}

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function gregorian(month: number, day: number): boolean {
  return month >= 1 && month <= 12 && day >= 1 && day <= (MONTH_DAYS[month - 1] ?? 0);
}

function parseRule(text: string): Rule | null {
  if (text === "chaharshanbe-suri") return { type: "suri" };
  let m = /^easter(?:([+-])(\d{1,3}))?$/.exec(text);
  if (m) {
    const offset = Number(m[2] ?? 0) * (m[1] === "-" ? -1 : 1);
    return Math.abs(offset) <= 300 ? { type: "easter", offset } : null;
  }
  m = /^(\d\d)-(\d\d)$/.exec(text);
  if (m) {
    const month = Number(m[1]);
    const day = Number(m[2]);
    return gregorian(month, day) ? { type: "date", month, day } : null;
  }
  m = /^fa:(\d\d)-(\d\d)$/.exec(text);
  if (m) {
    const month = Number(m[1]);
    const day = Number(m[2]);
    const ok = month >= 1 && month <= 12 && day >= 1 && day <= (month <= 6 ? 31 : 30);
    return ok ? { type: "persian", month, day } : null;
  }
  m = /^([a-z]{3}):(\d\d)-(\d\d)$/.exec(text);
  if (m) {
    const wd = WEEKDAYS.indexOf(m[1] ?? "");
    const month = Number(m[2]);
    const day = Number(m[3]);
    return wd >= 0 && gregorian(month, day) ? { type: "onOrAfter", weekday: wd, month, day } : null;
  }
  m = /^([1-5]|last)-([a-z]{3}):(\d\d)$/.exec(text);
  if (m) {
    const wd = WEEKDAYS.indexOf(m[2] ?? "");
    const month = Number(m[3]);
    const nth = m[1] === "last" ? 0 : Number(m[1]);
    return wd >= 0 && month >= 1 && month <= 12 ? { type: "nth", weekday: wd, month, nth } : null;
  }
  return null;
}

/** A rule read from its text, or null if it can't be. */
export function parseWhen(text: string): When | null {
  const [ruleText = "", everyText, ...more] = text.trim().split("@");
  if (more.length > 0) return null;
  const rule = parseRule(ruleText);
  if (!rule) return null;
  if (everyText === undefined) return { rule, every: null };
  const m = /^(\d{4})\/(\d{1,3})$/.exec(everyText);
  const step = Number(m?.[2] ?? 0);
  return m && step >= 1 ? { rule, every: { from: Number(m[1]), step } } : null;
}

const parsed = new Map<string, When | null>();

function whenOf(text: string): When | null {
  let w = parsed.get(text);
  if (w === undefined) {
    w = parseWhen(text);
    parsed.set(text, w);
  }
  return w;
}

/**
 * The day a rule falls on for a year, or null when it doesn't that year (29
 * February, a fifth Monday, an off year). For a Persian rule, the year is the
 * one that starts with Nowruz in its March; Chaharshanbe Suri is in that March.
 */
export function dayFor(when: When, year: number): number | null {
  if (when.every && mod(year - when.every.from, when.every.step) !== 0) return null;
  const r = when.rule;
  switch (r.type) {
    case "date": {
      const d = dayOf(year, r.month, r.day);
      return civil(d)[1] === r.month ? d : null;
    }
    case "easter":
      return easter(year) + r.offset;
    case "persian": {
      const jy = year - 621;
      const d = persianDay(jy, r.month, r.day);
      return d < nowruz(jy + 1) ? d : null; // 30 Esfand only in leap years
    }
    case "onOrAfter": {
      const d = dayOf(year, r.month, r.day);
      return d + mod(r.weekday - weekday(d), 7);
    }
    case "nth": {
      if (r.nth === 0) {
        const last = dayOf(year, r.month + 1, 1) - 1;
        return last - mod(weekday(last) - r.weekday, 7);
      }
      const first = dayOf(year, r.month, 1);
      const d = first + mod(r.weekday - weekday(first), 7) + 7 * (r.nth - 1);
      return civil(d)[1] === r.month ? d : null;
    }
  }
  // Chaharshanbe Suri: the last day of the Persian year before, ...
  let d = nowruz(year - 621) - 1;
  while (weekday(d) !== 3) d -= 1; // ... its last Wednesday, ...
  return d - 1; // ... is celebrated the evening before
}

/** Every date of these calendars from day `from` to day `to`, both included: soonest first, then in calendar order. */
export function datesBetween(calendars: readonly Calendar[], from: number, to: number): DateHit[] {
  const lo = from - 7; // a weekend day off just before `from` can give a weekday off after it
  const firstYear = civil(lo)[0] - 1;
  const lastYear = civil(to)[0] + 1;
  const out: { hit: DateHit; order: number }[] = [];
  calendars.forEach((calendar, c) => {
    const own: { hit: DateHit; order: number }[] = [];
    calendar.dates.forEach((entry, e) => {
      const when = whenOf(entry.when);
      if (!when) return;
      for (let y = firstYear; y <= lastYear; y++) {
        const day = dayFor(when, y);
        if (day !== null && day >= lo && day <= to + 7) {
          own.push({ hit: { day, calendar, entry, substitute: false }, order: c * 10_000 + e });
        }
      }
    });
    // A day off on a weekend: the next weekday that isn't a day off already.
    const off = new Set(own.filter((x) => x.hit.entry.kind === "dayOff").map((x) => x.hit.day));
    const moved = own
      .filter((x) => x.hit.entry.substitute && x.hit.entry.kind === "dayOff")
      .filter((x) => weekday(x.hit.day) === 0 || weekday(x.hit.day) === 6)
      .toSorted((a, b) => a.hit.day - b.hit.day || a.order - b.order);
    for (const x of moved) {
      let day = x.hit.day + 1;
      while (weekday(day) === 0 || weekday(day) === 6 || off.has(day)) day += 1;
      off.add(day);
      own.push({ hit: { ...x.hit, day, substitute: true }, order: x.order + 5_000 });
    }
    out.push(...own.filter((x) => x.hit.day >= from && x.hit.day <= to));
  });
  return out.toSorted((a, b) => a.hit.day - b.hit.day || a.order - b.order).map((x) => x.hit);
}

/** A web search for a date: its own search words, or its name and its calendar's search word. */
export function searchUrl(hit: DateHit): string {
  const words =
    hit.entry.search ?? [hit.entry.name, hit.calendar.searchWord].filter(Boolean).join(" ");
  return `https://www.google.com/search?q=${encodeURIComponent(words).replace(/%20/g, "+")}`;
}

/** What's wrong with a calendar, a line per problem; none when nothing is. */
export function checkCalendar(calendar: Calendar): string[] {
  const out: string[] = [];
  for (const e of calendar.dates) {
    const name = e.name.trim() || "(no name)";
    if (!e.name.trim()) out.push(`${calendar.label}: a date has no name`);
    if (!parseWhen(e.when)) out.push(`${calendar.label}: ${name}: can't read "${e.when}"`);
    if (!DATE_KINDS.includes(e.kind)) out.push(`${calendar.label}: ${name}: no kind "${e.kind}"`);
    if (e.substitute && e.kind !== "dayOff") {
      out.push(`${calendar.label}: ${name}: only a day off can move to a weekday`);
    }
  }
  return out;
}
