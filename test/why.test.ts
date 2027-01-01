import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/core/config.ts";
import { FIVE_HOURS, SEVEN_DAYS } from "../src/core/pace.ts";
import { limitWhy, speedWhy } from "../src/core/why.ts";

// Friday 27 November 2026, 12:00 UTC (the tests run in UTC).
const NOW = Date.UTC(2026, 10, 27, 12) / 1000;
const { speed } = DEFAULT_CONFIG;

describe("what the speed means", () => {
  it("says what counts, and over what time", () => {
    expect(speedWhy(speed, false)).toBe(
      "How many tokens a minute you use. All your Claude Code sessions together, over the last 2 minutes. New tokens leave out those read again from the cache.",
    );
    expect(speedWhy({ ...speed, count: "output", windowSec: 90 }, true)).toBe(
      "How much of your 5-hour limit goes in an hour at this speed. All your Claude Code sessions together, over the last 90 seconds. Only the tokens Claude writes count.",
    );
    expect(speedWhy({ ...speed, windowSec: 60 }, false)).toContain("over the last minute.");
  });

  it("says why a share doesn't show yet", () => {
    expect(speedWhy(speed, "later")).toMatch(
      /^How many tokens a minute .* once the speed limit is learned \(Settings → Speed\)\.$/,
    );
  });
});

describe("what a limit means", () => {
  it("says how much is used, next to an even pace, and when it resets", () => {
    expect(limitWhy(35.4, NOW + 3 * 3600, FIVE_HOURS, NOW, "24h")).toBe(
      "35% used, 65% left. At an even pace it would be 40% used by now. It resets at 15:00, in 3h.",
    );
    expect(limitWhy(41, NOW + 4 * 86_400 + 3600, SEVEN_DAYS, NOW, "24h")).toBe(
      "41% used, 59% left. At an even pace it would be 42% used by now. It resets on Tue at 13:00, in 4 days.",
    );
  });

  it("has no pace for one that's used up, or hasn't begun", () => {
    expect(limitWhy(100, NOW + 2400, FIVE_HOURS, NOW, "12h")).toBe(
      "Used up. It resets at 12:40 PM, in 40m.",
    );
    expect(limitWhy(0, null, FIVE_HOURS, NOW, "24h")).toBe(
      "Full again. Your next message opens a new window.",
    );
  });
});
