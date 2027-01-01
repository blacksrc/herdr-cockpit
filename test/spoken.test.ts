import { describe, expect, test } from "vitest";
import { demoInput } from "../src/core/demo.ts";
import { buildModel, type AgentRow } from "../src/core/model.ts";
import {
  agentSaid,
  COLUMNS_SAID,
  dateSaid,
  glideSaid,
  laneSaid,
  lightSaid,
  limitSaid,
  listed,
  logSaid,
  outlookSaid,
  speedSaid,
  spoken,
  told,
} from "../src/core/spoken.ts";

const sample = buildModel(demoInput(Date.UTC(2026, 11, 22, 12, 0) / 1000));

describe("spoken", () => {
  test.each([
    ["≈ 41 g", "about 41 g"],
    ["▲ 7 pts above", "7 points above"],
    ["◆ on glide", "on glide"],
    ["15.1k new tokens / min", "15.1 thousand new tokens per minute"],
    ["avg 1.2M a day", "average 1.2 million a day"],
    ["PR 42, approved", "pull request 42, approved"],
    ["MR 7, draft", "merge request 7, draft"],
    ["resets in 2h 50m", "resets in 2 hours 50 minutes"],
    ["Range 1h36m at this speed", "Range 1 hour 36 minutes at this speed"],
    ["resets in 1d 1h", "resets in 1 day 1 hour"],
    ["cache 4m", "cache 4 minutes"],
    ["45s ago", "45 seconds ago"],
    ["9%/h", "9% per hour"],
    ["<1% of it", "less than 1% of it"],
    ["latency 14 ms · jitter 1 ms", "latency 14 milliseconds, jitter 1 milliseconds"],
    ["412 Mbit/s", "412 megabits per second"],
    ["Testing…", "Testing"],
    ["20 kg CO₂", "20 kg CO2"],
  ])("%s", (text, said) => {
    expect(spoken(text)).toBe(said);
  });

  test("leaves names, times and file names as they are", () => {
    for (const text of ["api-2m", "v2k", "resets at 07:20", "config.json", "Opus 5.6", "4 m"])
      expect(spoken(text)).toBe(text);
  });

  test("a lone number stays one", () => {
    expect(spoken("Agents 5")).toBe("Agents 5");
  });
});

describe("the answer at the top", () => {
  const ok = { level: "ok", why: "" } as const;

  test("goes on in one sentence", () => {
    const detail = "at 16:39, but only just";
    expect(outlookSaid({ ...ok, title: "Lasts until the reset", detail, more: null })).toBe(
      "Lasts until the reset, at 16:39, but only just.",
    );
  });

  test("or has a second one", () => {
    const more = { text: "42% is used.", level: "idle" } as const;
    expect(outlookSaid({ ...ok, title: "$9.40 today", detail: "Counted since 10:00", more })).toBe(
      "$9.40 today. Counted since 10:00. 42% is used.",
    );
  });
});

describe("sentences", () => {
  test("leave out what isn't there", () => {
    expect(listed("a", null, false, undefined, "", "b")).toBe("a, b");
    expect(told("One", null, "Two.", "Three?")).toBe("One. Two. Three?");
  });

  test("the speed, with its limit", () => {
    const t = sample.tape;
    expect(spoken(speedSaid(t))).toBe(
      "Speed: 15.1 thousand new tokens per minute, speed limit about 8.5 thousand",
    );
    expect(speedSaid({ ...t, limitLabel: null, learning: true })).toContain("learning");
    expect(speedSaid({ ...t, limitLabel: null })).toBe("Speed: 15.1k new tokens / min");
    expect(speedSaid({ ...t, perMin: null })).toContain("waiting");
  });

  test("a limit", () => {
    const f = sample.fiveHour;
    if (f === null) throw new Error("the sample has a 5-hour limit");
    expect(spoken(limitSaid(f))).toMatch(
      /^5-hour limit: 50% left, 7 points above the glide path, resets in 2 hours 50 minutes, runs out around \d\d:\d\d$/,
    );
  });

  test("the glide path chart", () => {
    const [five, week] = [sample.glide, sample.weekGlide];
    if (five === null || week === null) throw new Error("the sample has both charts");
    expect(spoken(glideSaid(five))).toMatch(
      /^Glide path of the 5-hour window from \d\d:\d\d to \d\d:\d\d\. 50% used, 7 points above/,
    );
    expect(glideSaid(week)).toContain("of the week from");
  });

  test("an agent's row", () => {
    const [first] = sample.agents;
    if (!first) throw new Error("the sample has agents");
    const r: AgentRow = {
      ...first,
      name: "api",
      space: "shop",
      model: "Opus 5.6",
      status: "blocked",
      doing: null,
      ask: null,
      hold: null,
      landing: false,
      reported: true,
      ctxPct: 42.4,
      speedPerMin: 1234,
      share: 0.38,
      shareLabel: "38%",
      costUsd: 1.5,
      linesAdded: 12,
      linesRemoved: null,
      cache: "4m",
    };
    const all = Object.values(COLUMNS_SAID).map((said) => said(r));
    expect(spoken(agentSaid(r, all))).toBe(
      "api, in shop, Opus 5.6. waiting for you. context 42% full, 1.2 thousand tokens per minute, 38% of this 5-hour window, $1.50, 12 lines added and 0 removed, cache 4 minutes.",
    );
    expect(spoken(COLUMNS_SAID.cache({ ...r, cache: "cold ≈ 3%" }) || "")).toBe(
      "cache cold, to go on costs about 3%",
    );
    expect(agentSaid({ ...r, space: "api", model: null }, [])).toBe("api. waiting for you.");
    expect(agentSaid({ ...r, status: "idle", landing: true }, [])).toContain("idle, landing.");
    expect(agentSaid({ ...r, reported: false }, [])).toContain("no numbers yet.");
    const doing = { text: "running tests", time: "2m", level: "idle" as const };
    expect(agentSaid({ ...r, doing }, [])).toBe("api, in shop, Opus 5.6. running tests, 2m.");
    const pr = { label: "PR 42, approved", level: "ok" as const, detail: "", url: null };
    expect(agentSaid({ ...r, doing, pr }, ["$1.50"])).toBe(
      "api, in shop, Opus 5.6. running tests, 2m. PR 42, approved. $1.50.",
    );
    const ask = "wants to edit hub.ts";
    expect(agentSaid({ ...r, ask }, [])).toBe("api, in shop, Opus 5.6. wants to edit hub.ts.");
  });

  test("a row says nothing for its dashes", () => {
    const [first] = sample.agents;
    if (!first) throw new Error("the sample has agents");
    const none: AgentRow = {
      ...first,
      ctxPct: null,
      speedPerMin: null,
      share: null,
      costUsd: null,
      linesAdded: null,
      linesRemoved: null,
      cache: null,
    };
    expect(listed(...Object.values(COLUMNS_SAID).map((said) => said(none)))).toBe("");
  });

  test("a warning", () => {
    expect(sample.lights.filter((l) => l.on).map(lightSaid)).toEqual([
      expect.stringMatching(/^Runs out early: The 5-hour limit runs out /),
      expect.stringMatching(/^Waiting for you: test-runner wants to run /),
    ]);
  });

  test("dates", () => {
    const lane = { id: "se", label: "Swedish", tip: "", marks: [] };
    expect(laneSaid(lane)).toBe("Swedish: nothing in the next four weeks");
    const mark = { index: 1, count: 1, dayOff: true, tip: "Fri 25 Dec: Juldagen" };
    expect(laneSaid({ ...lane, marks: [mark, { ...mark, tip: "Sat 26 Dec: Annandag" }] })).toBe(
      "Swedish: Fri 25 Dec: Juldagen. Sat 26 Dec: Annandag.",
    );
    const row = {
      date: "Tomorrow",
      name: "Juldagen",
      about: null,
      aside: "Swedish",
      today: false,
      dayOff: true,
      url: null,
      tip: "",
    };
    expect(dateSaid(row)).toBe("Tomorrow: Juldagen, Swedish.");
  });

  test("a line of the Logbook", () => {
    const row = {
      id: "x",
      name: "shop-api",
      note: "2 days ago",
      warn: "71% over 200k tokens",
      label: "19%",
      fraction: 0.4,
      tip: "1.2M new tokens",
      go: null,
    };
    expect(logSaid(row)).toBe("shop-api, 19%. 2 days ago, 71% over 200k tokens. 1.2M new tokens.");
    expect(logSaid({ ...row, note: null, warn: null })).toBe("shop-api, 19%. 1.2M new tokens.");
  });
});
