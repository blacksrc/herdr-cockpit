// Dates: the birthdays of writers, artists and thinkers, culture days, public
// holidays, flag and national days and traditions, from the calendars in
// ./calendars and the user's own dates.json. Each date has a rule, worked out on
// this computer, so nothing goes online until a date is clicked (a web search
// for it).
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

import { MONTHS, WEEKDAYS } from "./format.ts";

export type DateKind = "dayOff" | "flag" | "tradition" | "people" | "culture";

/** In the order Settings lists them. */
export const DATE_KINDS: readonly DateKind[] = ["dayOff", "flag", "tradition", "people", "culture"];

export const KIND_LABELS: Readonly<Record<DateKind, string>> = {
  dayOff: "Days off",
  flag: "Flag and national days",
  tradition: "Traditions and food days",
  people: "People's days",
  culture: "Culture days",
};

/** One of a kind, in a sentence: "Swedish · day off". */
const KIND_WORDS: Readonly<Record<DateKind, string>> = {
  dayOff: "day off",
  flag: "flag or national day",
  tradition: "tradition",
  people: "people's day",
  culture: "culture day",
};

export interface DateEntry {
  /** Its name, as its calendar's own language says it: "Midsommarafton". For a birthday, whose it is. */
  name: string;
  /** A few words in English: "Midsummer Eve", "poet". */
  about?: string;
  /** For a birthday: the year `name` was born. */
  born?: number;
  /** When it falls: see the rules above. */
  when: string;
  /** What sort of day it is. Shipped calendars always say; your own dates may not. */
  kind?: DateKind;
  /** A day off that falls on a Saturday or Sunday also gives the next free weekday off (UK bank holidays). */
  substitute?: boolean;
  /** What clicking it searches the web for; its name and its calendar's search word otherwise. */
  search?: string;
}

export interface Calendar {
  id: string;
  /** Its lane's label and its checkbox in Settings: "Swedish". */
  label: string;
  /** What it holds, for its checkbox in Settings. */
  about: string;
  /** Added to a date's name for a web search: "Sweden". */
  searchWord: string;
  /**
   * The person's own dates, from dates.json: they show whichever kinds are
   * picked, and look nothing up unless a date says what to search for.
   */
  own?: boolean;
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

/** As rules spell them, 0 for Sunday. */
const RULE_WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function leap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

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
    const wd = RULE_WEEKDAYS.indexOf(m[1] ?? "");
    const month = Number(m[2]);
    const day = Number(m[3]);
    return wd >= 0 && gregorian(month, day) ? { type: "onOrAfter", weekday: wd, month, day } : null;
  }
  m = /^([1-5]|last)-([a-z]{3}):(\d\d)$/.exec(text);
  if (m) {
    const wd = RULE_WEEKDAYS.indexOf(m[2] ?? "");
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
    case "date":
      return r.day === 29 && r.month === 2 && !leap(year) ? null : dayOf(year, r.month, r.day);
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
  const hi = to + 7;
  const [firstYear] = civil(lo);
  const [lastYear] = civil(hi);
  const out: { hit: DateHit; order: number }[] = [];
  calendars.forEach((calendar, c) => {
    const own: { hit: DateHit; order: number }[] = [];
    calendar.dates.forEach((entry, e) => {
      const when = whenOf(entry.when);
      if (!when) return;
      // Days after Easter, a Persian date or a weekday after one can be in the year beside its own.
      const beside = when.rule.type === "date" ? 0 : 1;
      for (let y = firstYear - beside; y <= lastYear + beside; y++) {
        const day = dayFor(when, y);
        if (day !== null && day >= lo && day <= hi) {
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

/**
 * A web search for a date: its own search words, or its name with its
 * calendar's search word, a birthday's with what the person did.
 */
export function searchUrl({ calendar, entry }: DateHit): string | null {
  if (calendar.own === true && entry.search === undefined) return null;
  const more = entry.born === undefined ? calendar.searchWord : entry.about;
  const words = entry.search ?? [entry.name, more].filter(Boolean).join(" ");
  return `https://www.google.com/search?q=${encodeURIComponent(words).replace(/%20/g, "+")}`;
}

/** What's wrong with a calendar, a line per problem; none when nothing is. */
export function checkCalendar(calendar: Calendar): string[] {
  const out: string[] = [];
  for (const e of calendar.dates) {
    const name = e.name.trim() || "(no name)";
    if (!e.name.trim()) out.push(`${calendar.label}: a date has no name`);
    if (!parseWhen(e.when)) out.push(`${calendar.label}: ${name}: can't read "${e.when}"`);
    if (e.kind === undefined) {
      if (calendar.own !== true) out.push(`${calendar.label}: ${name}: has no kind`);
    } else if (!DATE_KINDS.includes(e.kind)) {
      out.push(`${calendar.label}: ${name}: no kind "${e.kind}"`);
    }
    if (e.substitute && e.kind !== "dayOff") {
      out.push(`${calendar.label}: ${name}: only a day off can move to a weekday`);
    }
    if (e.born !== undefined && !(isYear(e.born) && e.about)) {
      out.push(
        `${calendar.label}: ${name}: a birthday needs its year, and a few words on who it is`,
      );
    }
  }
  return out;
}

// ---- the Dates page ------------------------------------------------------------

/** How many days the chart shows, from today. */
export const CHART_DAYS = 28;
/** How many dates the list under the chart shows. */
export const LIST_ROWS = 8;
/** How far ahead the list looks, today included: a year, so each date turns up once. */
const LIST_DAYS = 364;

/** A day with dates on a calendar's lane. */
export interface DatesMark {
  /** Days from today, 0 to CHART_DAYS - 1. */
  index: number;
  /** How many dates fall that day. */
  count: number;
  /** One of them is a day off. */
  dayOff: boolean;
  tip: string;
}

export interface DatesLane {
  id: string;
  label: string;
  marks: DatesMark[];
  /** Its label's tooltip. */
  tip: string;
}

export interface DatesRow {
  /** "Today", "Tomorrow" or "Thu 31 Dec". */
  date: string;
  name: string;
  about: string | null;
  /** On the right: "Swedish", or "Swedish · in 6 days" after tomorrow. */
  aside: string;
  today: boolean;
  dayOff: boolean;
  /** Its web search; null for one of your own that names none. */
  url: string | null;
  tip: string;
}

export interface DatesView {
  /** The top bar's "Fri 25 Dec". */
  today: string;
  /** No calendar is picked in Settings. */
  noCalendars: boolean;
  /** Every kind of date is turned off in Settings, and there are none of your own. */
  noKinds: boolean;
  /** One per calendar picked, in Settings' order. */
  lanes: DatesLane[];
  /** Under the chart, a label each week: days from today. */
  ticks: Array<{ index: number; label: string }>;
  /** The chart's Saturdays and Sundays: days from today. */
  weekends: number[];
  /** The next dates, soonest first: some past the chart's four weeks. */
  list: DatesRow[];
}

/** "Fri 25 Dec". */
export function dateLabel(day: number): string {
  const [, m, d] = civil(day);
  return `${WEEKDAYS[weekday(day)] ?? ""} ${d} ${MONTHS[m - 1] ?? ""}`;
}

/** "today", "tomorrow", "in 6 days", "in 3 weeks", "in 4 months". */
export function untilLabel(days: number): string {
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  if (days < 14) return `in ${days} days`;
  if (days < 60) return `in ${Math.round(days / 7)} weeks`;
  return `in ${Math.round(days / 30)} months`;
}

/** Whether a date shows: one of the kinds picked, or one of the person's own. */
function shows(hit: DateHit, wanted: ReadonlySet<DateKind>): boolean {
  return hit.calendar.own === true || (hit.entry.kind !== undefined && wanted.has(hit.entry.kind));
}

/** What a date says about itself: a weekday off what it stands in for, a birthday the year too. */
function aboutOf({ entry, substitute }: DateHit): string | null {
  const { about, born } = entry;
  if (substitute) return "substitute day";
  if (born === undefined) return about ?? null;
  return about === undefined ? `born ${born}` : `${about}, born ${born}`;
}

/** What sort of day it is, in a sentence; null for one of your own that doesn't say. */
function kindOf({ entry }: DateHit): string | null {
  if (entry.born !== undefined) return "birthday";
  return entry.kind === undefined ? null : KIND_WORDS[entry.kind];
}

/** "Juldagen (Christmas Day)". */
function titleOf(hit: DateHit): string {
  const about = aboutOf(hit);
  return about ? `${hit.entry.name} (${about})` : hit.entry.name;
}

function whenOn(day: number, today: number): string {
  const n = day - today;
  return n === 0 ? "today" : n === 1 ? "tomorrow" : untilLabel(n);
}

/**
 * The Dates page: the next four weeks on a lane per calendar, and the next
 * dates in a list, keeping only the kinds picked.
 */
export function datesView(
  calendars: readonly Calendar[],
  kinds: readonly DateKind[],
  today: number,
): DatesView {
  const wanted = new Set(kinds);
  const own = calendars.some((c) => c.own === true);
  const within = (days: number) =>
    datesBetween(calendars, today, today + days).filter((h) => shows(h, wanted));
  const chart = within(CHART_DAYS - 1);
  // A few calendars fill the list with the next four weeks: only one or two need the year for it.
  const soon = chart.length < LIST_ROWS ? within(LIST_DAYS) : chart;

  const lanes = calendars.map((calendar): DatesLane => {
    const byDay = new Map<number, DateHit[]>();
    for (const h of chart) {
      if (h.calendar === calendar) byDay.set(h.day, [...(byDay.get(h.day) ?? []), h]);
    }
    const marks = [...byDay].map(([day, hits]): DatesMark => ({
      index: day - today,
      count: hits.length,
      dayOff: hits.some((h) => h.entry.kind === "dayOff"),
      tip: `${dateLabel(day)}, ${whenOn(day, today)}: ${hits.map(titleOf).join(" · ")}`,
    }));
    const n = marks.reduce((sum, m) => sum + m.count, 0);
    const tip =
      n === 0
        ? `${calendar.label}: nothing in the next four weeks`
        : `${calendar.label}: ${n === 1 ? "one date" : `${n} dates`} in the next four weeks`;
    return { id: calendar.id, label: calendar.label, marks, tip };
  });

  const list = soon.slice(0, LIST_ROWS).map((h): DatesRow => {
    const n = h.day - today;
    const when = whenOn(h.day, today);
    const kind = kindOf(h);
    const url = searchUrl(h);
    const where = kind === null ? h.calendar.label : `${h.calendar.label} · ${kind}`;
    const look = url === null ? "" : " Click to look it up on the web.";
    return {
      date: n === 0 ? "Today" : n === 1 ? "Tomorrow" : dateLabel(h.day),
      name: h.entry.name,
      about: aboutOf(h),
      aside: n <= 1 ? h.calendar.label : `${h.calendar.label} · ${when}`,
      today: n === 0,
      dayOff: h.entry.kind === "dayOff",
      url,
      tip: `${titleOf(h)}: ${dateLabel(h.day)}, ${when} · ${where}.${look}`,
    };
  });

  const ticks = [0, 7, 14, 21].map((index) => {
    const [, m, d] = civil(today + index);
    return { index, label: index === 0 ? "today" : `${d} ${MONTHS[m - 1] ?? ""}` };
  });
  const weekends: number[] = [];
  for (let i = 0; i < CHART_DAYS; i++) {
    const wd = weekday(today + i);
    if (wd === 0 || wd === 6) weekends.push(i);
  }
  return {
    today: dateLabel(today),
    noCalendars: calendars.length === 0,
    noKinds: wanted.size === 0 && !own,
    lanes,
    ticks,
    weekends,
    list,
  };
}

// ---- the status bar's dot ----------------------------------------------------

/** The status bar's dot: today's dates, or else tomorrow's. */
export interface DatesDot {
  /** "Juldagen & Christmas Day +1 today". */
  word: string;
  /**
   * For a full status bar, one name and the rest, "Juldagen" and "+2 today";
   * squeezed further, the name alone, cut short to fit.
   */
  short: { name: string; rest: string };
  /** Today's dates (bright) rather than tomorrow's (dim). */
  today: boolean;
  tip: string;
}

/** How many names the dot shows before a count. */
const DOT_NAMES = 2;

/** Days off come first, birthdays last. */
function rank({ entry }: DateHit): number {
  if (entry.kind === "dayOff") return 0;
  return entry.born === undefined ? 1 : 2;
}

/** The dates of a day, what matters most first, and otherwise in calendar order. */
function ranked(hits: readonly DateHit[], day: number): DateHit[] {
  return hits.filter((h) => h.day === day).toSorted((a, b) => rank(a) - rank(b));
}

/** "Juldagen (Christmas Day, Swedish), Rudaki Day (poet, Persian)". */
function hitList(hits: readonly DateHit[]): string {
  return hits
    .map((h) => {
      const about = aboutOf(h);
      return `${h.entry.name} (${about === null ? "" : `${about}, `}${h.calendar.label})`;
    })
    .join(", ");
}

/**
 * The status bar's dot: the dates of the kinds picked today or, when today
 * has none, tomorrow, days off first and birthdays last. Null when neither day
 * has one.
 */
export function datesDot(
  calendars: readonly Calendar[],
  kinds: readonly DateKind[],
  today: number,
): DatesDot | null {
  const wanted = new Set(kinds);
  const own = calendars.some((c) => c.own === true);
  if (calendars.length === 0 || (wanted.size === 0 && !own)) return null;
  const hits = datesBetween(calendars, today, today + 1).filter((h) => shows(h, wanted));
  const now = ranked(hits, today);
  const next = ranked(hits, today + 1);
  const shown = now.length > 0 ? now : next;
  if (shown.length === 0) return null;
  // One name per day, though two calendars may both have it.
  const names = [...new Set(shown.map((h) => h.entry.name))];
  const more = (named: number) => (names.length > named ? ` +${names.length - named}` : "");
  // A birthday or two say so. More of them, or one beside another sort of day, are names only.
  const [first = ""] = names;
  const born = names.length <= DOT_NAMES && shown.every((h) => h.entry.born !== undefined);
  const word = born
    ? `${names.join(" & ")}'s birthday${names.length > 1 ? "s" : ""}`
    : `${names.slice(0, DOT_NAMES).join(" & ")}${more(DOT_NAMES)}`;
  const isToday = now.length > 0;
  const when = isToday ? "today" : "tomorrow";
  const tip = [
    now.length > 0 ? `Today: ${hitList(now)}.` : null,
    next.length > 0 ? `Tomorrow: ${hitList(next)}.` : null,
    "Click for the Dates page.",
  ];
  return {
    word: `${word} ${when}`,
    short: { name: names.length === 1 ? word : first, rest: `${more(1)} ${when}`.trim() },
    today: isToday,
    tip: tip.filter((t) => t !== null).join(" "),
  };
}

// ---- while you wait ----------------------------------------------------------

/** One of today's dates, to read while a limit is used up. */
export interface Reading {
  /** "While you wait: the novelist Maria Edgeworth was born on this day in 1768." */
  text: string;
  /** Its web search; null for one of your own that names none. */
  url: string | null;
  tip: string;
}

/** For so long it's the same one, seconds. */
const READ_SEC = 30 * 60;

/** "the novelist Maria Edgeworth", "Lewis Carroll (writer, Alice)". */
function personOf({ name, about }: DateEntry): string {
  if (about === undefined) return name;
  return /,| of /.test(about) ? `${name} (${about})` : `the ${about} ${name}`;
}

/** What there is to read today of the kinds picked: who was born, or else which day it is. */
export function toRead(
  calendars: readonly Calendar[],
  kinds: readonly DateKind[],
  today: number,
): Reading[] {
  const wanted = new Set(kinds);
  const hits = datesBetween(calendars, today, today).filter((h) => shows(h, wanted));
  const born = hits.filter((h) => h.entry.born !== undefined);
  const texts = new Map<string, Reading>();
  for (const hit of born.length > 0 ? born : hits) {
    const { entry } = hit;
    const what =
      entry.born === undefined
        ? `today is ${titleOf(hit)}`
        : `${personOf(entry)} was born on this day in ${entry.born}`;
    const url = searchUrl(hit);
    // Somebody can be in more than one calendar.
    if (texts.has(entry.name)) continue;
    texts.set(entry.name, {
      text: `While you wait: ${what}.`,
      url,
      tip: `From your calendars (Settings → Dates).${url === null ? "" : " Click to look it up on the web."}`,
    });
  }
  return [...texts.values()];
}

/** The one to read now: another one every half hour, if there are more. */
export function readingAt(all: readonly Reading[], now: number): Reading | null {
  return all[Math.floor(now / READ_SEC) % all.length] ?? null;
}

// ---- your own dates ----------------------------------------------------------

/** What dates.json gave: the "Mine" lane, and what's wrong with it. */
export interface OwnDates {
  /** Null when the file has no date that works. */
  calendar: Calendar | null;
  /** A line per problem; those dates, or those fields, are skipped. */
  problems: string[];
}

/** The fields a date in dates.json may have. */
const OWN_FIELDS = ["name", "about", "born", "when", "kind", "search", "substitute"];

/** What "Create dates.json" writes: one date to change. */
export const OWN_DATES_EXAMPLE = `${JSON.stringify(
  [{ name: "My birthday", about: "an example: change it", when: "06-15", kind: "people" }],
  null,
  2,
)}\n`;

/** The lane for the person's own dates. */
export function ownCalendar(dates: readonly DateEntry[]): Calendar {
  return {
    id: "mine",
    label: "Mine",
    about: "Your own dates, from dates.json.",
    searchWord: "",
    own: true,
    dates,
  };
}

function isKind(v: unknown): v is DateKind {
  return DATE_KINDS.some((k) => k === v);
}

function isYear(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 9999;
}

/** One date from dates.json, or null (and why) when it can't be used. */
function ownEntry(item: unknown, n: number, problems: string[]): DateEntry | null {
  if (typeof item !== "object" || item === null || Array.isArray(item)) {
    problems.push(`Date ${n}: not a {…} with a name and a when (skipped)`);
    return null;
  }
  const field = (key: string): unknown => Object.getOwnPropertyDescriptor(item, key)?.value;
  const name = field("name");
  if (typeof name !== "string" || name.trim() === "") {
    problems.push(`Date ${n}: it has no "name" (skipped)`);
    return null;
  }
  const which = `Date ${n} ("${name}")`;
  const when = field("when");
  if (typeof when !== "string") {
    problems.push(`${which}: it has no "when" (skipped)`);
    return null;
  }
  if (!parseWhen(when)) {
    problems.push(`${which}: can't read "when": "${when}" (skipped)`);
    return null;
  }
  const entry: DateEntry = { name, when };
  for (const key of Object.keys(item)) {
    if (!OWN_FIELDS.includes(key)) {
      problems.push(`${which}: "${key}" isn't one of ${OWN_FIELDS.join(", ")} (ignored)`);
    }
  }
  const about = field("about");
  if (typeof about === "string" && about.trim() !== "") entry.about = about;
  const born = field("born");
  if (isYear(born)) entry.born = born;
  else if (born !== undefined) {
    problems.push(`${which}: "born" is a year, such as 1958 (ignored)`);
  }
  const search = field("search");
  if (typeof search === "string" && search.trim() !== "") entry.search = search;
  const kind = field("kind");
  if (isKind(kind)) entry.kind = kind;
  else if (kind !== undefined) {
    problems.push(
      `${which}: "kind" is one of ${DATE_KINDS.join(", ")}, not ${JSON.stringify(kind)} (ignored)`,
    );
  }
  if (field("substitute") === true) {
    if (entry.kind === "dayOff") entry.substitute = true;
    else problems.push(`${which}: only a "dayOff" can move to a weekday (substitute ignored)`);
  }
  return entry;
}

/**
 * Reads dates.json: a list like [{"name": "Mum's birthday", "when": "03-14"}],
 * each date with the same fields and rules as a calendar's.
 */
export function parseOwnDates(text: string | null): OwnDates {
  if (text === null || text.trim() === "") return { calendar: null, problems: [] };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    return { calendar: null, problems: [`It isn't JSON that can be read: ${why}`] };
  }
  if (!Array.isArray(data)) {
    return {
      calendar: null,
      problems: ['It should be a list of dates: [{"name": "…", "when": "MM-DD"}]'],
    };
  }
  const list: unknown[] = data;
  const problems: string[] = [];
  const dates = list
    .map((item, i) => ownEntry(item, i + 1, problems))
    .filter((e): e is DateEntry => e !== null);
  return { calendar: dates.length > 0 ? ownCalendar(dates) : null, problems };
}
