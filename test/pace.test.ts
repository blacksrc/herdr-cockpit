import { describe, expect, it } from "vitest";
import {
  FIVE_HOURS,
  LimitHistory,
  SEVEN_DAYS,
  averagePace,
  calibrate,
  speedLimit,
  windowCalibration,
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

  it("forgets old samples", () => {
    const h = new LimitHistory(3600);
    h.add({ t: NOW - 7200, usedPct: 1, resetsAt: NOW + 3600 });
    h.add({ t: NOW - 60, usedPct: 2, resetsAt: NOW + 3600 });
    h.prune(NOW);
    expect(h.size).toBe(1);
  });
});

describe("calibrate and speedLimit", () => {
  const samples = [
    { t: NOW - 3600, usedPct: 20, resetsAt: NOW + 7200 },
    { t: NOW - 1800, usedPct: 22, resetsAt: NOW + 7200 },
    { t: NOW, usedPct: 25, resetsAt: NOW + 7200 },
  ];

  it("learns tokens per percentage point", () => {
    const perPct = calibrate(samples, (from, to) => (to - from) * 100, 2);
    // 3600 s × 100 tokens over 5 points.
    expect(perPct).toBe(72_000);
  });

  it("waits until the percentage has moved enough", () => {
    expect(calibrate(samples.slice(0, 2), () => 1000, 3)).toBeNull();
    expect(calibrate(samples, () => 0, 2)).toBeNull();
    expect(calibrate([], () => 1, 1)).toBeNull();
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

describe("windowCalibration", () => {
  // The window opened 2 hours ago and resets in 3.
  const resetsAt = NOW + 3 * 3600;
  const opened = NOW - 2 * 3600;

  it("spreads every token since the window opened over what's used", () => {
    // 7200 s × 50 tokens over 40 points.
    expect(windowCalibration(40, resetsAt, FIVE_HOURS, opened - 60, tokens, NOW)).toBe(9000);
  });

  it("waits until the transcripts reach back to the window's start", () => {
    expect(windowCalibration(40, resetsAt, FIVE_HOURS, opened + 60, tokens, NOW)).toBeNull();
    expect(windowCalibration(40, resetsAt, FIVE_HOURS, null, tokens, NOW)).toBeNull();
  });

  it("needs a few points used and a known reset", () => {
    expect(windowCalibration(2, resetsAt, FIVE_HOURS, opened, tokens, NOW)).toBeNull();
    expect(windowCalibration(40, null, FIVE_HOURS, opened, tokens, NOW)).toBeNull();
    expect(windowCalibration(40, resetsAt, FIVE_HOURS, opened, () => 0, NOW)).toBeNull();
  });
});
