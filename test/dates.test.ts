import { describe, expect, it } from "vitest";
import { FINNISH } from "../src/core/calendars/finnish.ts";
import { CALENDARS } from "../src/core/calendars/index.ts";
import * as persian from "../src/core/calendars/persian.ts";
import * as swedish from "../src/core/calendars/swedish.ts";
import * as uk from "../src/core/calendars/uk.ts";
import { WORLD } from "../src/core/calendars/world.ts";
import {
  checkCalendar,
  civil,
  DATE_KINDS,
  dayFor,
  dayOf,
  datesBetween,
  easter,
  KIND_LABELS,
  localDay,
  nowruz,
  parseWhen,
  persianDay,
  searchUrl,
  weekday,
  dateLabel,
  datesDot,
  datesView,
  OWN_DATES_EXAMPLE,
  ownCalendar,
  parseOwnDates,
  readingAt,
  toRead,
  untilLabel,
  type Calendar,
  type DateEntry,
  type DateHit,
  type DateKind,
} from "../src/core/dates.ts";

/** "2026-12-25" for a day number. */
function iso(n: number): string {
  const [y, m, d] = civil(n);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** The day number of "2026-12-25". */
function day(text: string): number {
  const [y = 0, m = 0, d = 0] = text.split("-").map(Number);
  return dayOf(y, m, d);
}

/** The day a rule gives for a year, as "YYYY-MM-DD", or null. */
function on(when: string, year: number): string | null {
  const w = parseWhen(when);
  if (!w) throw new Error(`can't read ${when}`);
  const d = dayFor(w, year);
  return d === null ? null : iso(d);
}

function lines(hits: DateHit[]): string[] {
  return hits.map(
    (h) => `${iso(h.day)} ${h.calendar.id} ${h.entry.name}${h.substitute ? " (substitute)" : ""}`,
  );
}

function calendar(dates: readonly DateEntry[], id = "test"): Calendar {
  return { id, label: id, about: "", searchWord: "", dates };
}

/** A calendar without its birthdays: what's tested on these isn't about them. */
function daysOf(c: Calendar): Calendar {
  return { ...c, dates: c.dates.filter((e) => e.born === undefined) };
}
const PERSIAN = daysOf(persian.PERSIAN);
const SWEDISH = daysOf(swedish.SWEDISH);
const UK = daysOf(uk.UK);

function weekend(d: number): boolean {
  return weekday(d) === 0 || weekday(d) === 6;
}

/** The UK's days off from one day to another. */
function ukDaysOff(from: string, to: string): string[] {
  return lines(datesBetween([UK], day(from), day(to)).filter((h) => h.entry.kind === "dayOff"));
}

/** How often a date falls in 2028, a leap year, not counting a weekday off it moves to. */
function timesIn2028(entry: DateEntry): number {
  const hits = datesBetween([calendar([entry])], day("2028-01-01"), day("2028-12-31"));
  return hits.filter((h) => !h.substitute).length;
}

/** The Swedish dates of those kinds the Dates tab lists from 1 October 2026. */
function octoberNames(kinds: DateKind[]): string[] {
  return datesView([SWEDISH], kinds, day("2026-10-01")).list.map((r) => r.name);
}

/** What there is to read on a day. */
function texts(c: readonly Calendar[], date: string, kinds: readonly DateKind[] = DATE_KINDS) {
  return toRead(c, kinds, day(date)).map((r) => r.text);
}

function hitOf(entry: DateEntry, cal: Calendar): DateHit {
  return { day: 0, calendar: cal, entry, substitute: false };
}

describe("days", () => {
  it("counts days from 1 January 1970 and back", () => {
    expect(dayOf(1970, 1, 1)).toBe(0);
    expect(iso(dayOf(2026, 12, 25))).toBe("2026-12-25");
    expect(iso(dayOf(2024, 2, 29))).toBe("2024-02-29");
    expect(iso(dayOf(2026, 13, 1))).toBe("2027-01-01");
    expect(iso(dayOf(2026, 3, 0))).toBe("2026-02-28");
  });

  it("knows the weekday, 0 for Sunday", () => {
    expect(weekday(dayOf(1970, 1, 1))).toBe(4);
    expect(weekday(dayOf(2026, 12, 25))).toBe(5);
    expect(weekday(dayOf(1969, 12, 28))).toBe(0);
  });

  it("takes the local calendar day of a moment", () => {
    expect(localDay(new Date(2026, 11, 25, 0, 5).getTime() / 1000)).toBe(dayOf(2026, 12, 25));
    expect(localDay(new Date(2026, 11, 25, 23, 55).getTime() / 1000)).toBe(dayOf(2026, 12, 25));
  });
});

describe("easter", () => {
  it.each([
    [1943, "1943-04-25"],
    [2000, "2000-04-23"],
    [2019, "2019-04-21"],
    [2024, "2024-03-31"],
    [2025, "2025-04-20"],
    [2026, "2026-04-05"],
    [2027, "2027-03-28"],
    [2038, "2038-04-25"],
    [2285, "2285-03-22"],
  ])("finds Easter Sunday %i", (year, date) => {
    expect(iso(easter(year))).toBe(date);
  });
});

describe("the Persian calendar", () => {
  it("finds Nowruz", () => {
    expect(iso(nowruz(1399))).toBe("2020-03-20");
    expect(iso(nowruz(1400))).toBe("2021-03-21");
    expect(iso(nowruz(1403))).toBe("2024-03-20");
    expect(iso(nowruz(1404))).toBe("2025-03-21");
    expect(iso(nowruz(1405))).toBe("2026-03-21");
    expect(iso(nowruz(1406))).toBe("2027-03-21");
  });

  it("finds a day of a Persian month", () => {
    expect(iso(persianDay(1405, 9, 30))).toBe("2026-12-21"); // Yalda Night
    expect(iso(persianDay(1405, 10, 4))).toBe("2026-12-25");
    expect(iso(persianDay(1405, 7, 1))).toBe(iso(persianDay(1405, 6, 31) + 1));
  });

  it("has 30 Esfand only in a leap year", () => {
    expect(on("fa:12-30", 2024)).toBe("2025-03-20"); // 1403 is a leap year
    expect(on("fa:12-30", 2025)).toBeNull();
    expect(on("fa:12-29", 2025)).toBe("2026-03-20");
  });

  it("puts Chaharshanbe Suri on the Tuesday before the year's last Wednesday", () => {
    expect(on("chaharshanbe-suri", 2022)).toBe("2022-03-15");
    expect(on("chaharshanbe-suri", 2025)).toBe("2025-03-18");
    expect(on("chaharshanbe-suri", 2026)).toBe("2026-03-17");
    expect(on("chaharshanbe-suri", 2027)).toBe("2027-03-16");
  });
});

describe("rules", () => {
  it.each([
    "12-25",
    "02-29",
    "easter",
    "easter+1",
    "easter-47",
    "easter+0",
    "fa:07-20",
    "fa:12-30",
    "fri:06-19",
    "2-sun:11",
    "5-mon:02",
    "last-sun:05",
    "chaharshanbe-suri",
    "2-sun:09@2026/4",
    " 12-25 ",
  ])("reads %j", (when) => {
    expect(parseWhen(when)).not.toBeNull();
  });

  it.each([
    "",
    "12/25",
    "13-01",
    "00-10",
    "02-30",
    "04-31",
    "easter+301",
    "easter*2",
    "fa:07-31",
    "fa:13-01",
    "fri:06-31",
    "fry:06-19",
    "6-sun:11",
    "0-sun:11",
    "first-sun:11",
    "2-sun:13",
    "12-25@26/4",
    "12-25@2026/0",
    "12-25@2026/4@1",
    "chaharshanbe",
  ])("refuses %j", (when) => {
    expect(parseWhen(when)).toBeNull();
  });

  it("works out fixed dates and 29 February", () => {
    expect(on("12-25", 2026)).toBe("2026-12-25");
    expect(on("02-29", 2028)).toBe("2028-02-29");
    expect(on("02-29", 2027)).toBeNull();
  });

  it("counts from Easter", () => {
    expect(on("easter-2", 2026)).toBe("2026-04-03");
    expect(on("easter+39", 2026)).toBe("2026-05-14");
    expect(on("easter-47", 2026)).toBe("2026-02-17");
  });

  it("finds the first such weekday on or after a date", () => {
    expect(on("fri:06-19", 2026)).toBe("2026-06-19"); // already a Friday
    expect(on("fri:06-19", 2027)).toBe("2027-06-25");
    expect(on("sat:10-31", 2026)).toBe("2026-10-31");
    expect(on("sat:10-31", 2027)).toBe("2027-11-06"); // into the next month
  });

  it("finds the Nth and the last such weekday of a month", () => {
    expect(on("2-sun:11", 2026)).toBe("2026-11-08");
    expect(on("3-thu:08", 2026)).toBe("2026-08-20");
    expect(on("last-sun:05", 2026)).toBe("2026-05-31");
    expect(on("last-mon:12", 2026)).toBe("2026-12-28");
    expect(on("5-mon:02", 2016)).toBe("2016-02-29");
    expect(on("5-mon:02", 2027)).toBeNull(); // February 2027 has four Mondays
  });

  it("keeps a rule to every Nth year", () => {
    expect(on("2-sun:09@2026/4", 2026)).toBe("2026-09-13");
    expect(on("2-sun:09@2026/4", 2022)).toBe("2022-09-11");
    expect(on("2-sun:09@2026/4", 2030)).toBe("2030-09-08");
    expect(on("2-sun:09@2026/4", 2027)).toBeNull();
    expect(on("2-sun:09@2026/4", 2025)).toBeNull();
  });
});

describe("datesBetween", () => {
  it("lists dates soonest first, then in calendar order", () => {
    const hits = datesBetween([PERSIAN, SWEDISH], day("2026-12-25"), day("2026-12-31"));
    expect(lines(hits)).toEqual([
      "2026-12-25 persian Rudaki Day",
      "2026-12-25 swedish Juldagen",
      "2026-12-26 swedish Annandag jul",
      "2026-12-31 swedish Nyårsafton",
    ]);
  });

  it("includes both ends and crosses into the next year", () => {
    const hits = datesBetween([SWEDISH], day("2026-12-31"), day("2027-01-01"));
    expect(lines(hits)).toEqual(["2026-12-31 swedish Nyårsafton", "2027-01-01 swedish Nyårsdagen"]);
  });

  it("finds a Persian date in either Persian year", () => {
    const hits = datesBetween([PERSIAN], day("2026-03-15"), day("2026-03-22"));
    expect(lines(hits)).toEqual([
      "2026-03-16 persian Parvin E'tesami Day", // 25 Esfand 1404
      "2026-03-17 persian Chaharshanbe Suri",
      "2026-03-21 persian Nowruz", // 1 Farvardin 1405
    ]);
  });

  it("keeps entries in their calendar's order on the same day", () => {
    const hits = datesBetween([SWEDISH], day("2026-04-30"), day("2026-04-30"));
    expect(lines(hits)).toEqual([
      "2026-04-30 swedish Valborgsmässoafton",
      "2026-04-30 swedish Kungens födelsedag",
    ]);
  });

  it("skips a date whose rule can't be read", () => {
    const cal = calendar([
      { name: "Broken", when: "13-45", kind: "people" },
      { name: "Fine", when: "06-01", kind: "people" },
    ]);
    expect(lines(datesBetween([cal], day("2026-01-01"), day("2026-12-31")))).toEqual([
      "2026-06-01 test Fine",
    ]);
  });

  it("returns nothing for an empty range", () => {
    expect(datesBetween([SWEDISH], day("2026-12-31"), day("2026-12-30"))).toEqual([]);
  });
});

describe("substitute days", () => {
  it("moves Christmas on a Saturday and Boxing Day on a Sunday to Monday and Tuesday", () => {
    expect(ukDaysOff("2021-12-24", "2022-01-04")).toEqual([
      "2021-12-25 uk Christmas Day",
      "2021-12-26 uk Boxing Day",
      "2021-12-27 uk Christmas Day (substitute)",
      "2021-12-28 uk Boxing Day (substitute)",
      "2022-01-01 uk New Year's Day",
      "2022-01-03 uk New Year's Day (substitute)",
    ]);
  });

  it("moves Christmas on a Sunday past Boxing Day on Monday", () => {
    expect(ukDaysOff("2022-12-24", "2023-01-03")).toEqual([
      "2022-12-25 uk Christmas Day",
      "2022-12-26 uk Boxing Day",
      "2022-12-27 uk Christmas Day (substitute)",
      "2023-01-01 uk New Year's Day",
      "2023-01-02 uk New Year's Day (substitute)",
    ]);
  });

  it("moves Boxing Day on a Saturday to Monday", () => {
    expect(ukDaysOff("2026-12-24", "2026-12-31")).toEqual([
      "2026-12-25 uk Christmas Day",
      "2026-12-26 uk Boxing Day",
      "2026-12-28 uk Boxing Day (substitute)",
    ]);
  });

  it("finds a weekday off whose day off fell before the range", () => {
    expect(ukDaysOff("2021-12-27", "2021-12-28")).toEqual([
      "2021-12-27 uk Christmas Day (substitute)",
      "2021-12-28 uk Boxing Day (substitute)",
    ]);
  });

  it.each([
    ["2026", ["01-01", "04-03", "04-06", "05-04", "05-25", "08-31", "12-25", "12-28"]],
    ["2027", ["01-01", "03-26", "03-29", "05-03", "05-31", "08-30", "12-27", "12-28"]],
    ["2028", ["01-03", "04-14", "04-17", "05-01", "05-29", "08-28", "12-25", "12-26"]],
    ["2029", ["01-01", "03-30", "04-02", "05-07", "05-28", "08-27", "12-25", "12-26"]],
  ])("matches gov.uk's bank holidays for England and Wales in %s", (year, dates) => {
    // gov.uk lists the weekday off, not the weekend day it stands in for
    const off = datesBetween([UK], day(`${year}-01-01`), day(`${year}-12-31`)).filter(
      (h) => h.entry.kind === "dayOff" && !(h.entry.substitute && !h.substitute && weekend(h.day)),
    );
    expect(off.map((h) => iso(h.day).slice(5))).toEqual(dates);
  });

  it("only moves days off that ask to", () => {
    const cal = calendar([{ name: "Saturday thing", when: "12-26", kind: "dayOff" }]);
    expect(lines(datesBetween([cal], day("2026-12-26"), day("2026-12-31")))).toEqual([
      "2026-12-26 test Saturday thing",
    ]);
  });
});

describe("searchUrl", () => {
  it("searches for a date's own words", () => {
    const entry = SWEDISH.dates.find((e) => e.name === "Nyårsdagen");
    expect(entry && searchUrl(hitOf(entry, SWEDISH))).toBe(
      "https://www.google.com/search?q=Ny%C3%A5rsdagen+Sverige",
    );
  });

  it("searches for its name and its calendar's word otherwise", () => {
    const entry: DateEntry = { name: "Bonfire Night", when: "11-05", kind: "tradition" };
    expect(searchUrl(hitOf(entry, UK))).toBe("https://www.google.com/search?q=Bonfire+Night+UK");
    expect(searchUrl(hitOf(entry, calendar([])))).toBe(
      "https://www.google.com/search?q=Bonfire+Night",
    );
  });

  it("encodes what a URL can't carry", () => {
    const entry: DateEntry = { name: "Rock & Roll Day?", when: "04-13", kind: "people" };
    expect(searchUrl(hitOf(entry, calendar([])))).toBe(
      "https://www.google.com/search?q=Rock+%26+Roll+Day%3F",
    );
  });
});

describe("the shipped calendars", () => {
  it("are listed once each, in alphabetical order", () => {
    expect(new Set(CALENDARS.map((c) => c.id)).size).toBe(36);
    const labels = CALENDARS.map((c) => c.label);
    expect(labels).toHaveLength(36);
    expect(labels).toEqual(labels.toSorted((a, b) => a.localeCompare(b)));
  });

  it("hold the expected dates", () => {
    expect([PERSIAN, SWEDISH, UK, WORLD].map((c) => c.dates.length)).toEqual([37, 44, 31, 23]);
    const birthdays = CALENDARS.flatMap((c) => c.dates).filter((e) => e.born !== undefined);
    expect(birthdays.length).toBeGreaterThan(1300);
    // Hardly a day of the year has nothing at all.
    const days = datesBetween(CALENDARS, day("2027-01-01"), day("2027-12-31")).map((h) => h.day);
    expect(new Set(days).size).toBeGreaterThan(355);
  });

  it("give a person one birthday, whichever calendars they're in", () => {
    const known = new Map<string, string>();
    for (const e of CALENDARS.flatMap((c) => c.dates)) {
      if (e.born === undefined) continue;
      const birthday = `${e.born}, ${e.when}`;
      const before = known.get(e.name) ?? birthday;
      expect([e.name, e.kind, before]).toEqual([e.name, "people", birthday]);
      known.set(e.name, birthday);
    }
  });

  it("label every kind", () => {
    expect(Object.keys(KIND_LABELS).toSorted()).toEqual([...DATE_KINDS].toSorted());
  });

  describe.each(CALENDARS.map((c) => [c.id, c] as const))("%s", (_id, cal) => {
    it("has no problems", () => {
      expect(checkCalendar(cal)).toEqual([]);
    });

    it("names each date once, without brackets, and explains it in words when it does", () => {
      const names = cal.dates.map((e) => e.name);
      expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
      expect(names.filter((n) => n !== n.trim() || /[()]/.test(n))).toEqual([]);
      expect(cal.dates.filter((e) => e.about?.trim() === "").map((e) => e.name)).toEqual([]);
    });

    it("has more than traditions, which are off at first", () => {
      expect(cal.dates.filter((e) => e.kind !== "tradition").length).toBeGreaterThan(20);
    });

    it("gives every yearly date once in a year", () => {
      const yearly = cal.dates.filter((e) => !e.when.includes("@"));
      expect(yearly.filter((e) => timesIn2028(e) !== 1).map((e) => e.name)).toEqual([]);
    });
  });
});

describe("checkCalendar", () => {
  it("names each problem", () => {
    // Read as dates.json would be, where a kind that isn't one can turn up.
    const dates: DateEntry[] = JSON.parse(`[
      { "name": "", "when": "06-01", "kind": "people" },
      { "name": "Bad rule", "when": "06-31", "kind": "people" },
      { "name": "Bad kind", "when": "06-01", "kind": "party" },
      { "name": "Moving flag", "when": "06-06", "kind": "flag", "substitute": true },
      { "name": "Some Poet", "born": 1883, "when": "07-03", "kind": "people" },
      { "name": "A Painter", "about": "painter", "born": "1883", "when": "07-04", "kind": "people" }
    ]`);
    expect(checkCalendar(calendar(dates))).toEqual([
      "test: a date has no name",
      'test: Bad rule: can\'t read "06-31"',
      'test: Bad kind: no kind "party"',
      "test: Moving flag: only a day off can move to a weekday",
      "test: Some Poet: a birthday needs its year, and a few words on who it is",
      "test: A Painter: a birthday needs its year, and a few words on who it is",
    ]);
  });
});

describe("the Dates tab", () => {
  const today = day("2026-12-25"); // a Friday
  const picked: DateKind[] = ["dayOff", "flag", "people"];
  const v = datesView([PERSIAN, SWEDISH, UK], picked, today);

  it("names days and how far off they are", () => {
    expect(dateLabel(today)).toBe("Fri 25 Dec");
    expect(dateLabel(day("2027-01-01"))).toBe("Fri 1 Jan");
    expect([0, 1, 6, 13, 14, 59, 60, 365].map(untilLabel)).toEqual([
      "today",
      "tomorrow",
      "in 6 days",
      "in 13 days",
      "in 2 weeks",
      "in 8 weeks",
      "in 2 months",
      "in 12 months",
    ]);
  });

  it("lists the next dates of the kinds picked, soonest first", () => {
    expect(v.today).toBe("Fri 25 Dec");
    expect(v.list.map((r) => [r.date, r.name, r.about, r.aside])).toEqual([
      ["Today", "Rudaki Day", "poet", "Persian"],
      ["Today", "Juldagen", "Christmas Day", "Swedish"],
      ["Today", "Christmas Day", null, "UK"],
      ["Tomorrow", "Annandag jul", "Boxing Day", "Swedish"],
      ["Tomorrow", "Boxing Day", null, "UK"],
      ["Mon 28 Dec", "Boxing Day", "substitute day", "UK · in 3 days"],
      ["Thu 31 Dec", "Nyårsafton", "New Year's Eve", "Swedish · in 6 days"],
      ["Fri 1 Jan", "Nyårsdagen", "New Year's Day", "Swedish · in 7 days"],
    ]);
    expect(v.list.map((r) => r.today)).toEqual([
      true,
      true,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(v.list[0]?.dayOff).toBe(false);
    expect(v.list[1]?.dayOff).toBe(true);
    expect(v.list[1]?.url).toBe("https://www.google.com/search?q=Juldagen+Sverige");
    expect(v.list[5]?.tip).toBe(
      "Boxing Day (substitute day): Mon 28 Dec, in 3 days · UK · day off. Click to look it up on the web.",
    );
  });

  it("gives each calendar a lane with a mark on each day it has a date", () => {
    expect(v.lanes.map((l) => [l.id, l.label, l.marks.map((m) => m.index)])).toEqual([
      ["persian", "Persian", [0, 13, 27]],
      ["swedish", "Swedish", [0, 1, 6, 7, 12]],
      ["uk", "UK", [0, 1, 3, 7]],
    ]);
    expect(v.lanes[2]?.marks[2]).toEqual({
      index: 3,
      count: 1,
      dayOff: true,
      tip: "Mon 28 Dec, in 3 days: Boxing Day (substitute day)",
    });
    expect(v.lanes[1]?.tip).toBe("Swedish: 5 dates in the next four weeks");
  });

  it("tells of a birthday what the person did, and looks both up", () => {
    const list = datesView([FINNISH], ["people"], day("2027-08-08")).list;
    expect(list[0]).toEqual({
      date: "Tomorrow",
      name: "Tove Jansson",
      about: "writer, painter, the Moomins, born 1914",
      aside: "Finnish",
      today: false,
      dayOff: false,
      url: "https://www.google.com/search?q=Tove+Jansson+writer%2C+painter%2C+the+Moomins",
      tip: "Tove Jansson (writer, painter, the Moomins, born 1914): Mon 9 Aug, tomorrow · Finnish · birthday. Click to look it up on the web.",
    });
    expect(list[1]?.aside).toBe("Finnish · in 12 days");
  });

  it("stacks the dates of one day on one mark", () => {
    const april = datesView([SWEDISH], DATE_KINDS, day("2026-04-30"));
    expect(april.lanes[0]?.marks.slice(0, 2)).toEqual([
      {
        index: 0,
        count: 2,
        dayOff: false,
        tip: "Thu 30 Apr, today: Valborgsmässoafton (Walpurgis Night) · Kungens födelsedag (the King's birthday)",
      },
      { index: 1, count: 1, dayOff: true, tip: "Fri 1 May, tomorrow: Första maj (May Day)" },
    ]);
  });

  it("leaves out the kinds not picked", () => {
    expect(octoberNames(["tradition"])).toContain("Kanelbullens dag");
    expect(octoberNames(picked)).not.toContain("Kanelbullens dag");
  });

  it("marks a date each week and the weekends under the chart", () => {
    expect(v.ticks).toEqual([
      { index: 0, label: "today" },
      { index: 7, label: "1 Jan" },
      { index: 14, label: "8 Jan" },
      { index: 21, label: "15 Jan" },
    ]);
    expect(v.weekends).toEqual([1, 2, 8, 9, 15, 16, 22, 23]);
  });

  it("says when there's nothing to show", () => {
    const none = datesView([], DATE_KINDS, today);
    expect([none.noCalendars, none.noKinds, none.lanes, none.list]).toEqual([true, false, [], []]);
    const off = datesView([SWEDISH], [], today);
    expect([off.noCalendars, off.noKinds, off.list]).toEqual([false, true, []]);
    expect(off.lanes[0]?.marks).toEqual([]);
    expect(off.lanes[0]?.tip).toBe("Swedish: nothing in the next four weeks");
  });
});

describe("the status bar's dot", () => {
  const picked: DateKind[] = ["dayOff", "flag", "people"];
  const christmas = day("2026-12-25");

  it("names today's dates, days off first", () => {
    expect(datesDot([PERSIAN, SWEDISH], picked, christmas)).toEqual({
      word: "Juldagen & Rudaki Day today",
      short: { name: "Juldagen", rest: "+1 today" },
      today: true,
      tip: "Today: Juldagen (Christmas Day, Swedish), Rudaki Day (poet, Persian). Tomorrow: Annandag jul (Boxing Day, Swedish). Click for the Dates page.",
    });
  });

  it("names two and counts the rest, or one for a full status bar", () => {
    const dot = datesDot([PERSIAN, SWEDISH, UK], picked, christmas);
    expect([dot?.word, dot?.short]).toEqual([
      "Juldagen & Christmas Day +1 today",
      { name: "Juldagen", rest: "+2 today" },
    ]);
  });

  it("names tomorrow's dates the day before, dim", () => {
    expect(datesDot([SWEDISH], picked, day("2026-12-30"))).toEqual({
      word: "Nyårsafton tomorrow",
      short: { name: "Nyårsafton", rest: "tomorrow" },
      today: false,
      tip: "Tomorrow: Nyårsafton (New Year's Eve, Swedish). Click for the Dates page.",
    });
    expect(datesDot([UK], picked, day("2026-12-27"))?.tip).toBe(
      "Tomorrow: Boxing Day (substitute day, UK). Click for the Dates page.",
    );
  });

  it("shows nothing on other days, or for the kinds not picked", () => {
    expect(datesDot([SWEDISH], picked, day("2026-12-05"))).toBeNull();
    expect(datesDot([SWEDISH], picked, day("2026-12-08"))).toBeNull();
    expect(datesDot([SWEDISH], DATE_KINDS, day("2026-12-08"))?.word).toBe(
      "Pepparkakans dag tomorrow",
    );
    expect(datesDot([], DATE_KINDS, christmas)).toBeNull();
    expect(datesDot([SWEDISH], [], christmas)).toBeNull();
  });

  it("says whose birthday it is, and with more to name, only the names", () => {
    const people = calendar([
      { name: "Franz Kafka", about: "writer", born: 1883, when: "07-03", kind: "people" },
      { name: "Leoš Janáček", about: "composer", born: 1854, when: "07-03", kind: "people" },
      { name: "Joseph Roth", about: "novelist", born: 1894, when: "09-02", kind: "people" },
    ]);
    const two = datesDot([people], picked, day("2027-07-03"));
    expect([two?.word, two?.short]).toEqual([
      "Franz Kafka & Leoš Janáček's birthdays today",
      { name: "Franz Kafka", rest: "+1 today" },
    ]);
    expect(two?.tip).toContain("Today: Franz Kafka (writer, born 1883, test), Leoš Janáček (");
    const one = datesDot([people], picked, day("2027-09-01"));
    expect([one?.word, one?.short]).toEqual([
      "Joseph Roth's birthday tomorrow",
      { name: "Joseph Roth's birthday", rest: "tomorrow" },
    ]);
    const third = {
      name: "Third",
      about: "poet",
      born: 1902,
      when: "07-03",
      kind: "people",
    } as const;
    const three = datesDot([people, calendar([third])], picked, day("2027-07-03"));
    expect(three?.word).toBe("Franz Kafka & Leoš Janáček +1 today");
  });

  it("names a day before the birthdays, whatever the calendars' order", () => {
    const roth = { name: "Joseph Roth", about: "novelist", born: 1894, when: "07-03" } as const;
    const calendars = [
      calendar([{ ...roth, kind: "people" }]),
      calendar([{ name: "Book Day", when: "07-03", kind: "culture" }]),
    ];
    const all = datesDot(calendars, DATE_KINDS, day("2027-07-03"));
    expect([all?.word, all?.short.name]).toEqual(["Book Day & Joseph Roth today", "Book Day"]);
    // Without culture days there's only the birthday.
    expect(datesDot(calendars, picked, day("2027-07-03"))?.word).toBe(
      "Joseph Roth's birthday today",
    );
  });

  it("names a date two calendars share once", () => {
    const mine = calendar([{ name: "Christmas Day", when: "12-25", kind: "dayOff" }], "mine");
    expect(datesDot([UK, mine], picked, christmas)?.word).toBe("Christmas Day today");
  });
});

describe("what there is to read while you wait", () => {
  const people: DateEntry[] = [
    { name: "Maria Edgeworth", about: "novelist", born: 1768, when: "01-01", kind: "people" },
    { name: "Lewis Carroll", about: "writer, Alice", born: 1832, when: "01-27", kind: "people" },
    { name: "Adolphe Sax", about: "inventor of the saxophone", born: 1814, when: "11-06" },
    { name: "Mum", born: 1958, when: "03-14" },
  ];
  it("says who was born on this day", () => {
    const mine = ownCalendar(people);
    expect(texts([calendar(people)], "2027-01-01")).toEqual([
      "While you wait: the novelist Maria Edgeworth was born on this day in 1768.",
    ]);
    expect(texts([calendar(people)], "2027-01-27")).toEqual([
      "While you wait: Lewis Carroll (writer, Alice) was born on this day in 1832.",
    ]);
    expect(texts([mine], "2027-11-06")).toEqual([
      "While you wait: Adolphe Sax (inventor of the saxophone) was born on this day in 1814.",
    ]);
    expect(texts([mine], "2027-03-14")).toEqual([
      "While you wait: Mum was born on this day in 1958.",
    ]);
  });

  it("is another sort of day when nobody was, and of the kinds picked", () => {
    expect(texts([SWEDISH], "2027-10-04")).toEqual([
      "While you wait: today is Kanelbullens dag (Cinnamon Bun Day).",
    ]);
    expect(texts([SWEDISH], "2027-10-04", ["people"])).toEqual([]);
    expect(texts([SWEDISH, calendar([{ ...people[0]!, when: "10-04" }])], "2027-10-04")).toEqual([
      "While you wait: the novelist Maria Edgeworth was born on this day in 1768.",
    ]);
    expect(texts([], "2027-10-04")).toEqual([]);
  });

  it("names somebody in two calendars once, and looks them up on the web", () => {
    const [one, ...more] = toRead(
      [calendar(people, "a"), calendar(people, "b")],
      DATE_KINDS,
      day("2027-01-01"),
    );
    expect(more).toEqual([]);
    expect(one?.url).toBe("https://www.google.com/search?q=Maria+Edgeworth+novelist");
    expect(one?.tip).toContain("Click to look it up");
    const own = toRead([ownCalendar(people)], [], day("2027-03-14"));
    expect(own[0]).toMatchObject({ url: null, tip: "From your calendars (Settings → Dates)." });
  });

  it("goes on to the next one every half hour", () => {
    const all = toRead(
      [calendar([people[0]!, { ...people[1]!, when: "01-01" }])],
      DATE_KINDS,
      day("2027-01-01"),
    );
    const at = (min: number) => all.indexOf(readingAt(all, 1_798_761_600 + min * 60)!);
    expect([0, 29, 30, 59, 60].map(at)).toEqual([0, 0, 1, 1, 0]);
    expect(readingAt([], 1_798_761_600)).toBeNull();
  });

  it("reads well for everybody in the calendars", () => {
    const from = day("2027-01-01");
    const all = Array.from({ length: 365 }, (_, i) => toRead(CALENDARS, DATE_KINDS, from + i));
    const odd = all
      .flat()
      .map((r) => r.text)
      .filter(
        (t) =>
          !/^While you wait: (the [^,()]+|[^()]+ \([^()]+\)) was born on this day in \d{3,4}\.$/u.test(
            t,
          ) && !/^While you wait: today is [^()]+( \([^()]+\))?\.$/u.test(t),
      );
    expect(odd).toEqual([]);
    expect(all.flat().length).toBeGreaterThan(1200);
  });
});

describe("your own dates", () => {
  const today = day("2026-12-25");

  it("reads a list of dates, with or without a kind", () => {
    const own = parseOwnDates(
      JSON.stringify([
        { name: "Mum's birthday", when: "03-14", kind: "people" },
        { name: "Dentist", about: "check-up", when: "01-12" },
        { name: "Moving day", when: "02-20", kind: "dayOff", search: "moving checklist" },
      ]),
    );
    expect(own.problems).toEqual([]);
    expect(own.calendar).toEqual(
      ownCalendar([
        { name: "Mum's birthday", when: "03-14", kind: "people" },
        { name: "Dentist", about: "check-up", when: "01-12" },
        { name: "Moving day", when: "02-20", kind: "dayOff", search: "moving checklist" },
      ]),
    );
    expect(checkCalendar(own.calendar ?? ownCalendar([]))).toEqual([]);
  });

  it("reads the year someone was born, and says it's their birthday", () => {
    const own = parseOwnDates(
      JSON.stringify([
        { name: "Mum", born: 1958, when: "12-26" },
        { name: "Dad", born: "1957", when: "12-28" },
      ]),
    );
    expect(own.problems).toEqual(['Date 2 ("Dad"): "born" is a year, such as 1958 (ignored)']);
    expect(own.calendar?.dates).toEqual([
      { name: "Mum", born: 1958, when: "12-26" },
      { name: "Dad", when: "12-28" },
    ]);
    const mine = own.calendar ?? ownCalendar([]);
    expect(datesView([mine], [], today).list[0]).toMatchObject({ name: "Mum", about: "born 1958" });
    expect(datesDot([mine], [], today)?.word).toBe("Mum's birthday tomorrow");
  });

  it("has no lane without a file, or with nothing in it that works", () => {
    expect(parseOwnDates(null)).toEqual({ calendar: null, problems: [] });
    expect(parseOwnDates("  \n")).toEqual({ calendar: null, problems: [] });
    expect(parseOwnDates("[]")).toEqual({ calendar: null, problems: [] });
  });

  it("says what's wrong, skipping the dates it can't use", () => {
    const own = parseOwnDates(
      JSON.stringify([
        "Mum's birthday",
        { when: "03-14" },
        { name: "Party" },
        { name: "Party", when: "13-40" },
        { name: "Gig", when: "05-02", kind: "fun", wen: "x" },
        { name: "Trip", when: "07-01", substitute: true },
      ]),
    );
    expect(own.problems).toEqual([
      "Date 1: not a {…} with a name and a when (skipped)",
      'Date 2: it has no "name" (skipped)',
      'Date 3 ("Party"): it has no "when" (skipped)',
      'Date 4 ("Party"): can\'t read "when": "13-40" (skipped)',
      'Date 5 ("Gig"): "wen" isn\'t one of name, about, born, when, kind, search, substitute (ignored)',
      'Date 5 ("Gig"): "kind" is one of dayOff, flag, tradition, people, culture, not "fun" (ignored)',
      'Date 6 ("Trip"): only a "dayOff" can move to a weekday (substitute ignored)',
    ]);
    expect(own.calendar?.dates).toEqual([
      { name: "Gig", when: "05-02" },
      { name: "Trip", when: "07-01" },
    ]);
  });

  it("says when the file isn't a list of dates", () => {
    expect(parseOwnDates("{").problems[0]).toMatch(/^It isn't JSON that can be read: /);
    expect(parseOwnDates('{"name": "x"}').problems).toEqual([
      'It should be a list of dates: [{"name": "…", "when": "MM-DD"}]',
    ]);
  });

  it("starts the file with one date that works", () => {
    expect(parseOwnDates(OWN_DATES_EXAMPLE)).toEqual({
      calendar: ownCalendar([
        { name: "My birthday", about: "an example: change it", when: "06-15", kind: "people" },
      ]),
      problems: [],
    });
  });

  it("shows them whatever kinds are picked, last, and looks them up only when asked", () => {
    const mine = ownCalendar([
      { name: "Dentist", when: "12-28" },
      { name: "Moving day", when: "12-30", kind: "dayOff", search: "moving checklist" },
    ]);
    const v = datesView([SWEDISH, mine], [], today);
    expect([v.noKinds, v.lanes.map((l) => l.label)]).toEqual([false, ["Swedish", "Mine"]]);
    expect(v.list.map((r) => [r.date, r.name, r.aside, r.url, r.tip])).toEqual([
      ["Mon 28 Dec", "Dentist", "Mine · in 3 days", null, "Dentist: Mon 28 Dec, in 3 days · Mine."],
      [
        "Wed 30 Dec",
        "Moving day",
        "Mine · in 5 days",
        "https://www.google.com/search?q=moving+checklist",
        "Moving day: Wed 30 Dec, in 5 days · Mine · day off. Click to look it up on the web.",
      ],
    ]);
    expect(v.list[1]?.dayOff).toBe(true);
    expect(datesDot([mine], [], day("2026-12-27"))?.word).toBe("Dentist tomorrow");
  });

  it("checks that a shipped calendar gives every date a kind", () => {
    expect(checkCalendar(calendar([{ name: "Gig", when: "05-02" }]))).toEqual([
      "test: Gig: has no kind",
    ]);
  });
});
