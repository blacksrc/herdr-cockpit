import { describe, expect, it } from "vitest";
import {
  latestLimits,
  limitsAt,
  mergeKnown,
  mergeLimits,
  NO_LIMITS,
  newestWindow,
  parseKnownLimits,
  serializeKnownLimits,
  type AccountLimits,
} from "../src/core/limits.ts";
import type { TapReading } from "../src/core/tap.ts";

const NOW = 1_795_800_000;
const RESET = NOW + 2 * 3600;

function reading(
  at: number,
  five: [number, number] | null,
  seven: [number, number] | null = null,
): TapReading {
  return {
    sessionId: `s${at}`,
    terminal: null,
    at,
    transcriptPath: null,
    cwd: null,
    sessionName: null,
    modelId: null,
    modelName: null,
    effort: null,
    fast: false,
    costUsd: null,
    linesAdded: null,
    linesRemoved: null,
    apiMs: null,
    context: { usedPct: null, size: null, tokens: null },
    cache: null,
    fiveHour: five ? { usedPct: five[0], resetsAt: five[1] } : null,
    sevenDay: seven ? { usedPct: seven[0], resetsAt: seven[1] } : null,
    spend: null,
  };
}

describe("newestWindow", () => {
  it("takes the higher usage within one window, even from an older reading", () => {
    // An idle session rewrites its file with old numbers: it must not win.
    const best = newestWindow(
      [
        { window: { usedPct: 22, resetsAt: RESET }, at: NOW - 600 },
        { window: { usedPct: 18, resetsAt: RESET + 30 }, at: NOW - 10 },
      ],
      NOW,
    );
    expect(best).toEqual({ window: { usedPct: 22, resetsAt: RESET }, firstSeen: NOW - 600 });
  });

  it("prefers a newer window over a fuller old one", () => {
    const best = newestWindow(
      [
        { window: { usedPct: 97, resetsAt: RESET - 4 * 3600 }, at: NOW - 3600 },
        { window: { usedPct: 3, resetsAt: RESET }, at: NOW - 60 },
      ],
      NOW,
    );
    expect(best?.window).toEqual({ usedPct: 3, resetsAt: RESET });
  });

  it("remembers when a level was first seen", () => {
    const best = newestWindow(
      [
        { window: { usedPct: 30, resetsAt: RESET }, at: NOW - 100 },
        { window: { usedPct: 30, resetsAt: RESET }, at: NOW - 900 },
        { window: { usedPct: 30, resetsAt: RESET }, at: NOW - 5 },
      ],
      NOW,
    );
    expect(best?.firstSeen).toBe(NOW - 900);
  });

  it("starts over once the window has reset", () => {
    const best = newestWindow([{ window: { usedPct: 80, resetsAt: NOW - 1 }, at: NOW - 600 }], NOW);
    expect(best).toEqual({ window: { usedPct: 0, resetsAt: null }, firstSeen: NOW - 1 });
  });

  it("returns null with no readings", () => {
    expect(newestWindow([], NOW)).toBeNull();
  });
});

describe("mergeLimits", () => {
  it("merges each window separately across sessions", () => {
    const limits = mergeLimits(
      [reading(NOW - 50, [40, RESET], [10, RESET + 86_400]), reading(NOW - 20, [42, RESET], null)],
      NOW,
    );
    expect(limits.fiveHour?.window.usedPct).toBe(42);
    expect(limits.sevenDay?.window.usedPct).toBe(10);
    expect(limits.spend).toBeNull();
  });
});

describe("known limits", () => {
  it("keeps a window Claude Code stops reporting after it resets, as a fresh one", () => {
    // Before the reset: one session reported the 5-hour window.
    const before = latestLimits([reading(NOW - 7200, [97, NOW - 60], [30, RESET + 86_400])]);
    // After it: every session's status line leaves the 5-hour window out.
    const after = latestLimits([reading(NOW - 5, null, [30, RESET + 86_400])], before);
    const shown = limitsAt(after, NOW);
    expect(shown.fiveHour?.window).toEqual({ usedPct: 0, resetsAt: null });
    expect(shown.sevenDay?.window.usedPct).toBe(30);
  });

  it("hides nothing that was never reported", () => {
    expect(mergeLimits([reading(NOW, null, null)], NOW).fiveHour).toBeNull();
  });

  it("takes the next window as soon as a session reports it", () => {
    const known = latestLimits([reading(NOW - 7200, [97, NOW - 60])]);
    const next = latestLimits([reading(NOW - 5, [2, NOW + 5 * 3600 - 300])], known);
    expect(limitsAt(next, NOW).fiveHour?.window).toEqual({
      usedPct: 2,
      resetsAt: NOW + 5 * 3600 - 300,
    });
  });

  it("keeps a running window when its sessions are gone", () => {
    const known = latestLimits([reading(NOW - 600, [40, RESET])]);
    expect(latestLimits([], known).fiveHour?.window).toEqual({ usedPct: 40, resetsAt: RESET });
  });

  it("survives a round trip through limits.json", () => {
    const known: AccountLimits = {
      fiveHour: { window: { usedPct: 12, resetsAt: RESET }, firstSeen: NOW - 30 },
      sevenDay: { window: { usedPct: 30, resetsAt: null }, firstSeen: NOW - 90 },
      spend: {
        window: { usedPct: 5, resetsAt: RESET, usedUsd: 1.5, limitUsd: 30, period: "month" },
        firstSeen: NOW,
      },
    };
    expect(parseKnownLimits(serializeKnownLimits(known))).toEqual(known);
  });

  it("reads a missing, broken or foreign limits.json as nothing known", () => {
    expect(parseKnownLimits(null)).toEqual(NO_LIMITS);
    expect(parseKnownLimits("{oops")).toEqual(NO_LIMITS);
    expect(parseKnownLimits('{"v":2}')).toEqual(NO_LIMITS);
    expect(parseKnownLimits('{"v":1,"fiveHour":{"window":{"usedPct":"x"}}}').fiveHour).toBeNull();
  });

  it("merges two saved copies window by window", () => {
    const a: AccountLimits = {
      ...NO_LIMITS,
      fiveHour: { window: { usedPct: 10, resetsAt: RESET }, firstSeen: NOW - 60 },
    };
    const b: AccountLimits = {
      ...NO_LIMITS,
      fiveHour: { window: { usedPct: 14, resetsAt: RESET }, firstSeen: NOW - 10 },
      sevenDay: { window: { usedPct: 30, resetsAt: RESET + 86_400 }, firstSeen: NOW - 5 },
    };
    const m = mergeKnown(a, b);
    expect(m.fiveHour?.window.usedPct).toBe(14);
    expect(m.sevenDay?.window.usedPct).toBe(30);
  });
});
