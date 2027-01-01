import { describe, expect, it } from "vitest";
import { BoundedSet, scaleTicks, SpeedMeter, tapeScale } from "../src/core/speed.ts";

const T0 = 1_795_800_000_000;
const ev = (t: number, output: number, cacheRead = 0) => ({
  t,
  input: 0,
  cacheCreate: 0,
  cacheRead,
  output,
  price: 0,
});

describe("BoundedSet", () => {
  it("adds once and forgets the oldest past its size", () => {
    const s = new BoundedSet<string>(2);
    expect(s.add("a")).toBe(true);
    expect(s.add("a")).toBe(false);
    s.add("b");
    s.add("c");
    expect(s.has("a")).toBe(false);
    expect(s.has("b")).toBe(true);
    expect(s.has("c")).toBe(true);
    expect(s.size).toBe(2);
  });

  it("stays correct after many evictions", () => {
    const s = new BoundedSet<number>(10);
    for (let i = 0; i < 10_000; i++) s.add(i);
    expect(s.size).toBe(10);
    expect(s.has(9_999)).toBe(true);
    expect(s.has(9_989)).toBe(false);
  });
});

describe("SpeedMeter", () => {
  it("averages tokens per minute over the window", () => {
    const m = new SpeedMeter(3_600_000);
    m.add(ev(T0 - 30_000, 1000));
    m.add(ev(T0 - 90_000, 3000));
    m.add(ev(T0 - 200_000, 50_000)); // outside a 2-minute window
    expect(m.perMinute(T0, 120_000, "output")).toBe(2000);
  });

  it("keeps events in time order when they arrive out of order", () => {
    const m = new SpeedMeter(3_600_000);
    m.add(ev(T0, 1));
    m.add(ev(T0 - 10_000, 2));
    m.add(ev(T0 - 5_000, 4));
    expect(m.sum(T0 - 7_000, T0, "output")).toBe(5);
    expect(m.sum(T0 - 20_000, T0 - 7_000, "output")).toBe(2);
  });

  it("adds up each kind of token between two moments", () => {
    const m = new SpeedMeter(3_600_000);
    m.add({ t: T0, input: 1, cacheCreate: 20, cacheRead: 300, output: 4000, price: 5 });
    m.add({ t: T0 - 5000, input: 1, cacheCreate: 20, cacheRead: 300, output: 4000, price: 2 });
    m.add({ t: T0 - 60_000, input: 9, cacheCreate: 9, cacheRead: 9, output: 9, price: 9 });
    expect(m.counts(T0 - 60_000, T0)).toEqual({
      input: 2,
      cacheCreate: 40,
      cacheRead: 600,
      output: 8000,
    });
    expect(m.price(T0 - 60_000, T0)).toBe(7);
  });

  it("lists the requests of the last minute, oldest first, without those that count for nothing", () => {
    const m = new SpeedMeter(3_600_000);
    m.add(ev(T0 - 5000, 200));
    m.add(ev(T0 - 61_000, 9000));
    m.add(ev(T0 - 40_000, 300));
    m.add(ev(T0 - 20_000, 0, 50_000));
    m.add(ev(T0 + 3000, 700)); // a clock that's ahead
    expect(m.recent(T0, 60_000, "new")).toEqual([
      { t: T0 - 40_000, tokens: 300 },
      { t: T0 - 5000, tokens: 200 },
    ]);
    expect(m.recent(T0, 60_000, "all")).toHaveLength(3);
  });

  it("counts by the chosen mode", () => {
    const m = new SpeedMeter(3_600_000);
    m.add(ev(T0 - 1000, 100, 100_000));
    expect(m.sum(T0 - 60_000, T0, "new")).toBe(100);
    expect(m.sum(T0 - 60_000, T0, "all")).toBe(100_100);
  });

  it("drops what's older than it keeps", () => {
    const m = new SpeedMeter(60_000);
    m.add(ev(T0 - 120_000, 1));
    m.add(ev(T0 - 30_000, 1));
    m.prune(T0);
    expect(m.size).toBe(1);
  });

  it("finds the peak speed of the last hour", () => {
    const m = new SpeedMeter(3_600_000);
    m.add(ev(T0 - 40 * 60_000, 30_000));
    m.add(ev(T0 - 30_000, 4_000));
    expect(m.peak(T0, 120_000, 3_600_000, "output")).toBe(15_000);
  });

  it("gives the same peak as checking the window ending at every event, in one pass", () => {
    const m = new SpeedMeter(6 * 3_600_000);
    const times: number[] = [];
    // A busy afternoon: bursts, pauses and messages landing on the same millisecond.
    let seed = 7;
    const rand = () => (seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647;
    for (let i = 0; i < 1500; i++) {
      const t = T0 - Math.floor(rand() * 2 * 3_600_000);
      m.add(ev(t, Math.floor(rand() * 9000)));
      times.push(t);
      if (i % 50 === 0) {
        m.add(ev(t, 2500));
        times.push(t);
      }
    }
    m.add(ev(T0 + 60_000, 50_000)); // after "now": not counted
    for (const [windowMs, spanMs] of [
      [120_000, 3_600_000],
      [60_000, 1_800_000],
      [300_000, 3_600_000],
    ] as const) {
      // The old way: every event in the span, with the whole window summed again.
      const expected = Math.max(
        0,
        ...times
          .filter((t) => t > T0 - spanMs && t <= T0)
          .map((t) => m.perMinute(t, windowMs, "output")),
      );
      expect(m.peak(T0, windowMs, spanMs, "output")).toBeCloseTo(expected, 6);
    }
  });

  it("ignores events after now and outside the span", () => {
    const m = new SpeedMeter(6 * 3_600_000);
    m.add(ev(T0 - 2 * 3_600_000, 90_000)); // before the span
    m.add(ev(T0 - 10 * 60_000, 2_000));
    m.add(ev(T0 + 1, 90_000)); // after now
    expect(m.peak(T0, 60_000, 3_600_000, "output")).toBe(2_000);
  });
});

describe("tapeScale", () => {
  it("rounds up with headroom over the speed and the limit", () => {
    expect(tapeScale(18_400, 22_000, null)).toBe(50_000);
    expect(tapeScale(18_400, null, null)).toBe(25_000);
    expect(tapeScale(0, null, null)).toBe(1000);
  });

  it("uses a fixed scale when one is set", () => {
    expect(tapeScale(1_000_000, 22_000, 40_000)).toBe(40_000);
  });
});

describe("scaleTicks", () => {
  it.each([
    [25_000, [0, 5000, 10_000, 15_000, 20_000, 25_000]],
    [50_000, [0, 10_000, 20_000, 30_000, 40_000, 50_000]],
    [20_000, [0, 5000, 10_000, 15_000, 20_000]],
    [40_000, [0, 10_000, 20_000, 30_000, 40_000]],
    [10_000, [0, 2000, 4000, 6000, 8000, 10_000]],
    [1000, [0, 200, 400, 600, 800, 1000]],
  ])("labels a %d scale with round numbers", (max, ticks) => {
    expect(scaleTicks(max)).toEqual(ticks);
  });
});

describe("cumulative", () => {
  it("adds tokens up at evenly spaced moments", () => {
    const m = new SpeedMeter(6 * 3_600_000);
    const T = 1_795_800_000_000;
    m.add(ev(T - 3_600_000, 99)); // before the stretch: not counted
    m.add(ev(T + 10 * 60_000, 100));
    m.add(ev(T + 40 * 60_000, 200));
    m.add(ev(T + 60 * 60_000, 300));
    expect(m.cumulative(T, T + 60 * 60_000, 2, "output")).toEqual([
      { t: T / 1000, tokens: 0 },
      { t: T / 1000 + 1800, tokens: 100 },
      { t: T / 1000 + 3600, tokens: 600 },
    ]);
    expect(m.cumulative(T, T, 2, "output")).toEqual([]);
  });
});
