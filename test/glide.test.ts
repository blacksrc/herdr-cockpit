import { describe, expect, it } from "vitest";
import { glideCurve, glideLabel, glideSlope, projection, rangeSec } from "../src/core/glide.ts";

const FIVE = 5 * 3600;
const NOW = 1_795_800_000;

describe("glideSlope", () => {
  // Two hours into a five-hour window: the glide path is at 40%.
  const reset = NOW + 3 * 3600;

  it("finds where the path is and how far above or below you are", () => {
    const g = glideSlope(48, reset, FIVE, NOW, 5);
    expect(g?.idealPct).toBeCloseTo(40, 6);
    expect(g?.deviation).toBeCloseTo(8, 6);
    expect(g?.mark).toBe("above");
  });

  it("counts a few points either side as on the path", () => {
    expect(glideSlope(44, reset, FIVE, NOW, 5)?.mark).toBe("on");
    expect(glideSlope(36, reset, FIVE, NOW, 5)?.mark).toBe("on");
    expect(glideSlope(30, reset, FIVE, NOW, 5)?.mark).toBe("below");
  });

  it("has nothing to say before a reset is known, or after it", () => {
    expect(glideSlope(10, null, FIVE, NOW, 5)).toBeNull();
    expect(glideSlope(10, NOW - 1, FIVE, NOW, 5)).toBeNull();
  });

  it("labels the mark for people", () => {
    expect(glideLabel({ idealPct: 40, deviation: 8.4, mark: "above" })).toBe("▲ 8 pts above");
    expect(glideLabel({ idealPct: 40, deviation: -1, mark: "below" })).toBe("▼ 1 pt below");
    expect(glideLabel({ idealPct: 40, deviation: 2, mark: "on" })).toBe("◆ on the glide path");
  });
});

describe("rangeSec", () => {
  it("spreads what's left over the current speed", () => {
    // 60 points left at 1000 tokens a point is 60k tokens: 20 minutes at 3k a minute.
    expect(rangeSec(40, 1000, 3000)).toBe(20 * 60);
  });

  it("is unknown without a speed or the cost of a point", () => {
    expect(rangeSec(40, null, 3000)).toBeNull();
    expect(rangeSec(40, 1000, 0)).toBeNull();
    expect(rangeSec(40, 1000, null)).toBeNull();
  });

  it("is nothing once the limit is used up", () => {
    expect(rangeSec(100, 1000, 3000)).toBe(0);
  });
});

describe("glideCurve", () => {
  const cum = [
    { t: NOW - 3600, tokens: 0 },
    { t: NOW - 1800, tokens: 10_000 },
    { t: NOW, tokens: 30_000 },
  ];

  it("walks back from the current level by what each point costs", () => {
    // 30k tokens at 1000 a point is 30 points: 50% now, 20% an hour ago.
    expect(glideCurve(cum, 50, 1000, false).map((p) => p.pct)).toEqual([20, 30, 50]);
  });

  it("never draws below empty", () => {
    expect(glideCurve(cum, 10, 1000, false).map((p) => p.pct)).toEqual([0, 0, 10]);
  });

  it("starts from nothing at the opening when the counts reach back to it", () => {
    expect(glideCurve(cum, 60, null, true).map((p) => p.pct)).toEqual([0, 20, 60]);
    expect(glideCurve(cum, 60, 1000, true).map((p) => p.pct)).toEqual([0, 20, 60]);
    // Without them it takes the cost of a point.
    expect(glideCurve(cum, 60, null, false)).toEqual([]);
  });
});

describe("projection", () => {
  const reset = NOW + 3 * 3600;

  it("hits empty before the reset when the range is shorter", () => {
    expect(projection(40, NOW, reset, 3600)).toEqual({ t: NOW + 3600, pct: 100 });
  });

  it("stops at the reset, partway up, when the range is longer", () => {
    const p = projection(40, NOW, reset, 6 * 3600);
    expect(p?.t).toBe(reset);
    expect(p?.pct).toBeCloseTo(70, 6);
  });

  it("has nothing to project without a range or a reset", () => {
    expect(projection(40, NOW, reset, null)).toBeNull();
    expect(projection(40, NOW, null, 3600)).toBeNull();
    expect(projection(100, NOW, reset, 3600)).toBeNull();
  });
});
