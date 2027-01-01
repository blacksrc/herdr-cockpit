import { describe, expect, it } from "vitest";
import { forecast, steady, type ForecastInput, type LimitId } from "../src/core/forecast.ts";
import { NO_LIMITS } from "../src/core/limits.ts";

/** Fri 2026-11-27, 12:00 UTC. */
const NOW = Date.UTC(2026, 10, 27, 12) / 1000;
const MIN = 60;
const HOUR = 3600;
const DAY = 86_400;

/** A limit `into` seconds after its window opened; its level was reached `ago` seconds ago. */
function look(
  id: LimitId,
  usedPct: number,
  into: number,
  over: Partial<ForecastInput> & { ago?: number } = {},
) {
  const { ago = 0, ...rest } = over;
  const resetsAt = NOW - into + (id === "fiveHour" ? 5 * HOUR : 7 * DAY);
  return forecast(id, {
    now: NOW,
    limits: { ...NO_LIMITS, [id]: { window: { usedPct, resetsAt }, firstSeen: NOW - ago } },
    speed: { tokensPerPct: null },
    ...rest,
  });
}

/** A point costs 1000 tokens, and so many a minute went in the last 30 minutes. */
const lately = (recentPerMin: number | null) => ({
  speed: { tokensPerPct: 1000, recentPerMin },
});

describe("the 5-hour forecast", () => {
  it("goes by the average since the window opened", () => {
    // 60% in two hours: half a point a minute, so the other 40 go in 80 minutes.
    const f = look("fiveHour", 60, 2 * HOUR);
    expect(f).toEqual({ pctPerMin: 0.5, dryAt: NOW + 80 * MIN, early: true, endPct: 100 });
  });

  it("goes by the last 30 minutes as much, once a point's cost is known", () => {
    // Half a point a minute since the window opened, and a whole one, or none, now.
    expect(look("fiveHour", 60, 2 * HOUR, lately(1000))?.pctPerMin).toBe(0.75);
    expect(look("fiveHour", 60, 2 * HOUR, lately(0))?.pctPerMin).toBe(0.25);
    expect(look("fiveHour", 60, 2 * HOUR, lately(null))?.pctPerMin).toBe(0.5);
    const unknown = { tokensPerPct: null, recentPerMin: 9000 };
    expect(look("fiveHour", 60, 2 * HOUR, { speed: unknown })?.pctPerMin).toBe(0.5);
  });

  it("tells how much is used at the reset when it lasts", () => {
    const f = look("fiveHour", 20, 2 * HOUR);
    expect(f?.early).toBe(false);
    expect(f?.endPct).toBeCloseTo(50);
  });

  it("doesn't call it early minutes before the reset", () => {
    // Nearly the even pace: out 4 and 11 minutes before the reset.
    expect(look("fiveHour", 60, 177 * MIN)).toMatchObject({ early: false, endPct: 100 });
    expect(look("fiveHour", 60, 173.5 * MIN)).toMatchObject({ early: true });
  });

  it("can't tell in a window's first 15 minutes, unless much is used", () => {
    expect(look("fiveHour", 9, 14 * MIN)).toBeNull();
    expect(look("fiveHour", 9, 15 * MIN)).not.toBeNull();
    expect(look("fiveHour", 20, 5 * MIN)).toMatchObject({ dryAt: NOW + 20 * MIN, early: true });
  });

  it("has nothing to say of a limit that's used up, has reset, or isn't known", () => {
    expect(look("fiveHour", 100, 2 * HOUR)).toBeNull();
    expect(look("fiveHour", 40, 5 * HOUR)).toBeNull();
    const fresh = {
      ...NO_LIMITS,
      fiveHour: { window: { usedPct: 0, resetsAt: null }, firstSeen: 0 },
    };
    expect(look("fiveHour", 0, 0, { limits: fresh })).toBeNull();
    expect(look("fiveHour", 40, HOUR, { limits: NO_LIMITS })).toBeNull();
  });

  it("never runs out with nothing used", () => {
    expect(look("fiveHour", 0, 2 * HOUR)).toMatchObject({ dryAt: null, early: false, endPct: 0 });
  });

  it("counts on from when the level was reached, up to a point", () => {
    // Half a point a minute: a minute after 60% it's about 60.5%, and never more than 61%.
    const at = (ago: number) => look("fiveHour", 60, 2 * HOUR, { ago })?.dryAt;
    expect(at(0)).toBe(NOW + 80 * MIN);
    expect(at(2 * MIN)).toBe(NOW + 80 * MIN);
    const late = look("fiveHour", 88, 3 * HOUR, { ago: 2 * MIN })?.dryAt;
    expect(late).toBe(NOW + 23 * MIN);
    expect(look("fiveHour", 88, 3 * HOUR, { ago: 40 * MIN })?.dryAt).toBe(late);
  });
});

/** So many days of 12% each, all of it in the eight hours after the time the week opened. */
const workdays = (days: number): Array<[number, number]> =>
  Array.from({ length: days }, (_, d): Array<[number, number]> => [
    [d * 1440, d * 12],
    [d * 1440 + 480, (d + 1) * 12],
  ]).flat();

describe("the weekly forecast", () => {
  it("doesn't take an afternoon for a whole day", () => {
    // At the end of the working day, on the first four days: 84% by the end of the week.
    for (const day of [0, 1, 2, 3]) {
      const into = day * DAY + 8 * HOUR;
      const f = look("sevenDay", (day + 1) * 12, into, {
        weeks: [{ resetsAt: NOW - into + 7 * DAY, samples: workdays(day + 1) }],
      });
      expect(f).toMatchObject({ early: false });
      expect(f?.pctPerMin).toBeCloseTo(12 / 1440);
    }
  });

  it("sees a week that won't last", () => {
    const f = look("sevenDay", 70, 3 * DAY);
    // 30 points at 70 in three days: 31 hours.
    expect(f).toMatchObject({ dryAt: NOW + 31 * HOUR, early: true });
  });

  it("is the plain average where the week wasn't recorded", () => {
    const f = look("sevenDay", 30, 1.5 * DAY);
    expect(f?.pctPerMin).toBeCloseTo(30 / (1.5 * 1440));
  });
});

describe("steady", () => {
  const in2h = NOW + 2 * HOUR;

  it("shows steps of five minutes, of one when it's close, and of thirty days ahead", () => {
    expect(steady(in2h + 149, NOW)).toBe(in2h);
    expect(steady(in2h + 151, NOW)).toBe(in2h + 300);
    expect(steady(NOW + 20 * MIN + 29, NOW)).toBe(NOW + 20 * MIN);
    expect(steady(NOW + 2 * DAY + 700, NOW)).toBe(NOW + 2 * DAY);
  });

  it("stays until the forecast has really moved", () => {
    expect(steady(in2h + 200, NOW, in2h)).toBe(in2h);
    expect(steady(in2h - 200, NOW, in2h)).toBe(in2h);
    expect(steady(in2h + 250, NOW, in2h)).toBe(in2h + 300);
    // A time from when it was close is no step of five minutes.
    expect(steady(in2h + 200, NOW, in2h + 60)).toBe(in2h + 300);
  });

  it("is always still to come", () => {
    expect(steady(NOW + 5, NOW)).toBe(NOW + 60);
    expect(steady(NOW + 5, NOW, NOW)).toBe(NOW + 60);
  });
});
