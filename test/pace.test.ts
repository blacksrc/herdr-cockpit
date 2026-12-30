import { describe, expect, it } from "vitest";
import {
  FIVE_HOURS,
  LimitHistory,
  SEVEN_DAYS,
  averagePace,
  movedInWindow,
  movedLately,
  pointCost,
  speedLimit,
} from "../src/core/pace.ts";

const NOW = 1_795_800_000;

describe("averagePace", () => {
  it("raises the alarm when the average pace runs dry before the reset", () => {
    // 2 hours into the 5-hour window, 60% used: 0.5 %/min, 40% left lasts 80 min, reset is in 3 h.
    const p = averagePace(60, NOW + 3 * 3600, FIVE_HOURS, NOW);
    expect(p?.pctPerMin).toBeCloseTo(0.5);
    expect(p?.dryAt).toBe(NOW + 80 * 60);
    expect(p?.alarm).toBe(true);
  });

  it("stays quiet on pace", () => {
    const p = averagePace(20, NOW + 3 * 3600, FIVE_HOURS, NOW);
    expect(p?.alarm).toBe(false);
  });

  it("works for the 7-day window too", () => {
    // Day 3 of 7, 70% used: runs dry about 1.3 days later, before the reset in 4 days.
    const p = averagePace(70, NOW + 4 * 86_400, SEVEN_DAYS, NOW);
    expect(p?.alarm).toBe(true);
  });

  it("is too early to tell in the first 5% of a window", () => {
    expect(averagePace(10, NOW + FIVE_HOURS - 600, FIVE_HOURS, NOW)).toBeNull();
  });

  it("knows nothing without a reset time or after it", () => {
    expect(averagePace(10, null, FIVE_HOURS, NOW)).toBeNull();
    expect(averagePace(10, NOW - 1, FIVE_HOURS, NOW)).toBeNull();
  });

  it("says the window is spent at 100%", () => {
    expect(averagePace(100, NOW + 3600, FIVE_HOURS, NOW)).toMatchObject({
      dryAt: NOW,
      alarm: true,
    });
  });

  it("never runs dry with nothing used", () => {
    expect(averagePace(0, NOW + 3600, FIVE_HOURS, NOW)).toEqual({
      pctPerMin: 0,
      dryAt: null,
      alarm: false,
    });
  });
});

describe("LimitHistory", () => {
  it("keeps one sample per change, in time order", () => {
    const h = new LimitHistory();
    const R = NOW + 3600;
    h.add({ t: NOW - 600, usedPct: 20, resetsAt: R });
    h.add({ t: NOW - 500, usedPct: 20, resetsAt: R + 30 });
    h.add({ t: NOW - 100, usedPct: 24, resetsAt: R });
    h.add({ t: NOW - 300, usedPct: 22, resetsAt: R });
    expect(h.recent(NOW, 3600).map((s) => s.usedPct)).toEqual([20, 22, 24]);
  });

  it("only returns samples from the latest window", () => {
    const h = new LimitHistory();
    h.add({ t: NOW - 3000, usedPct: 90, resetsAt: NOW - 1000 });
    h.add({ t: NOW - 500, usedPct: 4, resetsAt: NOW + 5 * 3600 });
    expect(h.recent(NOW, 6 * 3600).map((s) => s.usedPct)).toEqual([4]);
  });

  it("only returns samples since the limit last fell", () => {
    const h = new LimitHistory();
    const levels = [70, 80, 14, 15, 17];
    levels.forEach((usedPct, i) => h.add({ t: NOW - 500 + i * 60, usedPct, resetsAt: NOW + 3600 }));
    expect(h.recent(NOW, 3600).map((s) => s.usedPct)).toEqual([14, 15, 17]);
  });

  it("forgets old samples", () => {
    const h = new LimitHistory(3600);
    h.add({ t: NOW - 7200, usedPct: 1, resetsAt: NOW + 3600 });
    h.add({ t: NOW - 60, usedPct: 2, resetsAt: NOW + 3600 });
    h.prune(NOW);
    expect(h.size).toBe(1);
  });
});

describe("movedLately and speedLimit", () => {
  const samples = [
    { t: NOW - 3600, usedPct: 20, resetsAt: NOW + 7200 },
    { t: NOW - 1800, usedPct: 22, resetsAt: NOW + 7200 },
    { t: NOW, usedPct: 25, resetsAt: NOW + 7200 },
  ];

  it("sees how far the limit moved, and the tokens used meanwhile", () => {
    // 3600 s × 100 tokens over 5 points.
    expect(movedLately(samples, (from, to) => (to - from) * 100, 2)).toEqual({
      tokens: 360_000,
      pct: 5,
    });
  });

  it("waits until the percentage has moved enough", () => {
    expect(movedLately(samples.slice(0, 2), () => 1000, 3)).toBeNull();
    expect(movedLately([], () => 1, 1)).toBeNull();
  });

  it("spreads what's left over the time until the reset", () => {
    // 75 points left × 72k tokens over 120 minutes = 45k tokens/min.
    expect(speedLimit(72_000, 25, NOW + 7200, NOW)).toBe(45_000);
    expect(speedLimit(null, 25, NOW + 7200, NOW)).toBeNull();
    expect(speedLimit(72_000, 25, NOW - 1, NOW)).toBeNull();
    expect(speedLimit(72_000, 120, NOW + 60, NOW)).toBe(0);
  });
});

const tokens = (from: number, to: number) => (to - from) * 50;

describe("movedInWindow", () => {
  // The window opened 2 hours ago and resets in 3.
  const resetsAt = NOW + 3 * 3600;
  const opened = NOW - 2 * 3600;

  it("counts every token since the window opened", () => {
    // 7200 s × 50 tokens.
    expect(movedInWindow(40, resetsAt, FIVE_HOURS, opened - 60, tokens, NOW)).toEqual({
      tokens: 360_000,
      pct: 40,
    });
  });

  it("waits until the transcripts reach back to the window's start", () => {
    expect(movedInWindow(40, resetsAt, FIVE_HOURS, opened + 60, tokens, NOW)).toBeNull();
    expect(movedInWindow(40, resetsAt, FIVE_HOURS, null, tokens, NOW)).toBeNull();
  });

  it("needs a known reset", () => {
    expect(movedInWindow(40, null, FIVE_HOURS, opened, tokens, NOW)).toBeNull();
  });
});

describe("pointCost", () => {
  const USUAL = 50_000;

  it("isn't thrown by a new window's first points", () => {
    // Two points in two minutes, most of it for tokens counted before the
    // window opened: by themselves they'd make a point 60 times too cheap.
    const first = { tokens: 1600, pct: 2 };
    const cost = pointCost(first, first, USUAL);
    expect(cost).toBeGreaterThan(USUAL * 0.75);
    expect(cost).toBeLessThan(USUAL);
  });

  it("stands on its own from 20 points on", () => {
    expect(pointCost(null, { tokens: 750_000, pct: 25 }, USUAL)).toBe(30_000);
    expect(pointCost({ tokens: 800_000, pct: 20 }, { tokens: 2_000_000, pct: 80 }, USUAL)).toBe(
      40_000,
    );
  });

  it("leans on the whole window while the last hour has few points", () => {
    // 5 of 20 points at 10k, and 15 at the window's 30k.
    expect(pointCost({ tokens: 50_000, pct: 5 }, { tokens: 900_000, pct: 30 }, null)).toBe(25_000);
  });

  it("goes by what a point usually costs when the window says nothing yet", () => {
    expect(pointCost(null, null, USUAL)).toBe(USUAL);
    expect(pointCost(null, { tokens: 0, pct: 0 }, USUAL)).toBe(USUAL);
    // The limit moved without tokens here: that was another computer.
    expect(pointCost(null, { tokens: 0, pct: 12 }, USUAL)).toBe(USUAL);
  });

  it("waits for a few points when there's nothing to lean on", () => {
    expect(pointCost(null, null, null)).toBeNull();
    expect(pointCost({ tokens: 1600, pct: 2 }, { tokens: 1600, pct: 2 }, null)).toBeNull();
    expect(pointCost(null, { tokens: 200_000, pct: 5 }, null)).toBe(40_000);
  });

  it("stays near the usual cost when most of the limit goes elsewhere", () => {
    expect(pointCost(null, { tokens: 3000, pct: 60 }, USUAL)).toBe(USUAL / 4);
    expect(pointCost(null, { tokens: 60_000_000, pct: 60 }, USUAL)).toBe(USUAL * 4);
  });
});
