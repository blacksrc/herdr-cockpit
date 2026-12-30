import { describe, expect, it } from "vitest";
import {
  afterReply,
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

describe("afterReply", () => {
  const WEEK = RESET + 4 * 86_400;
  /** A session's reading: its time on the API (ms) tells whether it had a reply. */
  const said = (
    sessionId: string,
    at: number,
    apiMs: number | null,
    five: [number, number] | null,
    seven: [number, number] | null = null,
  ): TapReading => ({ ...reading(at, five, seven), sessionId, apiMs });
  /** Feeds readings one by one, as Cockpit gets them, and gives the limits shown in the end. */
  function play(readings: readonly TapReading[], start: AccountLimits = NO_LIMITS): AccountLimits {
    const bySession = new Map<string, TapReading>();
    let known = start;
    for (const r of readings) {
      const before = bySession.get(r.sessionId);
      bySession.set(r.sessionId, r);
      known = latestLimits(bySession.values(), afterReply(known, before, r, bySession.values()));
    }
    return known;
  }
  const shown = (known: AccountLimits) => [
    known.fiveHour?.window.usedPct ?? null,
    known.sevenDay?.window.usedPct ?? null,
  ];

  const BEFORE = [
    said("idle", NOW - 900, 50_000, [62, RESET], [70, WEEK]),
    said("busy", NOW - 600, 90_000, [70, RESET], [80, WEEK]),
  ];
  /** The first reply after a bigger plan: 20 seconds long, with the same reset times. */
  const UPGRADED = said("busy", NOW, 110_000, [14, RESET], [16, WEEK]);

  it("follows a limit that fell, though an idle session still reports the old number", () => {
    const known = play([
      ...BEFORE,
      UPGRADED,
      said("idle", NOW + 60, 50_000, [62, RESET], [70, WEEK]),
      said("busy", NOW + 90, 125_000, [15, RESET], [16.2, WEEK]),
    ]);
    expect(shown(known)).toEqual([15, 16.2]);
  });

  it("remembers what's outdated across a restart, and forgets it once it's passed", () => {
    const saved = parseKnownLimits(serializeKnownLimits(play([...BEFORE, UPGRADED])));
    const idle = said("idle", NOW + 60, 50_000, [62, RESET], [70, WEEK]);
    expect(shown(latestLimits([idle, UPGRADED], saved))).toEqual([14, 16]);
    const later = latestLimits([idle, said("busy", NOW + 9000, 1, [81, RESET], [82, WEEK])], saved);
    expect(shown(later)).toEqual([81, 82]);
    expect(later.fiveHour?.outdated).toBeUndefined();
    const next = latestLimits([idle, said("busy", NOW + 9000, 1, [1, RESET + 18_000])], saved);
    expect(next.fiveHour?.outdated).toBeUndefined();
  });

  it("follows a limit that fell while a new session had its first reply", () => {
    const known = play([
      ...BEFORE,
      said("new", NOW - 30, 0, null),
      said("new", NOW, 12_000, [14, RESET], [16, WEEK]),
    ]);
    expect(shown(known)).toEqual([14, 16]);
  });

  it("isn't fooled by a slow reply with numbers from its start", () => {
    // Asked for 20 minutes ago, at 40%; others have brought it to 62% since.
    const known = play([
      said("slow", NOW - 1300, 10_000, [39, RESET]),
      said("other", NOW - 60, 80_000, [62, RESET]),
      said("slow", NOW, 1_210_000, [40, RESET]),
    ]);
    expect(shown(known)[0]).toBe(62);
  });

  it("isn't fooled by numbers without a reply, or by one session open twice", () => {
    const idle = play([...BEFORE, said("busy", NOW, 90_000, [40, RESET], [50, WEEK])]);
    expect(shown(idle)).toEqual([70, 80]);
    const unknown = play([...BEFORE, said("busy", NOW, null, [40, RESET], [50, WEEK])]);
    expect(shown(unknown)).toEqual([70, 80]);
    const twice = play([...BEFORE, { ...UPGRADED, terminal: "another" }]);
    expect(shown(twice)).toEqual([70, 80]);
    // The first reading of a session: nobody knows how old its numbers are.
    expect(shown(play([...BEFORE, said("cleared", NOW, 5000, [40, RESET])]))[0]).toBe(70);
  });

  it("ignores a small step down: replies come out of order", () => {
    const known = play([...BEFORE, said("busy", NOW, 110_000, [68, RESET], [79, WEEK])]);
    expect(shown(known)).toEqual([70, 80]);
  });

  it("follows a session to another account, not one that was always there", () => {
    const earlier = RESET - 3600;
    const moved = play([...BEFORE, said("busy", NOW, 110_000, [5, earlier])]);
    expect(moved.fiveHour?.window).toEqual({ usedPct: 5, resetsAt: earlier });
    const two = play([
      said("theirs", NOW - 1200, 10_000, [30, earlier]),
      ...BEFORE,
      said("theirs", NOW, 40_000, [31, earlier]),
    ]);
    expect(two.fiveHour?.window).toEqual({ usedPct: 70, resetsAt: RESET });
  });

  it("follows a spend limit that was raised", () => {
    const spent = (at: number, apiMs: number, usedPct: number, limitUsd: number): TapReading => ({
      ...said("api", at, apiMs, null),
      spend: { usedPct, resetsAt: WEEK, usedUsd: 40, limitUsd, period: "month" },
    });
    const known = play([spent(NOW - 600, 1000, 80, 50), spent(NOW, 9000, 40, 100)]);
    expect(known.spend?.window).toMatchObject({ usedPct: 40, limitUsd: 100 });
    const again = parseKnownLimits(serializeKnownLimits(known));
    expect(latestLimits([spent(NOW + 9, 9000, 80, 50)], again).spend?.window.usedPct).toBe(40);
  });

  it("keeps what's outdated when two limits.json are merged", () => {
    const fell = play([...BEFORE, UPGRADED]);
    expect(shown(mergeKnown(play(BEFORE), fell))).toEqual([14, 16]);
    expect(shown(mergeKnown(fell, play(BEFORE)))).toEqual([14, 16]);
  });
});
