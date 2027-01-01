import { describe, expect, it } from "vitest";
import {
  aboutUsd,
  clamp,
  formatAgo,
  formatClock,
  formatDuration,
  formatMoment,
  formatPercent,
  formatReset,
  formatSpan,
  formatTokens,
  formatUntil,
  formatUsd,
  formatWeekday,
  formatWhen,
  hoverText,
  niceCeil,
} from "../src/core/format.ts";

// 2026-11-27 (a Friday) 12:00:00 UTC; the tests run with TZ=UTC.
const NOON = Date.UTC(2026, 10, 27, 12, 0, 0) / 1000;

describe("formatTokens", () => {
  it.each([
    [0, "0"],
    [999, "999"],
    [999.6, "1k"],
    [1000, "1k"],
    [9_540, "9.5k"],
    [18_400, "18.4k"],
    [99_949, "99.9k"],
    [99_950, "100k"],
    [412_300, "412k"],
    [999_499, "999k"],
    [999_500, "1M"],
    [1_234_567, "1.2M"],
    [120_000_000, "120M"],
  ])("%d → %s", (n, text) => {
    expect(formatTokens(n)).toBe(text);
  });

  it("marks values it can't show", () => {
    expect(formatTokens(Number.NaN)).toBe("–");
    expect(formatTokens(-5)).toBe("–");
  });
});

describe("dollars", () => {
  it.each([
    [0, "$0.00", "$0.00"],
    [0.004, "<$0.01", "<$0.01"],
    [0.451, "$0.45", "$0.45"],
    [4.234, "$4.23", "$4.20"],
    [9.96, "$9.96", "$10"],
    [12.4, "$12.40", "$12"],
    [99.996, "$100", "$100"],
    [1240.5, "$1241", "$1241"],
  ])("%d → %s, or about %s", (usd, exact, about) => {
    expect(formatUsd(usd)).toBe(exact);
    expect(aboutUsd(usd)).toBe(about);
  });

  it("marks values it can't show", () => {
    expect(formatUsd(Number.NaN)).toBe("–");
  });
});

describe("formatPercent", () => {
  it("rounds to whole percents", () => {
    expect(formatPercent(57.6)).toBe("58%");
    expect(formatPercent(Number.POSITIVE_INFINITY)).toBe("–");
  });
});

describe("formatDuration", () => {
  it.each([
    [0, "0m"],
    [30, "<1m"],
    [42 * 60, "42m"],
    [59 * 60 + 40, "1h"],
    [2 * 3600 + 12 * 60, "2h12m"],
    [5 * 3600, "5h"],
    [3 * 86_400 + 4 * 3600, "3d4h"],
    [2 * 86_400, "2d"],
  ])("%d s → %s", (sec, text) => {
    expect(formatDuration(sec)).toBe(text);
  });

  it("can space the parts", () => {
    expect(formatDuration(2 * 3600 + 12 * 60, true)).toBe("2h 12m");
  });
});

describe("clock and weekday", () => {
  it("formats local time", () => {
    expect(formatClock(NOON + 4 * 3600 + 40 * 60)).toBe("16:40");
    expect(formatClock(NOON - 12 * 3600 + 5 * 60)).toBe("00:05");
    expect(formatWeekday(NOON)).toBe("Fri");
    expect(formatWeekday(NOON + 2 * 86_400)).toBe("Sun");
  });
});

describe("formatUntil", () => {
  it("counts down within a day and names the day after that", () => {
    expect(formatUntil(NOON + 42 * 60, NOON)).toBe("42m");
    expect(formatUntil(NOON + 2 * 3600 + 12 * 60, NOON, true)).toBe("2h 12m");
    expect(formatUntil(NOON + 2 * 86_400, NOON)).toBe("Sun");
    expect(formatUntil(NOON - 1, NOON)).toBe("now");
  });

  it("says 7d rather than today's weekday a week ahead", () => {
    expect(formatUntil(NOON + 7 * 86_400, NOON)).toBe("7d");
  });
});

describe("formatMoment", () => {
  it("uses the clock today and the weekday later in the week", () => {
    expect(formatMoment(NOON + 3600, NOON)).toBe("13:00");
    // Past midnight, a few hours away: the time says more than the day.
    expect(formatMoment(NOON + 13 * 3600, NOON + 10 * 3600)).toBe("01:00");
    expect(formatMoment(NOON + 3 * 86_400, NOON)).toBe("Mon");
    expect(formatMoment(NOON + 20 * 86_400, NOON)).toBe("20d");
  });
});

describe("formatWhen", () => {
  it.each([
    [3600, "at 13:00", "around 13:00"],
    // After midnight, but still tonight.
    [11.5 * 3600, "at 23:30", "around 23:30"],
    [13 * 3600, "tomorrow at 01:00", "tomorrow around 01:00"],
    [35 * 3600, "tomorrow at 23:00", "tomorrow around 23:00"],
    [3 * 86_400 + 1800, "on Mon at 12:30", "on Mon"],
    [7 * 86_400, "in 7 days", "in 7 days"],
  ])("%d s ahead → %s", (sec, exact, about) => {
    expect(formatWhen(NOON + sec, NOON)).toBe(exact);
    expect(formatWhen(NOON + sec, NOON, "24h", true)).toBe(about);
  });

  it("names no day for a time a few hours after midnight", () => {
    const late = NOON + 10 * 3600;
    expect(formatWhen(late + 4 * 3600, late)).toBe("at 02:00");
    expect(formatWhen(late + 4 * 3600, late, "12h")).toBe("at 2:00 AM");
  });
});

describe("formatSpan", () => {
  it.each([
    [47 * 60, "47m"],
    [5 * 3600 + 1200, "5h 20m"],
    [25 * 3600, "1 day"],
    [62 * 3600, "3 days"],
  ])("%d s → %s", (sec, text) => {
    expect(formatSpan(sec)).toBe(text);
  });
});

describe("formatAgo", () => {
  it.each([
    [2, "just now"],
    [12, "12s ago"],
    [180, "3m ago"],
    [7200, "2h ago"],
    [3 * 86_400, "3d ago"],
  ])("%d s → %s", (sec, text) => {
    expect(formatAgo(sec)).toBe(text);
  });
});

describe("niceCeil and clamp", () => {
  it.each([
    [0, 1],
    [1, 1],
    [1.2, 2],
    [2, 2],
    [2.1, 2.5],
    [3, 5],
    [7, 10],
    [18_400, 20_000],
    [22_000, 25_000],
    [41_000, 50_000],
  ])("niceCeil(%d) = %d", (x, y) => {
    expect(niceCeil(x)).toBe(y);
  });

  it("clamps", () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(0.5, 0, 1)).toBe(0.5);
  });
});

// Friday 2026-11-27, in UTC (the tests run with TZ=UTC).
const at = (h: number, m: number, day = 27) => Date.UTC(2026, 10, day, h, m) / 1000;

describe("clock and reset styles", () => {
  it("shows a 12-hour clock when asked", () => {
    expect(formatClock(at(16, 40))).toBe("16:40");
    expect(formatClock(at(16, 40), "12h")).toBe("4:40 PM");
    expect(formatClock(at(0, 5), "12h")).toBe("12:05 AM");
    expect(formatClock(at(12, 0), "12h")).toBe("12:00 PM");
  });

  it("shows a reset as time left by default", () => {
    expect(formatReset(at(14, 12), at(12, 0))).toEqual({
      long: "resets in 2h 12m",
      short: "2h12m",
    });
    expect(formatReset(at(9, 0, 30), at(12, 0))).toEqual({ long: "resets Mon", short: "Mon" });
  });

  it("or as the time of day it happens", () => {
    const clock = { clock: "24h", resets: "clock" } as const;
    expect(formatReset(at(14, 12), at(12, 0), clock)).toEqual({
      long: "resets at 14:12",
      short: "14:12",
    });
    expect(formatReset(at(9, 0, 30), at(12, 0), clock)).toEqual({
      long: "resets Mon 09:00",
      short: "Mon",
    });
    expect(formatReset(at(14, 12), at(12, 0), { clock: "12h", resets: "clock" }).short).toBe(
      "2:12 PM",
    );
  });
});

describe("hoverText", () => {
  it("leaves a short one as it is", () => {
    expect(hoverText("")).toBe("");
    expect(hoverText("Click to copy")).toBe("Click to copy");
    const line = "x".repeat(35) + " " + "y".repeat(36);
    expect(hoverText(line)).toBe(line);
  });

  it("puts a long one in lines that aren't too long, and loses nothing", () => {
    const help =
      "Shortly before a limit runs out, Cockpit types a message into each agent at work: finish the step you're on, leave the files working, and stop with a note on what comes next.";
    const lines = hoverText(help).split("\n");
    expect(lines).toEqual([
      "Shortly before a limit runs out, Cockpit types a message into each agent",
      "at work: finish the step you're on, leave the files working, and stop",
      "with a note on what comes next.",
    ]);
    expect(lines.join(" ")).toBe(help);
  });

  it("keeps a path whole, however long", () => {
    const path = `/home/alex/${"projects/".repeat(9)}dates.json`;
    expect(hoverText(path)).toBe(path);
    expect(hoverText(`${path} has a date it can't read`)).toBe(`${path}\nhas a date it can't read`);
    expect(hoverText(`Look in ${path}`)).toBe(`Look in\n${path}`);
  });
});
