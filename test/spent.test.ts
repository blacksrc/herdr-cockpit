import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/core/config.ts";
import { dayKey, emptyHistory, noUse, type Counted } from "../src/core/history.ts";
import { NO_LIMITS, type AccountLimits } from "../src/core/limits.ts";
import { buildModel, type AgentLite, type ModelInput } from "../src/core/model.ts";
import { paidByUse, spentOf } from "../src/core/spent.ts";
import type { SpendWindow, TapReading } from "../src/core/tap.ts";

/** Fri 2026-11-27, 12:00 UTC. */
const NOW = Date.UTC(2026, 10, 27, 12) / 1000;
const DAY = 86_400;

/** What was spent: today, yesterday and so on; counted since `since`. */
function costs(usd: ReadonlyArray<number | null>, since = NOW - 30 * DAY): Counted {
  const days = Object.fromEntries(
    usd.map((costUsd, back) => [dayKey(NOW - back * DAY), { ...noUse(), costUsd }]),
  );
  return { ...emptyHistory(NOW), days, since };
}
const spend = (over: Partial<SpendWindow> = {}): AccountLimits["spend"] => ({
  window: {
    usedPct: 42,
    resetsAt: NOW + 3 * DAY,
    usedUsd: 212,
    limitUsd: 500,
    period: "monthly",
    ...over,
  },
  firstSeen: NOW,
});
const top = (usd: ReadonlyArray<number | null>, since?: number) =>
  spentOf(costs(usd, since), null, NOW, "24h").outlook;

const window = (resetsIn: number | null, seen = NOW) => ({
  window: { usedPct: 10, resetsAt: resetsIn === null ? null : NOW + resetsIn },
  firstSeen: seen,
});
const more = (over?: Partial<SpendWindow>) =>
  spentOf(costs([9.4]), spend(over), NOW, "24h").outlook.more;

const reading = (over: Partial<TapReading> = {}): TapReading => ({
  sessionId: "s1",
  terminal: "t1",
  at: NOW - 20,
  transcriptPath: null,
  cwd: null,
  sessionName: null,
  modelId: "claude-opus-5-5",
  modelName: "Opus 5.5",
  effort: "high",
  fast: false,
  costUsd: 4.2,
  linesAdded: null,
  linesRemoved: null,
  apiMs: null,
  context: { usedPct: 12, size: 1_000_000, tokens: 120_000 },
  // 100k new tokens at $4 a million, written to a cache of 5 minutes: a quarter more.
  cache: { warm: true, expiresAt: NOW + 40, ttl: "5m", hitRatio: 0.9, again: 100_000 },
  fiveHour: null,
  sevenDay: null,
  spend: null,
  pr: null,
  ...over,
});
const agent: AgentLite = {
  address: "t1",
  pane: "p1",
  status: "blocked",
  name: "api-refactor",
  space: "work",
  focused: true,
};
const page = (over: Partial<ModelInput> = {}) =>
  buildModel({
    now: NOW,
    config: DEFAULT_CONFIG,
    readings: [reading()],
    limits: NO_LIMITS,
    speed: { perMin: 1000, tokensPerPct: null, scaleMax: 2000 },
    agents: [agent],
    focusedTerminal: "t1",
    connected: true,
    daily: costs([9.4, 12]),
    ...over,
  });
const cacheLight = (m: ReturnType<typeof page>) => m.lights.find((l) => l.id === "cache");

/** With a cache about to go cold, of so many tokens. */
function broken(again: number) {
  const cache = { warm: true, expiresAt: NOW + 40, ttl: "5m", hitRatio: 0.9, again };
  return page({ readings: [reading({ cache })] });
}

describe("who pays by use", () => {
  const { days } = costs([2]);

  it("has sessions that cost something, and no limits", () => {
    expect(paidByUse(true, NO_LIMITS, days)).toBe(true);
    expect(paidByUse(true, NO_LIMITS, costs([null, 0]).days)).toBe(false);
    expect(paidByUse(true, NO_LIMITS, {})).toBe(false);
  });

  it("isn't known before Claude Code is connected", () => {
    expect(paidByUse(false, NO_LIMITS, days)).toBe(false);
    expect(paidByUse(null, NO_LIMITS, days)).toBe(false);
  });

  it("isn't anybody with a limit that runs", () => {
    expect(paidByUse(true, { ...NO_LIMITS, fiveHour: window(3600) }, days)).toBe(false);
    const week = { ...NO_LIMITS, fiveHour: window(null), sevenDay: window(DAY) };
    expect(paidByUse(true, week, days)).toBe(false);
  });

  it("isn't somebody whose limits have just reset", () => {
    const over = (seen: number) => ({
      ...NO_LIMITS,
      fiveHour: window(null, seen - DAY),
      sevenDay: window(null, seen),
    });
    expect(paidByUse(true, over(NOW - 3600), days)).toBe(false);
    // They came with the next reply, if there still were any.
    expect(paidByUse(true, over(NOW - DAY), days)).toBe(true);
  });
});

describe("what you spent", () => {
  it("is today's at the top, and what a usual day costs", () => {
    expect(top([9.4, 10, null, 14])).toMatchObject({
      title: "$9.40 today",
      detail: "About $12 a day over the last 14 days",
      level: "ok",
      more: null,
    });
    expect(top([9.4, 3.21], NOW - 2 * DAY).detail).toBe("About $3.20 a day since Wed 25 Nov");
  });

  it("says since when it counts, before there's a usual day", () => {
    expect(top([0.3], NOW - 7200)).toMatchObject({
      title: "$0.30 today",
      detail: "Counted since 10:00",
    });
    expect(top([0.3], NOW - 3 * DAY).detail).toBe("Counted since Tue 24 Nov");
  });

  it("can be nothing yet", () => {
    expect(top([null, 8]).title).toBe("Nothing spent today");
    expect(top([0.001, 8]).title).toBe("Nothing spent today");
    expect(top([0.006, 8]).title).toBe("<$0.01 today");
  });

  it("goes with a limit your organization set", () => {
    expect(more()).toEqual({
      text: "42% of your monthly spend limit is used ($212 of $500). It resets on Mon at 12:00.",
      level: "idle",
    });
    expect(more({ usedPct: 85, usedUsd: null, limitUsd: null, period: null })).toEqual({
      text: "85% of your spend limit is used. It resets on Mon at 12:00.",
      level: "warn",
    });
    expect(more({ usedPct: 104 })).toEqual({
      text: "Your monthly spend limit is used up. It resets on Mon at 12:00.",
      level: "crit",
    });
    expect(more({ resetsAt: null })).toBeNull();
  });
});

describe("Claude's page with an API key", () => {
  it("says what you spent, in the place of the limits", () => {
    const m = page();
    expect(m.spent?.today).toBe("$9.40");
    expect(m.outlook?.title).toBe("$9.40 today");
    expect([m.fiveHour, m.sevenDay, m.glide, m.weekGlide, m.saver]).toEqual(Array(5).fill(null));
  });

  it("drops the limits of a plan that's over", () => {
    const past = { window: { usedPct: 0, resetsAt: null }, firstSeen: NOW - 3 * DAY };
    const m = page({ limits: { ...NO_LIMITS, fiveHour: past, sevenDay: past } });
    expect(m.fiveHour).toBeNull();
    expect(m.outlook?.title).toBe("$9.40 today");
  });

  it("waits for the first cost", () => {
    const m = page({ daily: costs([null]) });
    expect(m.spent).toBeNull();
    expect(m.outlook).toBeNull();
  });

  it("gives the price of a break in dollars", () => {
    const m = page();
    expect(m.agents[0]).toMatchObject({
      cache: "40s",
      cacheLevel: "warn",
      coldCost: "$0.50",
      cacheDetail:
        "Its prompt cache stays warm for 40s. After that, your next message costs about $0.50, because it reads the whole conversation again.",
    });
    expect(cacheLight(m)).toMatchObject({ on: true, name: "Cache going cold ≈ $0.50" });
    const cold = { warm: false, expiresAt: null, ttl: "5m", hitRatio: 0.9, again: 2_500_000 };
    expect(page({ readings: [reading({ cache: cold })] }).agents[0]?.cache).toBe("cold ≈ $13");
  });

  it("doesn't warn about a break that costs next to nothing", () => {
    expect(cacheLight(broken(20_000))?.on).toBe(false);
    expect(broken(20_000).agents[0]?.coldCost).toBe("$0.10");
    expect(broken(500).agents[0]?.coldCost).toBeNull();
  });
});
