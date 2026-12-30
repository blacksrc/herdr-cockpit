import { describe, expect, it } from "vitest";
import { transcriptAt } from "../src/core/counting.ts";
import {
  addCost,
  countEvents,
  dayKey,
  emptyHistory,
  endPass,
  HISTORY_DAYS,
  historyDays,
  KEEP_DAYS,
  lastDays,
  parseHistory,
  pruneHistory,
  serializeHistory,
  sizeOf,
  type History,
} from "../src/core/history.ts";
import type { UsageEvent } from "../src/core/transcript.ts";

// Friday 27 November 2026, 12:00 UTC (the tests run in UTC).
const NOW = Date.UTC(2026, 10, 27, 12) / 1000;
const DAY = 86_400;

/** Two transcripts, each its own session's. */
const K = { key: "k", session: "s" };
const K2 = { key: "k2", session: "s2" };

function event(id: string, t: number, output = 10, model: string | null = null): UsageEvent {
  return {
    id,
    t: t * 1000,
    model,
    sidechain: false,
    input: 1,
    cacheCreate: 2,
    cacheRead: 3,
    output,
  };
}

describe("countEvents", () => {
  it("adds each message once to its local day and moves the mark", () => {
    const h = emptyHistory(NOW);
    countEvents(
      h,
      K,
      [event("a", NOW - 60), event("a", NOW - 60), event("b", NOW - DAY)],
      500,
      NOW,
      0,
    );
    expect(h.days["2026-11-27"]).toMatchObject({ input: 1, output: 10, costUsd: null });
    expect(h.days["2026-11-26"]?.output).toBe(10);
    expect(h.files.k).toEqual({ at: 500, last: ["a", "b"], from: 0, grew: NOW });
    // The next read starts with the end of the same message.
    countEvents(h, K, [event("b", NOW - DAY), event("c", NOW)], 900, NOW, 0);
    expect(h.days["2026-11-26"]?.output).toBe(10);
    expect(h.days["2026-11-27"]?.output).toBe(20);
  });

  it("counts a message found in two transcripts once", () => {
    const h = emptyHistory(NOW);
    const seen = new Set<string>();
    countEvents(h, K, [event("a", NOW)], 100, NOW, 0, seen);
    countEvents(h, K2, [event("a", NOW), event("b", NOW)], 100, NOW, 0, seen);
    expect(h.days["2026-11-27"]?.output).toBe(20);
  });

  it("goes back a month, enough for the 1st on any 31st", () => {
    const h = emptyHistory(NOW);
    countEvents(
      h,
      K,
      [event("old", NOW - KEEP_DAYS * DAY), event("first", NOW - (KEEP_DAYS - 1) * DAY)],
      100,
      NOW,
      0,
    );
    expect(Object.keys(h.days)).toEqual(["2026-10-28"]);
    expect(h.first).toBe("2026-10-28");
    const newYearsEve = Date.UTC(2026, 11, 31, 23) / 1000;
    expect(dayKey(lastDays(newYearsEve, KEEP_DAYS)[0] ?? 0)).toBe("2026-12-01");
  });

  it("tells how many of the tokens were smaller models'", () => {
    const h = emptyHistory(NOW);
    const events = [
      event("a", NOW, 100, "claude-opus-5-5"),
      event("b", NOW, 40, "claude-sonnet-5-5"),
      event("c", NOW, 5, "claude-haiku-5-5"),
      event("d", NOW, 7, "claude-haiku-5-5"),
      event("e", NOW, 1, null),
    ];
    countEvents(h, K, events, 100, NOW, 0);
    expect(h.days["2026-11-27"]).toEqual({
      input: 5,
      cacheCreate: 10,
      cacheRead: 15,
      output: 153,
      medium: { input: 1, cacheCreate: 2, cacheRead: 3, output: 40 },
      small: { input: 2, cacheCreate: 4, cacheRead: 6, output: 12 },
      costUsd: null,
    });
  });

  it("keeps today's use by session, and starts anew at midnight", () => {
    const h = emptyHistory(NOW - DAY);
    const subagent = transcriptAt("/x/projects/p/s/subagents/agent-1.jsonl");
    countEvents(h, K, [event("y", NOW - DAY)], 50, NOW - DAY, 0);
    expect(h.sessions.use.s?.output).toBe(10);
    countEvents(h, K, [event("z", NOW - DAY + 1), event("a", NOW)], 100, NOW, 0);
    countEvents(h, subagent, [event("b", NOW, 5, "claude-haiku-5-5")], 100, NOW, 0);
    countEvents(h, K2, [event("c", NOW, 3)], 100, NOW, 0);
    countEvents(h, { key: "k3", session: null }, [event("d", NOW)], 100, NOW, 0);
    expect(h.sessions).toEqual({
      day: "2026-11-27",
      use: {
        s: {
          input: 2,
          cacheCreate: 4,
          cacheRead: 6,
          output: 15,
          small: { input: 1, cacheCreate: 2, cacheRead: 3, output: 5 },
        },
        s2: { input: 1, cacheCreate: 2, cacheRead: 3, output: 3 },
      },
    });
    expect(h.days["2026-11-27"]?.output).toBe(28);
    expect(h.days["2026-11-26"]?.output).toBe(20);
  });

  it("counts a transcript found late only from when it was found, read after read", () => {
    const h = emptyHistory(NOW);
    // A fork: it starts with messages copied from another transcript.
    countEvents(
      h,
      { key: "fork", session: "f" },
      [event("copied", NOW - 3600), event("new", NOW - 60)],
      100,
      NOW,
      NOW - 600,
    );
    expect(h.days["2026-11-27"]?.output).toBe(10);
    countEvents(h, { key: "fork", session: "f" }, [event("copied2", NOW - 3000)], 200, NOW, 0);
    expect(h.days["2026-11-27"]?.output).toBe(10);
    expect(h.files.fork?.from).toBe(NOW - 600);
  });

  it("notes when a transcript last grew", () => {
    const h = emptyHistory(NOW);
    countEvents(h, K, [], 100, NOW - 50, 0);
    countEvents(h, K, [], 100, NOW, 0);
    expect(h.files.k?.grew).toBe(NOW - 50);
  });
});

describe("addCost", () => {
  it("counts what a session spent since it was last seen, on that day", () => {
    const h = emptyHistory(NOW - DAY);
    addCost(h, "s", 5, NOW - DAY + 60);
    expect(h.days).toEqual({});
    addCost(h, "s", 7.5, NOW - DAY + 120);
    addCost(h, "s", 9, NOW);
    expect(h.days["2026-11-26"]?.costUsd).toBe(2.5);
    expect(h.days["2026-11-27"]?.costUsd).toBe(1.5);
  });

  it("takes a lower total as a fresh start, and ignores older or broken readings", () => {
    const h = emptyHistory(NOW);
    addCost(h, "s", 8, NOW - 100);
    addCost(h, "s", 0.25, NOW - 50);
    expect(h.days["2026-11-27"]?.costUsd).toBe(0.25);
    addCost(h, "s", 30, NOW - 60);
    addCost(h, "s", Number.NaN, NOW);
    addCost(h, "s", -1, NOW);
    expect(h.days["2026-11-27"]?.costUsd).toBe(0.25);
    expect(h.costs.s).toEqual({ usd: 0.25, at: NOW - 50 });
  });
});

describe("sizeOf", () => {
  it("tells smaller models by their name, wherever they run", () => {
    expect(sizeOf("claude-haiku-5-5")).toBe("small");
    expect(sizeOf("us.anthropic.claude-sonnet-4-5-20250929-v1:0")).toBe("medium");
    expect(sizeOf("Claude Sonnet 5.6")).toBe("medium");
    for (const id of ["claude-opus-5-6", "claude-fable-5-2", "glm-5", "<synthetic>", null])
      expect(sizeOf(id)).toBe("large");
  });
});

describe("endPass", () => {
  it("keeps what an older version counted where the transcripts are gone since", () => {
    const h = emptyHistory(NOW - 60);
    h.before = {
      "2026-11-20": { input: 5, cacheCreate: 6, cacheRead: 7, output: 8 },
      "2026-11-26": { input: 1, cacheCreate: 2, cacheRead: 3, output: 4 },
    };
    countEvents(h, K, [event("a", NOW - DAY, 10, "claude-haiku-5-5")], 100, NOW, 0);
    expect(h.scanned).toBe(false);
    endPass(h, NOW);
    expect(h).toMatchObject({ scanned: true, listedAt: NOW, first: "2026-11-20" });
    expect(h.before).toBeUndefined();
    expect(h.days["2026-11-20"]).toEqual({
      input: 5,
      cacheCreate: 6,
      cacheRead: 7,
      output: 8,
      costUsd: null,
    });
    // Read again in full: its own count stands.
    expect(h.days["2026-11-26"]?.output).toBe(10);
    endPass(h, NOW + 300);
    expect(h.listedAt).toBe(NOW + 300);
  });

  it("starts from nothing until there's a transcript, so the first ones count in full", () => {
    const h = emptyHistory(NOW - 60);
    endPass(h, NOW);
    expect(h).toMatchObject({ scanned: true, listedAt: 0 });
    countEvents(h, K, [event("a", NOW - DAY, 10, "claude-haiku-5-5")], 100, NOW, h.listedAt);
    expect(h.first).toBe("2026-11-26");
    endPass(h, NOW + 300);
    expect(h.listedAt).toBe(NOW + 300);
    // Forgotten later on, they have still been counted.
    h.files = {};
    endPass(h, NOW + 600);
    expect(h.listedAt).toBe(NOW + 600);
  });
});

describe("pruneHistory", () => {
  it("adds up old days, and drops transcripts and sessions not seen for two weeks", () => {
    const h = emptyHistory(NOW);
    const one = { input: 1, cacheCreate: 0, cacheRead: 0, output: 0 };
    h.days["2026-10-26"] = { ...one, small: { ...one }, costUsd: 3 };
    h.days["2026-10-27"] = { ...one, costUsd: null };
    h.days["2026-11-27"] = { ...one, costUsd: null };
    h.sessions = { day: "2026-11-26", use: { s: { ...one } } };
    h.files.old = { at: 1, last: [], from: 0, grew: NOW - 16 * DAY };
    h.files.new = { at: 1, last: [], from: 0, grew: NOW - DAY };
    h.costs.old = { usd: 1, at: NOW - 16 * DAY };
    h.costs.new = { usd: 1, at: NOW };
    pruneHistory(h, NOW);
    pruneHistory(h, NOW);
    expect(Object.keys(h.days)).toEqual(["2026-11-27"]);
    expect(h.older).toEqual({ ...one, input: 2, small: one });
    expect(h.sessions).toEqual({ day: "2026-11-27", use: {} });
    expect(Object.keys(h.files)).toEqual(["new"]);
    expect(Object.keys(h.costs)).toEqual(["new"]);
  });

  it("ends the first scan when there are more transcripts than it can keep track of", () => {
    const h = emptyHistory(NOW);
    for (let i = 0; i < 3001; i++) h.files[`k${i}`] = { at: 1, last: [], from: 0, grew: NOW };
    pruneHistory(h, NOW);
    expect(h).toMatchObject({ scanned: true, listedAt: NOW });
    expect(Object.keys(h.files)).toHaveLength(3000);
  });
});

describe("days", () => {
  it("lists the last two weeks' local midnights, today's last", () => {
    const days = lastDays(NOW);
    expect(days).toHaveLength(HISTORY_DAYS);
    expect(days.at(-1)).toBe(Date.UTC(2026, 10, 27) / 1000);
    expect(days[0]).toBe(Date.UTC(2026, 10, 14) / 1000);
    expect(dayKey(NOW)).toBe("2026-11-27");
  });

  it("gives every day of the chart, with nothing used as zeros", () => {
    const h = emptyHistory(NOW);
    countEvents(h, K, [event("a", NOW)], 1, NOW, 0);
    const days = historyDays(h.days, NOW);
    expect(days).toHaveLength(HISTORY_DAYS);
    expect(days.at(-1)).toMatchObject({ today: true, totals: { output: 10 } });
    expect(days[0]).toMatchObject({ today: false, totals: { output: 0, costUsd: null } });
  });
});

describe("days.json", () => {
  it("reads back what it wrote", () => {
    const h: History = emptyHistory(NOW);
    const events = [event("a", NOW), event("b", NOW, 5, "claude-sonnet-5-5")];
    countEvents(h, transcriptAt("/x/a.jsonl"), events, 10, NOW, 0);
    addCost(h, "s", 1, NOW - 10);
    addCost(h, "s", 3, NOW);
    h.days["2026-10-01"] = { input: 1, cacheCreate: 2, cacheRead: 3, output: 4, costUsd: null };
    pruneHistory(h, NOW);
    h.before = { "2026-11-20": { input: 5, cacheCreate: 6, cacheRead: 7, output: 8 } };
    expect(parseHistory(serializeHistory(h))).toEqual(h);
    endPass(h, NOW);
    expect(parseHistory(serializeHistory(h))).toEqual(h);
  });

  it("reads the transcripts again after a version that didn't note the models, and keeps its costs", () => {
    const h = parseHistory(
      JSON.stringify({
        version: 1,
        since: NOW - 3 * DAY,
        days: {
          "2026-11-26": { input: 5, cacheCreate: 6, cacheRead: 7, output: 8, costUsd: 2.5 },
          "2026-11-20": { input: 1, cacheCreate: 0, cacheRead: 0, output: 0, costUsd: null },
        },
        files: { k: { at: 100, last: ["a"], from: 0, grew: NOW } },
        costs: { s: { usd: 9, at: NOW - 60 } },
        listedAt: NOW,
        scanned: true,
      }),
    );
    expect(h).toMatchObject({ since: NOW - 3 * DAY, files: {}, listedAt: 0, scanned: false });
    expect(h?.costs).toEqual({ s: { usd: 9, at: NOW - 60 } });
    expect(h?.days).toEqual({
      "2026-11-26": { input: 0, cacheCreate: 0, cacheRead: 0, output: 0, costUsd: 2.5 },
    });
    expect(h?.before).toEqual({
      "2026-11-26": { input: 5, cacheCreate: 6, cacheRead: 7, output: 8 },
      "2026-11-20": { input: 1, cacheCreate: 0, cacheRead: 0, output: 0 },
    });
  });

  it("starts over from a file it can't use", () => {
    expect(parseHistory(null)).toBeNull();
    expect(parseHistory("{oops")).toBeNull();
    expect(parseHistory(JSON.stringify({ version: 3, since: 1 }))).toBeNull();
    const h = parseHistory(
      JSON.stringify({
        version: 2,
        since: NOW,
        days: { "2026-11-27": { input: 5, small: 3, costUsd: "x" }, nonsense: { input: 1 } },
        older: [],
        first: "yesterday",
        sessions: { day: "2026-11-27", use: { s: { output: 2, medium: { output: 1 } }, t: 4 } },
        files: { k: { at: -3, last: ["a", 7] } },
        scanned: "yes",
      }),
    );
    expect(h?.days).toEqual({
      "2026-11-27": { input: 5, cacheCreate: 0, cacheRead: 0, output: 0, costUsd: null },
    });
    expect(h?.older).toEqual({ input: 0, cacheCreate: 0, cacheRead: 0, output: 0 });
    expect(h?.first).toBeNull();
    expect(h?.before).toBeUndefined();
    expect(h?.sessions.use).toEqual({
      s: {
        input: 0,
        cacheCreate: 0,
        cacheRead: 0,
        output: 2,
        medium: { input: 0, cacheCreate: 0, cacheRead: 0, output: 1 },
      },
    });
    expect(h?.files.k).toEqual({ at: 0, last: ["a"], from: 0, grew: 0 });
    expect(h?.scanned).toBe(false);
  });
});
