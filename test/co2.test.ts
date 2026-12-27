// The CO₂ page's estimate: energy per token, its grams and water, and how the page words it all.

import { describe, expect, it } from "vitest";
import {
  co2Model,
  formatDistance,
  formatEnergy,
  formatGrams,
  formatHours,
  formatWater,
  GRIDS,
  wattHours,
  type AgentUse,
  type Co2View,
} from "../src/core/co2.ts";
import { emptyHistory, type History, type Use } from "../src/core/history.ts";

const NOW = new Date(2026, 11, 25, 10, 5).getTime() / 1000;
const DAY = 86_400;
const US = 341;

/** `m` million tokens in the mix an agent uses, nearly all of them cached: 44.87 Wh and 15.3 g (US) a million. */
function use(m: number): Use {
  return { input: 0, cacheCreate: m * 21_000, cacheRead: m * 971_500, output: m * 7500 };
}

function on(day: string, u: Use): Pick<History, "days"> {
  return { days: { [day]: { ...u, costUsd: null } } };
}

function history(over: Partial<History>): History {
  return { ...emptyHistory(NOW - 30 * DAY), scanned: true, first: "2026-11-25", ...over };
}

function agent(name: string, u: Use): AgentUse {
  return { address: `t-${name}`, pane: `p-${name}`, name, use: u };
}

function view(h: History, agents: readonly AgentUse[] = [], grid = US): Co2View {
  const m = co2Model(h, agents, grid, NOW);
  if (m.view === null) throw new Error(`no view: ${m.state}`);
  return m.view;
}

describe("wattHours", () => {
  const million = { input: 0, cacheCreate: 0, cacheRead: 0, output: 0 };

  it("counts new tokens, cached ones at a tenth, and written ones at three times", () => {
    expect(wattHours({ ...million, input: 1e6 })).toBeCloseTo(319);
    expect(wattHours({ ...million, cacheCreate: 1e6 })).toBeCloseTo(319);
    expect(wattHours({ ...million, cacheRead: 1e6 })).toBeCloseTo(31.9);
    expect(wattHours({ ...million, output: 1e6 })).toBeCloseTo(957);
  });

  it("counts a smaller model's tokens for less", () => {
    const all = { ...million, output: 3e6 };
    const one = { ...million, output: 1e6 };
    expect(wattHours({ ...all, medium: one })).toBeCloseTo(957 * 2.6);
    expect(wattHours({ ...all, small: one })).toBeCloseTo(957 * 2.2);
    expect(wattHours({ ...all, medium: one, small: one })).toBeCloseTo(957 * 1.8);
  });

  it("matches the README's example: 2.7 million tokens on Opus are about 41 g", () => {
    const wh = wattHours({ input: 0, cacheCreate: 56_000, cacheRead: 2_580_000, output: 20_500 });
    expect(wh).toBeCloseTo(119.8, 1);
    expect(formatGrams((wh * US) / 1000)).toBe("41 g");
  });
});

describe("formats", () => {
  it("writes grams, then kilograms", () => {
    const cases: Array<[number, string]> = [
      [0, "0 g"],
      [0.01, "<0.1 g"],
      [0.42, "0.4 g"],
      [0.96, "1 g"],
      [41.4, "41 g"],
      [999.4, "999 g"],
      [999.6, "1 kg"],
      [1130, "1.1 kg"],
      [99_960, "100 kg"],
      [120_400, "120 kg"],
    ];
    for (const [g, text] of cases) expect(formatGrams(g)).toBe(text);
    expect(formatGrams(Number.NaN)).toBe("0 g");
  });

  it("writes electricity in Wh, then kWh", () => {
    const cases: Array<[number, string]> = [
      [0, "0 Wh"],
      [0.02, "<0.1 Wh"],
      [0.5, "0.5 Wh"],
      [85.2, "85 Wh"],
      [99.6, "0.10 kWh"],
      [120, "0.12 kWh"],
      [994, "0.99 kWh"],
      [996, "1 kWh"],
      [1240, "1.2 kWh"],
      [120_000, "120 kWh"],
    ];
    for (const [wh, text] of cases) expect(formatEnergy(wh)).toBe(text);
  });

  it("writes water, hours and distances", () => {
    expect([0, 0.0004, 0.06, 0.0996, 0.588, 1, 12.34, 250].map(formatWater)).toEqual([
      "0 ml",
      "<1 ml",
      "60 ml",
      "0.1 litres",
      "0.6 litres",
      "1 litre",
      "12.3 litres",
      "250 litres",
    ]);
    expect([0.001, 0.017, 0.63, 0.995, 1.04, 1.56, 130].map(formatHours)).toEqual([
      "<1 minute",
      "1 minute",
      "38 minutes",
      "1 hour",
      "1 hour",
      "1.6 hours",
      "130 hours",
    ]);
    expect([0, 0.0001, 0.043, 0.253, 0.996, 1.42, 212].map(formatDistance)).toEqual([
      "0 m",
      "<1 m",
      "43 m",
      "250 m",
      "1 km",
      "1.4 km",
      "212 km",
    ]);
  });
});

describe("co2Model", () => {
  it("waits for the past month to be counted, and says so when there's nothing", () => {
    expect(co2Model(emptyHistory(NOW), [], US, NOW)).toEqual({ state: "counting", view: null });
    const none = { ...emptyHistory(NOW), scanned: true };
    expect(co2Model(none, [], US, NOW)).toEqual({ state: "nothing", view: null });
  });

  it("shows today, the month and everything so far", () => {
    const v = view(
      history({
        days: {
          "2026-11-30": { ...use(10), costUsd: null },
          "2026-12-24": { ...use(5), costUsd: 3 },
          "2026-12-25": { ...use(2.7), costUsd: null },
        },
        older: use(20),
      }),
    );
    expect(v.today).toBe("41 g");
    expect(v.todayTip).toBe("0.12 kWh · 2.7M tokens so far today, at 341 g of CO₂ per kWh.");
    expect(v.totals.map((t) => `${t.label}: ${t.value}`)).toEqual([
      "December: 118 g",
      "Since 25 Nov: 577 g",
      "Electricity today: 0.12 kWh",
      "Water today: 0.6 litres",
    ]);
    expect(v.comparisons.map((c) => `${c.value} ${c.label}`)).toEqual([
      "6 phone charges",
      "1.6 hours of video streaming",
      "250 m by petrol car",
    ]);
  });

  it("draws a bar for each of the last 14 days", () => {
    const days = {
      "2026-12-10": { ...use(9), costUsd: null },
      "2026-12-12": { ...use(5), costUsd: null },
      "2026-12-22": { ...use(2.3), costUsd: null },
      "2026-12-25": { ...use(2.7), costUsd: null },
    };
    const v = view(history({ days }));
    expect(v.bars.map((b) => b.label).join(" ")).toBe("12 13 14 15 16 17 18 19 20 21 22 23 24 25");
    expect(v.bars.filter((b) => b.grams > 0).map((b) => b.tip)).toEqual([
      "Sat 12 Dec: 76 g · 0.22 kWh · 5M tokens",
      "Tue 22 Dec: 35 g · 0.10 kWh · 2.3M tokens",
      "Fri 25 Dec, today: 41 g · 0.12 kWh · 2.7M tokens",
    ]);
    expect(v.bars[1]).toMatchObject({ grams: 0, today: false, tip: "Sun 13 Dec: nothing used" });
    expect(v.bars.at(-1)?.today).toBe(true);
    expect(v.max).toBe(v.bars[0]?.grams);
    expect(v.average).toEqual({
      text: "avg 51 g a day",
      tip: "The average of the 3 days with any use in the last 14.",
    });
  });

  it("leaves out the month when counting began in it, and names an earlier year", () => {
    const h = history({ first: "2026-12-03", ...on("2026-12-03", use(1)) });
    expect(view(h).totals.map((t) => t.label)[0]).toBe("Since 3 Dec");
    const old = history({ first: "2025-08-09", ...on("2026-12-03", use(1)) });
    expect(
      view(old)
        .totals.map((t) => t.label)
        .slice(0, 2),
    ).toEqual(["December", "Since 9 Aug 2025"]);
  });

  it("has nothing to compare or list on a day without any use yet", () => {
    const v = view(history(on("2026-12-24", use(3))), [agent("api", use(0))]);
    expect(v).toMatchObject({ today: "0 g", comparisons: [], agents: [] });
    expect(v.totals.slice(2).map((t) => t.value)).toEqual(["0 Wh", "0 ml"]);
    const long = view(history({ first: "2026-11-25", older: use(1) }));
    expect(long.average).toBeNull();
    expect(long.max).toBeGreaterThan(0);
  });

  it("splits today by agent, the biggest first, then all other use", () => {
    const h = history(on("2026-12-25", use(10)));
    const v = view(h, [agent("docs", use(1)), agent("idle", use(0)), agent("api", use(6))]);
    expect(v.agents.map((a) => [a.name, a.value, a.pane, Number(a.fraction.toFixed(2))])).toEqual([
      ["api", "92 g", "p-api", 1],
      ["docs", "15 g", "p-docs", 0.17],
      ["Closed, or outside Herdr", "46 g", null, 0.5],
    ]);
    expect(v.agents[0]?.tip).toBe("api: 92 g · 0.27 kWh · 6M tokens today");
    // Everything is the open agents': no line for the rest.
    expect(view(h, [agent("api", use(10))]).agents.map((a) => a.name)).toEqual(["api"]);
    // Nothing is: today's total says it all.
    expect(view(h, [agent("idle", use(0))]).agents).toEqual([]);
  });

  it("follows the power grid, for past days too", () => {
    const h = history({
      days: {
        "2026-12-24": { ...use(5), costUsd: null },
        "2026-12-25": { ...use(2.7), costUsd: null },
      },
    });
    const eu = view(h, [], 210);
    expect(eu.today).toBe("25 g");
    expect(eu.bars.at(-2)?.tip).toBe("Thu 24 Dec: 47 g · 0.22 kWh · 5M tokens");
    expect(eu.totals[2]?.value).toBe("0.12 kWh");
    expect(eu.comparisons.map((c) => c.value)).toEqual(["6", "1.6 hours", "160 m"]);
    expect(
      GRIDS.map((g) => view(h, [], g.grams).note.split("numbers and ")[1]?.split(".")[0]),
    ).toEqual([
      "the average US power grid",
      "the average EU power grid",
      "the world's average power grid",
    ]);
    expect(view(h, [], 45).note).toContain("a power grid of 45 g per kWh.");
    expect(view(h, [], 0)).toMatchObject({ today: "0 g" });
  });
});
