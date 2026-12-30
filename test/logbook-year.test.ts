import { describe, expect, it } from "vitest";
import { demoLogbook } from "../src/core/demo-logbook.ts";
import { formatDate } from "../src/core/format.ts";
import { dayKey, dayStart } from "../src/core/history.ts";
import { FIRST_ASK, logbookModel, type Ask } from "../src/core/logbook-view.ts";
import { levelOf, type YearDay, type YearView } from "../src/core/logbook-year.ts";
import { emptyLogbook, type Logbook } from "../src/core/logbook.ts";

// Friday 27 November 2026, 12:00 UTC (the tests run in UTC).
const NOW = Date.UTC(2026, 10, 27, 12) / 1000;
const TODAY = "2026-11-27";

const BOOK: Logbook = {
  ...emptyLogbook(),
  scanned: true,
  projects: {
    a: { id: "1", dir: "/home/me/shop" },
    b: { id: "2", dir: "/home/me/shop/.claude/worktrees/fix" },
    c: { id: "3", dir: "/home/me/site" },
    d: { id: "4", dir: "/home/me/infra" },
    e: { id: "5", dir: "/home/me/notes" },
  },
  days: {
    "2025-11-30": { "1": [900, 9e6] },
    "2026-02-03": { "1": [400, 4e6] },
    "2026-11-02": { "1": [60, 600_000], "2": [40, 400_000] },
    "2026-11-26": { "1": [25, 1000], "3": [40, 1000], "4": [30, 1000], "5": [5, 1000] },
    [TODAY]: { "1": [1, 2000], "3": [3, 6000] },
  },
};

function year(ask: Partial<Ask> = {}, book = BOOK, now = NOW, privacy = false): YearView {
  const around = { now, home: "/home/me", privacy, open: new Map<string, string>() };
  const m = logbookModel(book, { ...FIRST_ASK, ...ask }, around);
  if (m.view === null) throw new Error(`nothing to show: ${m.state}`);
  return m.view.year;
}

const daysOf = (v: YearView): YearDay[] => v.months.flatMap((m) => m.days);

function dayOf(v: YearView, key: string): YearDay {
  const found = daysOf(v).find((d) => d.key === key);
  if (!found) throw new Error(`no ${key}`);
  return found;
}

describe("levelOf", () => {
  it("steps by the square root, so one huge day leaves the others their color", () => {
    expect([0, 1, 60, 64, 250, 260, 550, 570, 1000].map((w) => levelOf(w, 1000))).toEqual([
      0, 1, 1, 2, 2, 3, 3, 4, 4,
    ]);
    expect(levelOf(5, 0)).toBe(0);
  });
});

describe("the Logbook's year", () => {
  it("shows the last four months, or all twelve", () => {
    const some = year();
    expect(some.title).toBe("The last 4 months");
    expect(some.months.map((m) => m.name)).toEqual(["Aug", "Sep", "Oct", "Nov"]);
    const whole = year({ whole: true });
    expect(whole.title).toBe("The last 12 months");
    expect([whole.months.length, whole.months[0]?.key]).toEqual([12, "2025-12"]);
  });

  it("stays with four months in a window too low for more", () => {
    const around = { now: NOW, home: "/home/me", privacy: false, open: new Map(), tall: false };
    const { view } = logbookModel(BOOK, { ...FIRST_ASK, whole: true }, around);
    expect([view?.wider, view?.year.months.length]).toEqual([false, 4]);
  });

  it("lays a month out in weeks from Monday, up to today", () => {
    // 1 August 2026 is a Saturday, 1 September a Tuesday, 1 October a Thursday and 1 November a Sunday.
    expect(year().months.map((m) => [m.key, m.lead, m.days.length])).toEqual([
      ["2026-08", 5, 31],
      ["2026-09", 1, 30],
      ["2026-10", 3, 31],
      ["2026-11", 6, 27],
    ]);
    expect(daysOf(year()).filter((d) => d.today)).toHaveLength(1);
    expect(dayOf(year(), TODAY).today).toBe(true);
  });

  it("has every day once, whatever the month it is", () => {
    for (let month = 0; month < 12; month++) {
      const now = Date.UTC(2028, month, 29, 12) / 1000;
      const keys = daysOf(year({ whole: true }, BOOK, now)).map((d) => d.key);
      const from = dayStart(keys[0] ?? "");
      expect(keys).toEqual(keys.map((_, i) => dayKey(from + i * 86_400)));
      expect(keys.at(-1)).toBe(dayKey(now));
      expect(year({ whole: true }, BOOK, now).months).toHaveLength(12);
    }
  });

  it("names each day's weekday", () => {
    const days = daysOf(year({ whole: true }, BOOK, Date.UTC(2028, 1, 29, 12) / 1000));
    for (const d of days) expect(d.tip.split(/:|,/)[0]).toBe(formatDate(dayStart(d.key)));
    expect(days).toHaveLength(366);
  });

  it("judges a day by the biggest of the twelve months, shown or not", () => {
    // 900 on 30 November 2025 is over a year ago; the biggest is February's 400.
    const v = year();
    expect(dayOf(v, "2026-11-02").level).toBe(levelOf(100, 400));
    expect(dayOf(v, TODAY).level).toBe(1);
    expect(dayOf(v, "2026-11-03").level).toBe(0);
    expect(dayOf(year({ whole: true }), "2026-02-03").level).toBe(4);
  });

  it("says what a day used, by project, a worktree with what it was made from", () => {
    const v = year();
    expect(dayOf(v, "2026-11-02").tip).toBe("Mon 2 Nov: 1M new tokens, all in shop.");
    expect(dayOf(v, "2026-11-26").tip).toBe(
      "Thu 26 Nov: 4k new tokens. site 40%, infra 30%, shop 25% and 1 more.",
    );
    expect(dayOf(v, TODAY).tip).toBe("Fri 27 Nov, today: 8k new tokens. site 75%, shop 25%.");
    expect(dayOf(v, "2026-11-03").tip).toBe("Tue 3 Nov: nothing used.");
  });

  it("tells a day without use from one before the logbook began", () => {
    const book = { ...BOOK, days: { "2026-11-02": { "1": [1, 1] as [number, number] } } };
    const v = year({}, book);
    expect(dayOf(v, "2026-11-01")).toMatchObject({
      known: false,
      level: 0,
      tip: "Sun 1 Nov: before the logbook began.",
    });
    expect(dayOf(v, "2026-11-03").known).toBe(true);
  });

  it("shows one project's days alone", () => {
    const v = year({ project: "/home/me/site", whole: true });
    expect(v.title).toBe("site, the last 12 months");
    expect(dayOf(v, "2026-11-26")).toMatchObject({
      level: 4,
      tip: "Thu 26 Nov: 1k new tokens in site.",
    });
    expect(dayOf(v, "2026-11-02")).toMatchObject({
      level: 0,
      tip: "Mon 2 Nov: nothing used in site.",
    });
  });

  it("marks the day that was picked", () => {
    const picked = daysOf(year({ day: "2026-11-26" })).filter((d) => d.picked);
    expect(picked.map((d) => d.key)).toEqual(["2026-11-26"]);
  });

  it("names no project when names are hidden", () => {
    const tips = daysOf(year({ whole: true }, BOOK, NOW, true)).map((d) => d.tip);
    expect(tips.join("\n")).not.toMatch(/shop|site|infra|notes/);
    expect(tips.join("\n")).toContain("Project 1");
  });

  it("has a sample that fills the year", () => {
    const days = daysOf(year({ whole: true }, demoLogbook(NOW)));
    expect(days.every((d) => d.known)).toBe(true);
    expect(new Set(days.map((d) => d.level))).toEqual(new Set([0, 1, 2, 3, 4]));
  });
});
