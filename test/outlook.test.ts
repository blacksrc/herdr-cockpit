import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, withValue } from "../src/core/config.ts";
import { NO_LIMITS, type AccountLimits } from "../src/core/limits.ts";
import { buildModel, type AgentLite, type ModelInput } from "../src/core/model.ts";

/** Fri 2026-11-27, 12:00 UTC. */
const NOW = Date.UTC(2026, 10, 27, 12) / 1000;
const HOUR = 3600;
const DAY = 86_400;

type Window = readonly [usedPct: number, resetsIn: number | null];

/** Claude's page with these limits. */
function page(five: Window | null, seven: Window | null = null, over: Partial<ModelInput> = {}) {
  const seen = (w: Window | null) =>
    w && {
      window: { usedPct: w[0], resetsAt: w[1] === null ? null : NOW + w[1] },
      firstSeen: NOW,
    };
  return buildModel({
    now: NOW,
    config: DEFAULT_CONFIG,
    readings: [],
    limits: { ...NO_LIMITS, fiveHour: seen(five), sevenDay: seen(seven) },
    speed: { perMin: 1000, tokensPerPct: null, scaleMax: 2000 },
    agents: [],
    focusedTerminal: null,
    connected: true,
    ...over,
  });
}
const line = (...args: Parameters<typeof page>) => page(...args).outlook;
const CALM: Window = [30, 4 * DAY];

/** What stopped an agent: a limit that resets in so many seconds. */
const stop = (resetsIn: number, kind = "five_hour") => ({ resetsAt: NOW + resetsIn, kind });
/** An agent the 5-hour limit stopped. */
const agent = (name: string, over: Partial<AgentLite> = {}): AgentLite => ({
  address: name,
  pane: name,
  name,
  space: "shop",
  status: "done",
  focused: false,
  hold: stop(52 * 60),
  ...over,
});

/** The 5-hour limit, used up so many seconds ago. */
const usedUpFor = (sec: number): AccountLimits => ({
  ...NO_LIMITS,
  fiveHour: { window: { usedPct: 100, resetsAt: NOW + HOUR }, firstSeen: NOW - sec },
});

describe("the line at the top", () => {
  it("says when the 5-hour limit runs out, and how long before the reset", () => {
    expect(line([60, 3 * HOUR], CALM)).toMatchObject({
      title: "Runs out around 13:20",
      level: "warn",
      detail: "1h 40m before the reset at 15:00, if you go on like this",
      more: null,
    });
  });

  it("is red and to the minute in the last half hour", () => {
    expect(line([92, 2 * HOUR], CALM)).toMatchObject({
      title: "Runs out at 12:16",
      level: "crit",
      detail: "1h 44m before the reset at 14:00, if you go on like this",
    });
  });

  it("says that it lasts, and how much is left over", () => {
    expect(line([20, 3 * HOUR], CALM)).toMatchObject({
      title: "Lasts until the reset",
      level: "ok",
      detail: "at 15:00, with about 50% to spare if you go on like this",
      more: null,
    });
    expect(line([59, 2 * HOUR], CALM)?.detail).toBe(
      "at 14:00, but only just, if you go on like this",
    );
  });

  it("knows a window that has just begun, and one that hasn't yet", () => {
    expect(line([2, 4.9 * HOUR], CALM)).toMatchObject({
      title: "Just started",
      detail:
        "This 5-hour window goes on until the reset at 16:54. In a few minutes Cockpit can tell if the limit lasts",
    });
    expect(line([0, null], CALM)).toMatchObject({
      title: "Full again",
      detail: "The 5-hour limit has reset. It counts again from your next message",
    });
  });

  it("nudges to use what won't carry over", () => {
    expect(line([40, 20 * 60], CALM)?.detail).toBe(
      "at 12:20, with about 57% to spare. It doesn't carry over: a good time to start something big",
    );
    expect(line([20, 3 * HOUR], [40, 20 * HOUR])?.more).toEqual({
      text: "The weekly limit resets tomorrow at 08:00 with 60% left: a good time to start something big.",
      level: "ok",
    });
  });

  it("tells of a weekly limit that runs out later", () => {
    const week: Window = [68, 4 * DAY];
    const more = {
      text: "The weekly limit runs out tomorrow around 22:00, 3 days before its reset.",
      level: "warn",
    };
    expect(line([20, 3 * HOUR], week)).toMatchObject({ title: "Lasts until the reset", more });
    expect(line([60, 3 * HOUR], week)).toMatchObject({ title: "Runs out around 13:20", more });
    expect(line([0, null], week)).toMatchObject({ title: "Full again", more });
  });

  it("is about the weekly limit when that one stops you first", () => {
    // 98% in 3 days: the rest is gone in an hour and a half.
    const week: Window = [98, 4 * DAY];
    const out = {
      title: "Runs out around 13:30",
      detail:
        "That's the weekly limit, 4 days before its reset on Tue at 12:00, if you go on like this",
      more: null,
    };
    expect(line([20, 3 * HOUR], week)).toMatchObject(out);
    expect(line([0, null], week)).toMatchObject(out);
    // The 5-hour one stops you a little before it here.
    expect(line([60, 3 * HOUR], week)).toMatchObject({ title: "Runs out around 13:20" });
  });

  it("speaks of the weekly limit when that's all there is", () => {
    expect(line(null, CALM)).toMatchObject({
      title: "Lasts until the reset",
      detail:
        "The weekly limit resets on Tue at 12:00, with about 30% to spare if you go on like this",
    });
    expect(line(null, [68, 4 * DAY])?.title).toBe("Runs out tomorrow around 22:00");
  });

  describe("once a limit is used up", () => {
    const agents = [agent("api"), agent("docs"), agent("tests", { hold: null })];

    it("says when you can go on, and which agents do so by themselves", () => {
      expect(line([100, 52 * 60], CALM, { agents })).toMatchObject({
        title: "Back at 12:52",
        level: "ok",
        detail:
          "The 5-hour limit is used up. It resets in 52m, and 2 agents go on by themselves then",
        more: null,
        waiting: true,
      });
      expect(line([100, 52 * 60], CALM, { agents: agents.slice(1) })?.detail).toBe(
        "The 5-hour limit is used up. It resets in 52m, and 1 agent goes on by itself then",
      );
      expect(line([100, 52 * 60], CALM)?.detail).toBe(
        "The 5-hour limit is used up. It resets in 52m",
      );
    });

    it("promises nothing with Resume at reset off, or for an agent that asks you something", () => {
      const config = withValue(DEFAULT_CONFIG, "resume.auto", false);
      const off = line([100, 52 * 60], CALM, { agents, config });
      expect(off?.detail).toBe(
        "The 5-hour limit is used up. It resets in 52m, and 2 agents are stopped until then",
      );
      expect(off?.why).toContain("Resume at reset is off");
      const asks = [agent("api", { status: "blocked" })];
      expect(line([100, 52 * 60], CALM, { agents: asks })?.detail).toBe(
        "The 5-hour limit is used up. It resets in 52m, and 1 agent is stopped until then",
      );
    });

    it("counts as used up when an agent was stopped at it, whatever the last report said", () => {
      const m = page([99, 52 * 60], CALM, { agents });
      expect(m.outlook?.title).toBe("Back at 12:52");
      expect(m.fiveHour).toMatchObject({ value: "0% left", usedUp: true, forecast: null });
      // Another limit's stop, another window's, or much left again: not this one.
      for (const [pct, hold] of [
        [99, stop(52 * 60, "seven_day")],
        [99, stop(-4 * HOUR)],
        [3, stop(52 * 60)],
      ] as const)
        expect(page([pct, 52 * 60], CALM, { agents: [agent("api", { hold })] }).fiveHour).toEqual(
          page([pct, 52 * 60], CALM).fiveHour,
        );
    });

    it("is about the one that resets last", () => {
      const week = line([100, HOUR], [100, 4 * DAY], { agents });
      expect(week).toMatchObject({
        title: "Back on Tue at 12:00",
        // The two go on after an hour, only to stop at the weekly one.
        detail: "The weekly limit is used up. It resets in 4 days",
        more: null,
      });
      expect(line([20, 3 * HOUR], [100, 4 * DAY])?.title).toBe("Back on Tue at 12:00");
      // A weekly limit that runs out later is still worth a line.
      expect(line([100, HOUR], [68, 4 * DAY])).toMatchObject({
        title: "Back at 13:00",
        more: { level: "warn" },
      });
    });

    it("says so when agents go on at extra cost", () => {
      expect(line(null, null, { limits: usedUpFor(600) })).toMatchObject({
        title: "Used up until 13:00",
        level: "warn",
        detail: "The 5-hour limit resets in 1h. What your agents use until then costs extra",
      });
      expect(line(null, null, { limits: usedUpFor(600) })?.waiting).toBeUndefined();
      expect(line([40, HOUR], CALM)?.waiting).toBeUndefined();
      // The speed's average still holds tokens from before.
      expect(line(null, null, { limits: usedUpFor(120) })?.title).toBe("Back at 13:00");
      const quiet = { perMin: 0, tokensPerPct: null, scaleMax: 2000 };
      expect(line(null, null, { limits: usedUpFor(600), speed: quiet })?.title).toBe(
        "Back at 13:00",
      );
    });

    it("has no speed to keep to, no nudge to use more, and is what a smart strip shows", () => {
      const speed = { perMin: 0, tokensPerPct: 1000, scaleMax: 2000 };
      const m = page([100, 52 * 60], [30, 20 * HOUR], { speed });
      expect(m.tape).toMatchObject({ limitPerMin: null, limitLabel: null, learning: false });
      expect(m.spare).toBeNull();
      expect(m.smart).toBe("fiveHour");
      expect(page([20, 3 * HOUR], [100, 4 * DAY], { speed })).toMatchObject({
        smart: "sevenDay",
        tape: { limitLabel: null },
      });
    });

    it("tells who wakes up after the reset", () => {
      const woken = [agent("api", { hold: stop(-60) })];
      expect(line([0, null], CALM, { agents: woken })).toMatchObject({
        title: "Full again",
        detail: "The 5-hour limit has reset, and 1 agent goes on by itself in a few minutes",
      });
    });
  });

  it("has nothing to say without limits", () => {
    expect(line(null)).toBeNull();
  });

  it("is the same time everywhere", () => {
    const at = NOW + 80 * 60;
    const m = page([60, 3 * HOUR], null, {
      curve: { points: [{ t: NOW, tokens: 0 }], fromStart: true },
    });
    expect(m.fiveHour).toMatchObject({
      note: "runs out around 13:20",
      ends: { text: "out 13:20", level: "warn" },
      forecast: { dryAt: at },
    });
    expect(m.glide).toMatchObject({ projection: { t: at, pct: 100 }, projectionLevel: "crit" });
    expect(m.lights.find((l) => l.id === "pace")).toMatchObject({
      on: true,
      detail:
        "The 5-hour limit runs out around 13:20, 1h 40m before its reset, if you go on like this.",
    });
  });

  it("keeps the time it showed while the forecast is still near it", () => {
    const shown = { fiveHour: NOW + 75 * 60 };
    expect(line([61, 3 * HOUR], null, { shown })?.title).toBe("Runs out around 13:15");
    expect(line([66, 3 * HOUR], null, { shown })?.title).toBe("Runs out around 13:00");
  });

  it("follows the clock you picked", () => {
    const config = withValue(DEFAULT_CONFIG, "display.clock", "12h");
    expect(line([60, 3 * HOUR], null, { config })?.title).toBe("Runs out around 1:20 PM");
  });
});
