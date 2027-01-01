import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, withValue, type CockpitConfig } from "../src/core/config.ts";
import { emptyHistory, type Counted } from "../src/core/history.ts";
import { mergeLimits } from "../src/core/limits.ts";
import { buildModel, type AgentLite, type ModelInput } from "../src/core/model.ts";
import type { CacheInfo, TapReading } from "../src/core/tap.ts";

// Friday 2026-11-27 12:00 UTC (the tests run with TZ=UTC).
const NOW = Date.UTC(2026, 10, 27, 12, 0, 0) / 1000;

function reading(over: Partial<TapReading> = {}): TapReading {
  return {
    sessionId: "s1",
    terminal: "t1",
    at: NOW - 20,
    transcriptPath: null,
    cwd: null,
    sessionName: null,
    modelId: "claude-opus-5-5",
    modelName: "Opus 5.5",
    effort: "max",
    fast: false,
    costUsd: 1,
    linesAdded: null,
    linesRemoved: null,
    apiMs: null,
    context: { usedPct: 64, size: 1_000_000, tokens: 640_000 },
    cache: { warm: true, expiresAt: NOW + 240, ttl: "5m", hitRatio: 0.9, again: null },
    // 2 hours into the window with 35% used: on pace (65 points last 3h43m; the reset is in 3h).
    fiveHour: { usedPct: 35, resetsAt: NOW + 3 * 3600 },
    // Day 3 of 7 with 68% used: runs out on Saturday, before Tuesday's reset.
    sevenDay: { usedPct: 68, resetsAt: NOW + 4 * 86_400 },
    spend: null,
    pr: null,
    ...over,
  };
}

const agent = (over: Partial<AgentLite> = {}): AgentLite => ({
  address: "t1",
  pane: "p1",
  status: "working",
  name: "api-refactor",
  space: "work",
  focused: true,
  ...over,
});

/** An agent that has worked for this long without a stop. */
const atWork = (workingSec: number, over: Partial<AgentLite> = {}): AgentLite =>
  agent({ activity: { perMin: null, ratePerMin: null, workingSec, waitingSec: 0 }, ...over });

const isStale = (one: AgentLite, over: Partial<ModelInput> = {}) =>
  lit(buildModel(input({ agents: [one], ...over }))).includes("stale");

const rows = (cache: TapReading["cache"]) =>
  buildModel(input({ readings: [reading({ cache })] })).agents[0];
const lit = (m: ReturnType<typeof buildModel>) => m.lights.filter((l) => l.on).map((l) => l.id);

function input(over: Partial<ModelInput> = {}, config: CockpitConfig = DEFAULT_CONFIG): ModelInput {
  const readings = over.readings ?? [reading()];
  return {
    now: NOW,
    config,
    readings,
    limits: mergeLimits(readings, NOW),
    speed: { perMin: 18_400, tokensPerPct: 1000, scaleMax: 40_000 },
    agents: [agent()],
    focusedTerminal: "t1",
    connected: true,
    ...over,
  };
}

describe("tape", () => {
  it("shows the speed against the speed limit", () => {
    const { tape } = buildModel(input());
    // 65 points left × 1000 tokens over 180 minutes ≈ 361 tokens/min: far slower than 18.4k.
    expect(tape.label).toBe("18.4k");
    expect(tape.fraction).toBeCloseTo(0.46);
    expect(tape.limitPerMin).toBeCloseTo(361.1, 0);
    expect(tape.level).toBe("crit");
    expect(tape.ticks).toEqual(["0", "10k", "20k", "30k", "40k"]);
    expect(tape.unit).toBe("new tokens / min");
  });

  it("is amber close to the limit and green under it", () => {
    const near = buildModel(input({ speed: { perMin: 330, tokensPerPct: 1000, scaleMax: 1000 } }));
    expect(near.tape.level).toBe("warn");
    const under = buildModel(input({ speed: { perMin: 100, tokensPerPct: 1000, scaleMax: 1000 } }));
    expect(under.tape.level).toBe("ok");
  });

  it("is still learning the limit without calibration", () => {
    const { tape } = buildModel(
      input({ speed: { perMin: 500, tokensPerPct: null, scaleMax: 1000 } }),
    );
    expect(tape).toMatchObject({ limitPerMin: null, learning: true, level: "ok" });
  });

  it("shows no speed limit when it's switched off", () => {
    const off = withValue(DEFAULT_CONFIG, "speed.limitLine", false);
    expect(buildModel(input({}, off)).tape).toMatchObject({ limitPerMin: null, learning: false });
  });

  it("moves only while something is going on", () => {
    const speed = { perMin: 500, tokensPerPct: null, scaleMax: 1000 };
    expect(buildModel(input({ speed: { ...speed, moves: true } })).tape.moves).toBe(true);
    expect(buildModel(input({ speed: { ...speed, moves: false } })).tape.moves).toBe(false);
    expect(buildModel(input({ speed })).tape.moves).toBe(false);
  });

  it("waits for transcript data", () => {
    const { tape } = buildModel(
      input({ speed: { perMin: null, tokensPerPct: null, scaleMax: 1000 } }),
    );
    expect(tape).toMatchObject({ label: "–", fraction: 0, level: "idle" });
  });
});

describe("fuel", () => {
  it("shows what's left with the reset and the pace", () => {
    const { fiveHour, sevenDay } = buildModel(input());
    expect(fiveHour).toMatchObject({
      title: "5-hour",
      value: "65% left",
      fraction: 0.65,
      level: "ok",
      reset: "resets in 3h",
      resetShort: "3h",
      note: null,
      ends: null,
    });
    expect(sevenDay).toMatchObject({
      value: "32% left",
      level: "warn",
      reset: "resets Tue",
      note: "runs out tomorrow around 22:00",
      noteLevel: "warn",
      ends: { text: "out Sat", level: "warn" },
    });
  });

  it("can show what's used instead", () => {
    const used = withValue(DEFAULT_CONFIG, "fuel.show", "used");
    expect(buildModel(input({}, used)).fiveHour).toMatchObject({
      value: "35% used",
      fraction: 0.35,
    });
  });

  it("goes red below the red threshold and is missing without limits", () => {
    const low = buildModel(
      input({ readings: [reading({ fiveHour: { usedPct: 90, resetsAt: NOW + 3600 } })] }),
    );
    expect(low.fiveHour?.level).toBe("crit");
    const none = buildModel(input({ readings: [reading({ fiveHour: null, sevenDay: null })] }));
    expect(none.fiveHour).toBeNull();
    expect(none.sevenDay).toBeNull();
  });

  it("says a used-up limit is that until it resets, not when it runs out", () => {
    const m = buildModel(
      input({ readings: [reading({ fiveHour: { usedPct: 100, resetsAt: NOW + 3600 } })] }),
    );
    expect(m.fiveHour).toMatchObject({
      value: "0% left",
      usedUp: true,
      note: "used up, back at 13:00",
      ends: { text: "back 13:00", level: "idle" },
      forecast: null,
    });
    expect(m.lights.find((l) => l.id === "pace")?.detail).not.toContain("5-hour");
  });

  it("shows a window that has reset as full, with a new window to come", () => {
    const m = buildModel(
      input({ readings: [reading({ fiveHour: { usedPct: 97, resetsAt: NOW - 60 } })] }),
    );
    expect(m.fiveHour).toMatchObject({ value: "100% left", reset: "new window", note: null });
  });
});

describe("context and agents", () => {
  it("follows the focused agent", () => {
    const m = buildModel(
      input({
        readings: [
          reading(),
          reading({
            sessionId: "s2",
            terminal: "t2",
            context: { usedPct: 91, size: 1, tokens: 1 },
          }),
        ],
        agents: [agent(), agent({ address: "t2", name: "fix-login", focused: false })],
      }),
    );
    expect(m.context).toEqual({ pct: 64, level: "ok", of: "api-refactor" });
    expect(m.agents.map((a) => [a.name, a.ctxPct, a.ctxLevel])).toEqual([
      ["api-refactor", 64, "ok"],
      ["fix-login", 91, "crit"],
    ]);
  });

  it("can follow the fullest agent instead", () => {
    const fullest = withValue(DEFAULT_CONFIG, "context.source", "highest");
    const m = buildModel(
      input(
        {
          readings: [
            reading(),
            reading({
              sessionId: "s2",
              terminal: "t2",
              context: { usedPct: 83, size: 1, tokens: 1 },
            }),
          ],
          agents: [agent(), agent({ address: "t2", name: "fix-login", focused: false })],
        },
        fullest,
      ),
    );
    expect(m.context).toEqual({ pct: 83, level: "warn", of: "fix-login" });
  });

  it("says how long the prompt cache lasts", () => {
    const cache = (over: Partial<CacheInfo>) =>
      rows({ warm: true, expiresAt: NOW + 240, ttl: "5m", hitRatio: 1, again: null, ...over });
    expect(cache({})).toMatchObject({ cache: "4m", cacheLevel: "ok", coldIn: 240 });
    expect(cache({ expiresAt: NOW + 42 })).toMatchObject({ cache: "42s", cacheLevel: "warn" });
    // One that lasts an hour leaves more time.
    expect(cache({ ttl: "1h" })).toMatchObject({ cache: "4m", cacheLevel: "warn" });
    expect(cache({ expiresAt: NOW - 5 })).toMatchObject({ cache: "cold", coldIn: null });
    expect(cache({ warm: false, expiresAt: null, ttl: null })).toMatchObject({
      cache: "cold",
      cacheDetail:
        "Its prompt cache is cold: your next message reads the whole conversation again.",
    });
    expect(cache({ expiresAt: null })).toMatchObject({ cache: "warm", cacheDetail: null });
    expect(rows(null)).toMatchObject({ cache: null, cacheLevel: "idle", cacheDetail: null });
  });

  it("says what going on with a cold one costs", () => {
    // Writing 300k tokens for an hour costs $2.40 with Opus 5.5; a point of the limit takes $0.40.
    const speed = { perMin: 0, tokensPerPct: 1000, pricePerPct: 400, scaleMax: 1000 };
    const cache = (over: Partial<CacheInfo>, model = "claude-opus-5-5") =>
      buildModel(
        input({
          readings: [
            reading({
              modelId: model,
              cache: {
                warm: true,
                expiresAt: NOW - 1,
                ttl: "1h",
                hitRatio: 1,
                again: 300_000,
                ...over,
              },
            }),
          ],
          speed,
        }),
      ).agents[0];
    expect(cache({})).toMatchObject({
      cache: "cold ≈ 6%",
      coldCost: "6%",
      cacheDetail:
        "Its prompt cache is cold: your next message costs about 6% of your 5-hour limit, because it reads the whole conversation again.",
    });
    // For 5 minutes it costs less, and so does a smaller model.
    expect(cache({ ttl: "5m" })?.cache).toBe("cold ≈ 4%");
    expect(cache({}, "claude-sonnet-5-5")?.cache).toBe("cold ≈ 3%");
    expect(cache({ expiresAt: NOW + 2400 })).toMatchObject({
      cache: "40m",
      cacheDetail:
        "Its prompt cache stays warm for 40m. After that, your next message costs about 6% of your 5-hour limit, because it reads the whole conversation again.",
    });
    // Next to nothing isn't worth a number, nor a warning.
    expect(cache({ again: 20_000 })?.cache).toBe("cold");
    expect(cache({ again: 20_000, expiresAt: NOW + 60 })?.cacheLevel).toBe("ok");
    expect(cache({ again: 300_000, expiresAt: NOW + 60 })?.cacheLevel).toBe("warn");
  });

  it("takes the header from the focused agent", () => {
    const { models, ...header } = buildModel(input()).header;
    expect(header).toEqual({
      model: "Opus 5.5",
      effort: "max",
      updated: "20s ago",
      target: {
        terminal: "t1",
        name: "api-refactor",
        status: "working",
        effort: "max",
      },
    });
    const own = models.flatMap((f) => f.versions.filter((v) => v.current).map((v) => v.label));
    expect(own).toEqual(["5.5"]);
  });
});

describe("agent order", () => {
  it("lists the focused agent first, then working ones, then idle ones, in Herdr's order within each", () => {
    const m = buildModel(
      input({
        agents: [
          agent({ address: "a", name: "idle one", status: "idle", focused: false }),
          agent({ address: "b", name: "worker", status: "working", focused: false }),
          agent({ address: "c", name: "idle two", status: "idle", focused: false }),
          agent({ address: "d", name: "here", status: "idle", focused: true }),
          agent({ address: "e", name: "waiting", status: "blocked", focused: false }),
        ],
        focusedTerminal: "d",
      }),
    );
    expect(m.agents.map((a) => a.name)).toEqual([
      "here",
      "worker",
      "waiting",
      "idle one",
      "idle two",
    ]);
  });

  it("puts who waits for you on top, the longest first, but not for a question you answer at once", () => {
    const waits = (address: string, waitingSec: number) =>
      agent({
        address,
        name: address,
        status: "blocked",
        focused: false,
        activity: { perMin: 0, ratePerMin: 0, workingSec: 0, waitingSec },
      });
    const here = agent({ address: "here", name: "here", focused: true });
    const agents = [waits("new", 1), here, waits("short", 20), waits("long", 300)];
    const m = buildModel(input({ agents, focusedTerminal: "here" }));
    expect(m.agents.map((a) => a.name)).toEqual(["long", "short", "here", "new"]);
  });
});

describe("warnings", () => {
  it("warns when a limit runs out before its reset", () => {
    const m = buildModel(input());
    expect(lit(m)).toEqual(["pace"]);
    expect(m.lights.find((l) => l.id === "pace")?.detail).toBe(
      "The weekly limit runs out tomorrow around 22:00, 3 days before its reset, if you go on like this.",
    );
  });

  it("warns about a full context, a cache going cold, fast mode and one that stopped reporting", () => {
    const m = buildModel(
      input({
        readings: [
          reading({
            context: { usedPct: 85, size: 1, tokens: 1 },
            cache: { warm: true, expiresAt: NOW + 30, ttl: "5m", hitRatio: 1, again: null },
            fast: true,
            sevenDay: null,
          }),
        ],
        agents: [
          agent({ status: "done" }),
          atWork(600, { address: "t9", name: "docs", focused: false }),
        ],
      }),
    );
    expect(lit(m)).toEqual(["context", "cache", "fast", "stale"]);
    expect(m.lights.find((l) => l.id === "stale")?.detail).toContain(
      "docs has worked for 10 minutes without reporting.",
    );
  });

  it("names the price of a cache going cold, where you'd go on", () => {
    const soon = (sec: number) => ({
      warm: true,
      expiresAt: NOW + sec,
      ttl: "1h",
      hitRatio: 1,
      again: 300_000,
    });
    const light = (agents: AgentLite[]) =>
      buildModel(
        input({
          readings: [
            reading({ cache: soon(200) }),
            reading({ sessionId: "s2", terminal: "t2", cache: soon(100) }),
          ],
          agents,
          speed: { perMin: 0, tokensPerPct: 1000, pricePerPct: 400, scaleMax: 1000 },
        }),
      ).lights.find((l) => l.id === "cache");
    const other = (over: Partial<AgentLite>) =>
      agent({ address: "t2", pane: "p2", name: "docs", focused: false, ...over });
    expect(light([agent({ status: "done" }), other({ status: "done" })])).toMatchObject({
      on: true,
      name: "Cache going cold ≈ 6%",
      word: "cache going cold ≈ 6%",
      detail:
        "api-refactor: its prompt cache stays warm for 3m. After that, your next message costs about 6% of your 5-hour limit, because it reads the whole conversation again.",
      action: { kind: "focus", pane: "p1" },
    });
    // One that waits for you, and goes cold sooner.
    expect(light([agent({ status: "done" }), other({ status: "blocked" })])).toMatchObject({
      action: { kind: "focus", pane: "p2" },
    });
    // At work, or stopped at a limit, there's nothing to do about it.
    expect(light([agent(), other({ status: "done" })])?.on).toBe(false);
    const hold = { resetsAt: NOW + 3600, kind: "five_hour" };
    expect(light([agent({ status: "done", hold }), other({ status: "done" })])?.on).toBe(false);
  });

  it("calls an agent stale only when it works on for 10 minutes without reporting", () => {
    // One Cockpit has never heard of.
    const unheard = atWork(3600, { address: "t9" });
    expect(isStale(unheard)).toBe(true);
    expect(isStale(atWork(599, { address: "t9" }))).toBe(false);
    expect(isStale(unheard, { connected: false })).toBe(false);
    expect(isStale(unheard, { connectedAt: NOW - 30 })).toBe(false);
    expect(isStale(unheard, { connectedAt: NOW - 600 })).toBe(true);
    // One that reported an hour ago: back at work, in the middle of a long step, or cut off.
    const readings = [reading({ at: NOW - 3600 })];
    const step = (ago: number) => ({ t: NOW - ago, text: "running make", plain: "running" });
    expect(isStale(atWork(20, { action: step(5) }), { readings })).toBe(false);
    expect(isStale(atWork(3600, { action: step(3595) }), { readings })).toBe(false);
    expect(isStale(atWork(3600, { action: null }), { readings })).toBe(false);
    expect(isStale(atWork(3600, { action: step(5) }), { readings })).toBe(true);
    expect(isStale(atWork(3600, { action: step(5), status: "idle" }), { readings })).toBe(false);
  });

  it("leaves out the lights that are switched off", () => {
    let cfg = withValue(DEFAULT_CONFIG, "lights.pace", false);
    cfg = withValue(cfg, "lights.stale", false);
    expect(buildModel(input({}, cfg)).lights.map((l) => l.id)).toEqual([
      "context",
      "cache",
      "fast",
      "runaway",
      "wait",
      "hold",
    ]);
  });
});

describe("speed unit", () => {
  const speed = { perMin: 3000, tokensPerPct: 10_000, scaleMax: 25_000 };

  it("shows the share of the 5-hour limit burned per hour", () => {
    const cfg = withValue(DEFAULT_CONFIG, "speed.unit", "pctPerHour");
    const t = buildModel(input({ speed }, cfg)).tape;
    // 3000 tokens a minute at 10k a point: 18 points an hour.
    expect(t).toMatchObject({
      label: "18%",
      shortUnit: "/h",
      unit: "of the 5-hour limit per hour",
    });
    // 65 points left over 3 hours: about 22 points an hour.
    expect(t.limitLabel).toBe("22%/h");
    expect(t.ticks[t.ticks.length - 1]).toBe(`${t.scaleMax}%`);
  });

  it("stays in tokens until the speed limit is learned", () => {
    const cfg = withValue(DEFAULT_CONFIG, "speed.unit", "pctPerHour");
    const t = buildModel(input({ speed: { ...speed, tokensPerPct: null } }, cfg)).tape;
    expect(t).toMatchObject({ label: "3k", shortUnit: "/min" });
    expect(t.why).toMatch(/shows as a share of the 5-hour limit once the speed limit is learned/);
  });
});

describe("glide slope", () => {
  it("marks the 5-hour gauge against its glide path", () => {
    // Two hours into the window, the path is at 40%: 35% used is on it, 50% above.
    expect(buildModel(input()).fiveHour?.glide).toMatchObject({ mark: "on", symbol: "◆" });
    const fast = buildModel(
      input({ readings: [reading({ fiveHour: { usedPct: 50, resetsAt: NOW + 3 * 3600 } })] }),
    );
    expect(fast.fiveHour?.glide).toMatchObject({
      mark: "above",
      label: "▲ 10 pts above",
      level: "warn",
    });
    expect(fast.sevenDay?.glide).toBeNull();
  });

  it("charts the window: real use, the projection, and the times at both ends", () => {
    const opened = NOW - 2 * 3600;
    const m = buildModel(
      input({
        speed: { perMin: 3000, tokensPerPct: 10_000, scaleMax: 25_000 },
        curve: {
          points: [
            { t: opened, tokens: 0 },
            { t: NOW, tokens: 350_000 },
          ],
          fromStart: true,
        },
      }),
    );
    expect(m.glide).toMatchObject({
      opened,
      resetsAt: NOW + 3 * 3600,
      usedPct: 35,
      openedLabel: "10:00",
      resetLabel: "15:00",
    });
    expect(m.glide?.curve.map((p) => p.pct)).toEqual([0, 35]);
    // 3h37m of range is longer than the 3h left: it reaches the reset partway up.
    expect(m.glide?.projection?.t).toBe(NOW + 3 * 3600);
    expect(m.glide?.projectionLevel).toBe("ok");
  });
});

const busy = (over: Partial<AgentLite["activity"]> = {}) =>
  agent({
    activity: { perMin: 25_000, ratePerMin: 25_000, workingSec: 20 * 60, waitingSec: 0, ...over },
  });
const waitingAgent = (sec: number) =>
  agent({
    status: "blocked",
    activity: { perMin: 0, ratePerMin: 0, workingSec: 0, waitingSec: sec },
  });

describe("runaway, waiting and the status page", () => {
  it("warns about an agent over the speed limit for long enough, and jumps to it", () => {
    const m = buildModel(input({ agents: [busy()] }));
    const light = m.lights.find((l) => l.id === "runaway");
    expect(light).toMatchObject({ on: true, action: { kind: "focus", pane: "p1" } });
    expect(light?.detail).toContain("api-refactor has burned 25k tokens a minute for 15 min");
  });

  it("needs the whole stretch of non-stop work, and a rate over the threshold", () => {
    expect(lit(buildModel(input({ agents: [busy({ workingSec: 5 * 60 })] })))).not.toContain(
      "runaway",
    );
    const fixed = withValue(DEFAULT_CONFIG, "runaway.over", "50k");
    expect(lit(buildModel(input({ agents: [busy()] }, fixed)))).not.toContain("runaway");
  });

  it("warns about an agent that has waited for you long enough, and counts them", () => {
    const m = buildModel(input({ agents: [waitingAgent(150)] }));
    expect(m.lights.find((l) => l.id === "wait")).toMatchObject({
      on: true,
      name: "Waiting for you",
      word: "needs you",
      detail: "api-refactor has waited for you for 3m.",
      action: { kind: "waiting" },
    });
    expect(lit(buildModel(input({ agents: [waitingAgent(60)] })))).not.toContain("wait");
    const two = [waitingAgent(150), { ...waitingAgent(200), address: "t2", pane: "p2" }];
    expect(buildModel(input({ agents: two })).lights.find((l) => l.id === "wait")).toMatchObject({
      name: "2 waiting for you",
      word: "2 need you",
      action: { kind: "waiting" },
    });
  });

  it("warns about trouble on the status page, and opens it", () => {
    const on = withValue(DEFAULT_CONFIG, "lights.status", true);
    const m = buildModel(
      input(
        {
          service: {
            status: { level: "minor", summary: "Claude Code: degraded performance", problems: [] },
            error: false,
          },
        },
        on,
      ),
    );
    expect(m.lights.find((l) => l.id === "status")).toMatchObject({
      on: true,
      level: "warn",
      detail: "Claude Code: degraded performance",
      action: { kind: "open", url: "https://status.claude.com" },
    });
    const waiting = buildModel(input({ service: { status: null, error: false } }, on));
    expect(waiting.lights.find((l) => l.id === "status")).toMatchObject({
      on: false,
      detail: "Reading status.claude.com…",
    });
    expect(buildModel(input()).lights.map((l) => l.id)).not.toContain("status");
  });
});

describe("stopped at a limit, and Resume at reset", () => {
  // NOW is 12:00 UTC; the 5-hour limit resets at 13:40.
  const hit = { resetsAt: NOW + 100 * 60, kind: "five_hour" };
  const held = (over: Partial<AgentLite> = {}) =>
    agent({ status: "done", focused: false, hold: hit, ...over });

  it("warns about an agent a limit stopped, with when it goes on", () => {
    const m = buildModel(input({ agents: [held()] }));
    expect(m.lights.find((l) => l.id === "hold")).toMatchObject({
      on: true,
      level: "warn",
      name: "Stopped at the limit",
      word: "back 13:40",
      detail:
        'api-refactor stopped at the 5-hour limit, which resets at 13:40. If it hasn\'t carried on by itself 5 minutes after, Cockpit types "continue" into it.',
      action: { kind: "focus", pane: "p1" },
    });
    expect(m.agents[0]?.hold).toEqual({
      until: hit.resetsAt,
      auto: true,
      limit: "5-hour",
      landed: false,
      label: "resumes 13:40",
    });
  });

  it("says held, not resumes, for an agent asking you something: Cockpit won't type there", () => {
    const m = buildModel(input({ agents: [held({ status: "blocked" })] }));
    expect(m.agents[0]?.hold?.label).toBe("held till 13:40");
    expect(m.lights.find((l) => l.id === "hold")?.detail).toContain(
      "Cockpit doesn't type into an agent asking you something.",
    );
  });

  it("says when Resume at reset is off", () => {
    const off = withValue(DEFAULT_CONFIG, "resume.auto", false);
    const m = buildModel(input({ agents: [held()] }, off));
    expect(m.lights.find((l) => l.id === "hold")?.detail).toContain("Resume at reset is off.");
    expect(m.agents[0]?.hold?.label).toBe("held till 13:40");
  });

  it("names the soonest of several, and a weekly limit's day", () => {
    const weekly = { resetsAt: NOW + 2 * 86_400, kind: "seven_day" };
    const m = buildModel(
      input({
        agents: [
          held({ address: "t2", pane: "p2", name: "docs", hold: weekly }),
          held({ address: "t1", pane: "p1" }),
        ],
      }),
    );
    const light = m.lights.find((l) => l.id === "hold");
    expect(light).toMatchObject({ word: "back 13:40", action: { kind: "focus", pane: "p1" } });
    expect(light?.detail).toContain("docs stopped at the weekly limit, which resets Sun 12:00.");
    expect(light?.detail).toContain(
      'If one hasn\'t carried on by itself 5 minutes after, Cockpit types "continue" into it.',
    );
  });

  it("is off with no agent held, and says when the reset has passed", () => {
    expect(lit(buildModel(input()))).not.toContain("hold");
    const passed = buildModel(input({ now: NOW + 101 * 60, agents: [held()] }));
    expect(passed.agents[0]?.hold?.label).toBe("resuming");
    const light = passed.lights.find((l) => l.id === "hold");
    expect(light?.detail).toContain("which has reset");
    expect(light?.word).toBe("goes on soon");
    const asking = input({ now: NOW + 101 * 60, agents: [held({ status: "blocked" })] });
    expect(buildModel(asking).lights.find((l) => l.id === "hold")?.word).toBe("can go on");
  });
});

const holdLight = (m: ReturnType<typeof buildModel>) => m.lights.find((l) => l.id === "hold");

describe("Soft landing", () => {
  // NOW is 12:00 UTC; the 5-hour limit resets at 13:40.
  const low = { resetsAt: NOW + 100 * 60, kind: "five_hour" };
  const landing = (over: Partial<AgentLite> = {}, landed = true) =>
    agent({ status: "done", focused: false, landing: { ...low, landed }, ...over });

  it("shows an agent asked to finish as landing, without a warning", () => {
    const m = buildModel(input({ agents: [landing({ status: "working" }, false)] }));
    expect(m.agents[0]).toMatchObject({
      landing: true,
      hold: null,
      doing: { text: "landing", level: "warn" },
    });
    expect(holdLight(m)?.on).toBe(false);
  });

  it("lets a question to you come first", () => {
    const m = buildModel(input({ agents: [landing({ status: "blocked" }, false)] }));
    expect(m.agents[0]).toMatchObject({ landing: false, doing: { text: "waiting for you" } });
  });

  it("shows a landed one with when it goes on, and warns", () => {
    const m = buildModel(input({ agents: [landing()] }));
    expect(m.agents[0]).toMatchObject({
      landing: false,
      hold: {
        until: low.resetsAt,
        limit: "5-hour",
        landed: true,
        auto: true,
        label: "landed, resumes 13:40",
      },
      doing: { text: "landed, resumes 13:40", level: "warn" },
    });
    expect(holdLight(m)).toMatchObject({
      on: true,
      name: "Stopped before the limit",
      word: "back 13:40",
      detail:
        "api-refactor landed before the 5-hour limit, which resets at 13:40. Cockpit tells it to go on then.",
      action: { kind: "focus", pane: "p1" },
    });
    const past = buildModel(input({ now: NOW + 101 * 60, agents: [landing()] }));
    expect(past.agents[0]?.hold?.label).toBe("resuming");
  });

  it("only says when the limit resets with Resume at reset off", () => {
    const off = withValue(DEFAULT_CONFIG, "resume.auto", false);
    const m = buildModel(input({ agents: [landing()] }, off));
    expect(m.agents[0]?.hold?.label).toBe("landed, resets 13:40");
    expect(holdLight(m)?.detail).toContain("Resume at reset is off.");
  });

  it("tells one that landed from one the limit stopped", () => {
    const stopped = agent({ address: "t2", pane: "p2", name: "docs", status: "done", hold: low });
    const m = buildModel(input({ agents: [landing(), stopped] }));
    expect(holdLight(m)?.detail).toBe(
      "api-refactor landed before the 5-hour limit, which resets at 13:40. " +
        "docs stopped at the 5-hour limit, which resets at 13:40. " +
        'If one hasn\'t carried on by itself 5 minutes after, Cockpit types "continue" into it. ' +
        "Cockpit tells the one that landed to go on then.",
    );
    // Stopped half-way through its landing: that's a stop.
    const both = buildModel(input({ agents: [landing({ hold: low }, false)] }));
    expect(both.agents[0]).toMatchObject({ landing: false, hold: { label: "resumes 13:40" } });
  });
});

const act = (text: string, ago: number) => ({ t: NOW - ago, text, plain: "editing a file" });
const doing = (over: Partial<AgentLite>, cfg: CockpitConfig = DEFAULT_CONFIG) =>
  buildModel(input({ agents: [agent(over)] }, cfg)).agents[0]?.doing;

describe("pull request", () => {
  const url = "https://github.com/dev/api/pull/42";
  const pr = { kind: "PR", number: 42, review: "changes_requested", url } as const;
  const of = (path: string | null, over: Partial<ModelInput> = {}) => {
    const readings = [reading({ pr }), reading({ sessionId: "s0", at: NOW - 900, pr: null })];
    const cfg = path === null ? DEFAULT_CONFIG : withValue(DEFAULT_CONFIG, path, false);
    return buildModel(input({ readings, ...over }, cfg)).agents[0]?.pr;
  };

  it("is that of the session that runs in the agent's terminal now", () => {
    expect(of(null)).toMatchObject({ label: "PR 42, changes requested", url });
    expect(of(null, { agents: [agent({ address: "t2" })] })).toBeNull();
    expect(of(null, { readings: [reading()] })).toBeNull();
  });

  it("can be turned off", () => {
    expect(of("agents.pr")).toBeNull();
    expect(of("agents.doing")).not.toBeNull();
  });
});

describe("now doing", () => {
  it("says what a working agent does, and for how long past a minute", () => {
    expect(doing({ action: act("editing hub.ts", 20) })).toEqual({
      text: "editing hub.ts",
      time: null,
      level: "idle",
    });
    expect(doing({ action: act("run the test suite", 130) })).toMatchObject({
      text: "run the test suite",
      time: "2m",
    });
    expect(doing({ action: null })?.text).toBe("working");
  });

  it("doesn't count a wait for you in how long a step has run", () => {
    // Asked for approval 12 minutes ago, approved a minute ago.
    const activity = { perMin: 0, ratePerMin: 0, workingSec: 70, waitingSec: 0 };
    expect(doing({ action: act("running pnpm test", 12 * 60), activity })).toMatchObject({
      text: "running pnpm test",
      time: "1m",
    });
  });

  it("says an agent waits for you, finished, or idles", () => {
    const activity = { perMin: 0, ratePerMin: 0, workingSec: 0, waitingSec: 200 };
    expect(doing({ status: "blocked", activity })).toEqual({
      text: "waiting for you",
      time: "3m",
      level: "warn",
    });
    expect(doing({ status: "done", action: act("writing a reply", 240) })?.text).toBe(
      "finished 4m ago",
    );
    expect(doing({ status: "idle", action: act("writing a reply", 2 * 3600) })?.text).toBe(
      "idle for 2h",
    );
  });

  it("says what a waiting agent wants, in its row and its light", () => {
    const ask = { text: "wants to edit hub.ts", plain: "wants to edit a file" };
    const waits = { ...waitingAgent(200), ask };
    expect(doing(waits)).toEqual({ text: "wants to edit hub.ts", time: "3m", level: "warn" });
    const m = buildModel(input({ agents: [waits] }));
    expect(m.lights.find((l) => l.id === "wait")?.detail).toBe(
      "api-refactor wants to edit hub.ts, and has waited for you for 3m.",
    );
    const privacy = withValue(DEFAULT_CONFIG, "display.privacy", true);
    expect(doing(waits, privacy)?.text).toBe("wants to edit a file");
    // It works again: what it wanted is history.
    expect(doing({ ...waits, status: "working", action: null })?.text).toBe("working");
  });

  it("shows a stop at a limit first", () => {
    const hold = { resetsAt: NOW + 600, kind: "five_hour" };
    expect(doing({ status: "done", hold, action: act("writing a reply", 60) })).toEqual({
      text: "resumes 12:10",
      time: null,
      level: "warn",
    });
  });

  it("leaves names out in privacy mode, and the line out when it's off", () => {
    const privacy = withValue(DEFAULT_CONFIG, "display.privacy", true);
    expect(doing({ action: act("editing hub.ts", 5) }, privacy)?.text).toBe("editing a file");
    const off = withValue(DEFAULT_CONFIG, "agents.doing", false);
    expect(doing({ action: act("editing hub.ts", 5) }, off)).toBeNull();
  });
});

describe("usual window", () => {
  // Usually 1% every 5 minutes; this window is 2 hours in with 35% used.
  const points: Array<[number, number]> = [];
  for (let m = 0; m <= 300; m += 5) points.push([m, m / 5]);
  const usual = { points, count: 9 };

  it("draws your usual window faintly and says how this one compares", () => {
    const g = buildModel(input({ usual })).glide;
    const opened = NOW - 2 * 3600;
    expect(g?.ghost?.[0]).toEqual({ t: opened, pct: 0 });
    expect(g?.ghost?.at(-1)).toEqual({ t: opened + 300 * 60, pct: 60 });
    expect(g?.usual).toEqual({
      text: "faster than usual",
      detail:
        "The faint line is your usual 5-hour window: the median of the last 9 windows Cockpit saw. By this point you usually use 24%; this window, 35% (11 points more).",
    });
  });

  it("calls a few points either way as usual, and fewer slower", () => {
    const near = reading({ fiveHour: { usedPct: 27, resetsAt: NOW + 3 * 3600 } });
    expect(buildModel(input({ usual, readings: [near] })).glide?.usual?.text).toBe("as usual");
    const low = reading({ fiveHour: { usedPct: 10, resetsAt: NOW + 3 * 3600 } });
    expect(buildModel(input({ usual, readings: [low] })).glide?.usual?.text).toBe(
      "slower than usual",
    );
  });

  it("is left out before enough windows were seen, or with the setting off", () => {
    expect(buildModel(input()).glide).toMatchObject({ ghost: null, usual: null });
    const off = withValue(DEFAULT_CONFIG, "panel.ghost", false);
    expect(buildModel(input({ usual }, off)).glide?.ghost).toBeNull();
  });
});

describe("weekly glide path", () => {
  // The week opened Tuesday 12:00 and resets next Tuesday 12:00; 68% used by Friday noon.
  const opened = NOW - 3 * 86_400;
  const resetsAt = NOW + 4 * 86_400;
  const week = (samples: Array<[number, number]>, at = resetsAt) => [{ resetsAt: at, samples }];

  it("charts the week against its glide path, with where the average pace takes it", () => {
    const g = buildModel(input()).weekGlide;
    expect(g).toMatchObject({ span: "sevenDay", opened, resetsAt, usedPct: 68, ghost: null });
    // 3 days of 7 is 43% of the way: 25 points above.
    expect(g?.glide).toMatchObject({ mark: "above", label: "▲ 25 pts above", level: "crit" });
    // 68 points in 3 days: the rest is gone 34 hours later, before the reset.
    expect(g?.projection).toEqual({ t: NOW + 34 * 3600, pct: 100 });
    expect(g?.projectionLevel).toBe("crit");
    expect(g?.openedLabel).toBe("Tue 12:00");
    expect(g?.resetLabel).toBe("Tue 12:00");
  });

  it("splits the week into days at midnight, today's marked", () => {
    const days = buildModel(input()).weekGlide?.days ?? [];
    expect(days.map((d) => d.label)).toEqual([
      "Tue",
      "Wed",
      "Thu",
      "Fri",
      "Sat",
      "Sun",
      "Mon",
      "Tue",
    ]);
    expect(days[0]).toMatchObject({ from: opened, to: opened + 12 * 3600, today: false });
    expect(days.at(-1)).toMatchObject({ from: resetsAt - 12 * 3600, to: resetsAt });
    expect(days.filter((d) => d.today).map((d) => d.label)).toEqual(["Fri"]);
  });

  it("draws real use from what was recorded, up to now", () => {
    const weeks = week([
      [30, 0],
      [1440, 20],
      [4320, 68],
      [5000, 70],
    ]);
    const g = buildModel(input({ weeks })).weekGlide;
    expect(g?.curve).toEqual([
      { t: opened + 30 * 60, pct: 0 },
      { t: opened + 1440 * 60, pct: 20 },
      { t: opened + 4320 * 60, pct: 68 },
    ]);
    expect(g?.curveNote).toBeNull();
    // A reset reported a minute off is the same week.
    expect(buildModel(input({ weeks: week([[30, 0]], resetsAt + 60) })).weekGlide?.curve).toEqual([
      { t: opened + 30 * 60, pct: 0 },
    ]);
  });

  it("says when its line starts late, or hasn't started", () => {
    const late = buildModel(input({ weeks: week([[2880, 50]]) })).weekGlide;
    expect(late?.curveNote).toBe("Cockpit has drawn this week's use since Thu 12:00.");
    expect(buildModel(input()).weekGlide?.curveNote).toBe(
      "Cockpit draws this week's use from now on.",
    );
  });

  it("projects to the reset when the pace lasts the week", () => {
    const slow = reading({ sevenDay: { usedPct: 30, resetsAt } });
    const g = buildModel(input({ readings: [slow] })).weekGlide;
    // 30 points in 3 days: 40 more by the reset.
    expect(g?.projection?.t).toBe(resetsAt);
    expect(g?.projection?.pct).toBeCloseTo(70, 1);
    expect(g?.projectionLevel).toBe("ok");
    expect(g?.glide.mark).toBe("below");
  });

  it("is left out without the weekly limit, and the 5-hour chart has no days", () => {
    const none = reading({ sevenDay: null });
    expect(buildModel(input({ readings: [none] })).weekGlide).toBeNull();
    expect(buildModel(input()).glide).toMatchObject({ span: "fiveHour", days: null });
  });
});

/** An agent that used `windowTokens` of the 5-hour window. */
const sharer = (address: string, windowTokens: number) =>
  agent({
    address,
    pane: `p-${address}`,
    name: address,
    focused: false,
    activity: { perMin: null, ratePerMin: null, workingSec: 0, waitingSec: 0, windowTokens },
  });

/** Four agents' rows, from 40,000 tokens in the window so far; a point of the limit costs 1,000. */
const shares = (over: Partial<ModelInput> = {}, config: CockpitConfig = DEFAULT_CONFIG) =>
  buildModel(
    input(
      {
        agents: [sharer("a", 15_200), sharer("b", 24_000), sharer("c", 100), sharer("d", 0)],
        windowTokens: 40_000,
        ...over,
      },
      config,
    ),
  ).agents;

describe("5-hour share", () => {
  it("gives each agent its share of the window, and marks the biggest", () => {
    const list = shares();
    expect(list.map((r) => [r.name, r.shareLabel, r.shareTop])).toEqual([
      ["a", "38%", false],
      ["b", "60%", true],
      ["c", "<1%", false],
      ["d", "0%", false],
    ]);
    expect(list[0]?.share).toBeCloseTo(0.38, 5);
    expect(list[0]?.shareDetail).toBe(
      "a: 38% of the tokens used in this 5-hour window (15.2k of 40k), about 15 points of the limit.",
    );
    expect(list[2]?.shareDetail).toContain("under a point of the limit");
  });

  it("leaves out the points before the cost of a point is learned, and names in privacy mode", () => {
    const unknown = { perMin: null, tokensPerPct: null, scaleMax: 40_000 };
    expect(shares({ speed: unknown })[0]?.shareDetail).toBe(
      "a: 38% of the tokens used in this 5-hour window (15.2k of 40k).",
    );
    const privacy = withValue(DEFAULT_CONFIG, "display.privacy", true);
    expect(shares({}, privacy)[0]?.shareDetail).toMatch(/^Agent 1: 38%/);
  });

  it("shows a dash with no window, or nothing used in it", () => {
    for (const windowTokens of [null, 0]) {
      const r = shares({ windowTokens })[0];
      expect(r).toMatchObject({ share: null, shareLabel: "–", shareDetail: null, shareTop: false });
    }
  });

  it("sorts by share, biggest first", () => {
    const by = withValue(DEFAULT_CONFIG, "agents.sort", "share");
    expect(shares({}, by).map((r) => r.name)).toEqual(["b", "a", "c", "d"]);
  });
});

/** An agent at `rate` tokens a minute, on `modelId` at `effort`, with its own reading. */
function runner(address: string, rate: number, modelId: string, effort: string | null) {
  return {
    agent: agent({
      address,
      pane: `p-${address}`,
      name: address,
      focused: false,
      activity: { perMin: rate, ratePerMin: rate, workingSec: 600, waitingSec: 0 },
    }),
    reading: reading({ sessionId: `s-${address}`, terminal: address, modelId, effort }),
  };
}

/** The fuel saver, with the weekly limit running out (the default readings). */
function saverFor(
  list: Array<ReturnType<typeof runner>>,
  over: Partial<ModelInput> = {},
  config: CockpitConfig = DEFAULT_CONFIG,
) {
  return buildModel(
    input(
      { agents: list.map((x) => x.agent), readings: list.map((x) => x.reading), ...over },
      config,
    ),
  ).saver;
}

describe("fuel saver", () => {
  it("offers the busiest agent one model and one effort level down", () => {
    const s = saverFor([
      runner("a", 5000, "claude-opus-5-5", "max"),
      runner("b", 9000, "claude-sonnet-5-6", "high"),
    ]);
    expect(s).toMatchObject({
      limit: "weekly",
      key: `sevenDay:${NOW + 4 * 86_400}`,
      target: { terminal: "b", name: "b", effort: "high" },
      model: { value: "haiku", label: "Haiku", from: "Sonnet" },
      effort: { value: "medium", from: "high" },
    });
    expect(s?.why).toMatch(
      /^b uses the most right now \(9k tokens a minute\)\. The weekly limit runs out tomorrow around /,
    );
  });

  it("steps Fable down to Opus, and leaves out what can't go lower", () => {
    expect(saverFor([runner("a", 100, "claude-fable-5-2", "low")])).toMatchObject({
      model: { value: "opus", label: "Opus", from: "Fable" },
      effort: null,
    });
    expect(saverFor([runner("a", 100, "claude-haiku-5-5", "auto")])).toBeNull();
    // On the cheapest of both, the next agent is offered instead.
    const s = saverFor([
      runner("a", 9000, "claude-haiku-5-5", "low"),
      runner("b", 100, "claude-opus-5-5", null),
    ]);
    expect(s).toMatchObject({ target: { terminal: "b" }, effort: null });
    expect(s?.model?.value).toBe("sonnet");
  });

  it("goes by the 5-hour share when nothing is burning right now", () => {
    const idle = runner("a", 0, "claude-opus-5-5", "high");
    idle.agent.activity = {
      perMin: 0,
      ratePerMin: 0,
      workingSec: 0,
      waitingSec: 0,
      windowTokens: 300,
    };
    const s = saverFor([idle], { windowTokens: 1000 });
    expect(s?.why).toMatch(/^a used the most of this 5-hour window \(30%\)\./);
    expect(saverFor([runner("a", 0, "claude-opus-5-5", "high")])).toBeNull();
  });

  it("stays away while every limit lasts, once one is used up, or with the setting off", () => {
    const burner = runner("a", 9000, "claude-opus-5-5", "high");
    const calm = {
      ...burner,
      reading: { ...burner.reading, sevenDay: { usedPct: 20, resetsAt: NOW + 4 * 86_400 } },
    };
    expect(saverFor([calm])).toBeNull();
    const out = {
      ...burner,
      reading: { ...burner.reading, sevenDay: { usedPct: 100, resetsAt: NOW + 4 * 86_400 } },
    };
    expect(saverFor([out])).toBeNull();
    expect(saverFor([burner], {}, withValue(DEFAULT_CONFIG, "panel.saver", false))).toBeNull();
  });
});

describe("spare fuel", () => {
  // 60% of the 5-hour limit left, 20 minutes before it resets.
  const nearReset = reading({ fiveHour: { usedPct: 40, resetsAt: NOW + 20 * 60 } });
  const slow = { perMin: 100, tokensPerPct: 1000, scaleMax: 40_000 };

  it("nudges to use a limit that would go unused before its reset", () => {
    const m = buildModel(input({ readings: [nearReset], speed: slow }));
    expect(m.spare).toMatchObject({ id: "fiveHour", leftPct: 60, label: "spare 60%" });
    expect(m.spare?.detail).toBe(
      "60% of your 5-hour limit is left, and it resets in 20m. What's left doesn't carry over: a good time to start something big.",
    );
    expect(m.fiveHour).toMatchObject({
      spare: true,
      note: "60% to spare: use it before the reset",
      noteLevel: "ok",
    });
  });

  it("stays quiet when you use it up anyway", () => {
    // 18.4k a minute lately, at 1000 tokens a point: 60 points last a few minutes.
    const speed = { ...slow, recentPerMin: 18_400 };
    expect(buildModel(input({ readings: [nearReset], speed })).spare).toBeNull();
  });

  it("needs enough left, close enough to the reset, and the setting on", () => {
    const far = reading({ fiveHour: { usedPct: 40, resetsAt: NOW + 2 * 3600 } });
    expect(buildModel(input({ readings: [far], speed: slow })).spare).toBeNull();
    const little = reading({ fiveHour: { usedPct: 70, resetsAt: NOW + 20 * 60 } });
    expect(buildModel(input({ readings: [little], speed: slow })).spare).toBeNull();
    const off = withValue(DEFAULT_CONFIG, "fuel.spare", false);
    expect(buildModel(input({ readings: [nearReset], speed: slow }, off)).spare).toBeNull();
  });

  it("nudges for the 7-day limit within a day of its reset", () => {
    const week = reading({
      fiveHour: { usedPct: 10, resetsAt: NOW + 3 * 3600 },
      sevenDay: { usedPct: 50, resetsAt: NOW + 10 * 3600 },
    });
    const m = buildModel(input({ readings: [week], speed: slow }));
    expect(m.spare).toMatchObject({ id: "sevenDay", label: "spare 50%" });
    expect(m.sevenDay?.note).toBe("50% to spare: use it before the reset");
  });
});

describe("strip modes", () => {
  it("picks the instrument that matters most for a smart strip", () => {
    // 18.4k a minute against a 361-token limit: the speed.
    expect(buildModel(input()).smart).toBe("speed");
    let cfg = withValue(DEFAULT_CONFIG, "strip.speed", false);
    const low = input(
      { readings: [reading({ fiveHour: { usedPct: 70, resetsAt: NOW + 3 * 3600 } })] },
      cfg,
    );
    expect(buildModel(low).smart).toBe("fiveHour");
    cfg = withValue(cfg, "strip.fiveHour", false);
    expect(buildModel(input({}, cfg)).smart).toBe("sevenDay");
  });

  it("goes quiet while no agent works, when asked", () => {
    const quiet = withValue(DEFAULT_CONFIG, "strip.quiet", true);
    expect(buildModel(input({ agents: [agent({ status: "idle" })] }, quiet)).quiet).toBe(true);
    expect(buildModel(input({}, quiet)).quiet).toBe(false);
    expect(buildModel(input({ agents: [agent({ status: "idle" })] })).quiet).toBe(false);
  });
});

describe("agent list settings", () => {
  const three = [
    agent({
      address: "t1",
      name: "beta",
      focused: false,
      activity: { perMin: 100, ratePerMin: 0, workingSec: 0, waitingSec: 0 },
    }),
    agent({
      address: "t2",
      name: "alpha",
      focused: false,
      activity: { perMin: 900, ratePerMin: 0, workingSec: 0, waitingSec: 0 },
    }),
    agent({
      address: "t3",
      name: "gamma",
      focused: false,
      activity: { perMin: 400, ratePerMin: 0, workingSec: 0, waitingSec: 0 },
    }),
  ];
  const names = (sort: string) =>
    buildModel(
      input(
        { agents: three, focusedTerminal: null },
        withValue(DEFAULT_CONFIG, "agents.sort", sort),
      ),
    ).agents.map((r) => r.name);

  it("sorts by speed, by name, or keeps Herdr's order", () => {
    expect(names("speed")).toEqual(["alpha", "gamma", "beta"]);
    expect(names("name")).toEqual(["alpha", "beta", "gamma"]);
    expect(names("focus")).toEqual(["beta", "alpha", "gamma"]);
  });

  it("hides agent names and spaces in privacy mode", () => {
    const m = buildModel(
      input(
        { agents: three, focusedTerminal: null },
        withValue(DEFAULT_CONFIG, "display.privacy", true),
      ),
    );
    expect(m.agents.map((r) => [r.name, r.space])).toEqual([
      ["Agent 1", ""],
      ["Agent 2", ""],
      ["Agent 3", ""],
    ]);
  });
});

/** A day's totals: `m` thousand new tokens, mostly cache writes, and its cost if counted. */
function dayOf(m: number, costUsd: number | null = null) {
  return { input: m * 100, cacheCreate: m * 800, cacheRead: m * 9000, output: m * 100, costUsd };
}

describe("daily use", () => {
  const daily = {
    ...emptyHistory(NOW),
    days: {
      "2026-11-14": dayOf(400),
      "2026-11-25": dayOf(2000),
      "2026-11-26": dayOf(1000, 12.5),
      "2026-11-27": dayOf(600, 4.2),
    },
    since: NOW - 27 * 3600,
    scanned: true,
  };

  it("draws a bar a day for two weeks, today's last, with each day's numbers on hover", () => {
    const d = buildModel(input({ daily })).daily;
    expect(d?.bars).toHaveLength(14);
    expect(d?.bars.map((b) => b.label).join(" ")).toBe("14 15 16 17 18 19 20 21 22 23 24 25 26 27");
    expect(d?.bars.at(-1)).toMatchObject({ today: true, tokens: 600_000 });
    expect(d?.max).toBe(2_000_000);
    expect(d?.scanning).toBe(false);
    // Counting began on Thursday at 09:00, so only the rest of that day's cost is known.
    expect(d?.bars.at(-2)?.tip).toBe("Thu 26 Nov: 1M new tokens · $12.50 since 09:00");
    expect(d?.bars.at(-1)?.tip).toBe("Fri 27 Nov, today: 600k new tokens so far · $4.20");
    expect(d?.bars.at(-3)?.tip).toBe("Wed 25 Nov: 2M new tokens");
    expect(d?.bars[1]?.tip).toBe("Sun 15 Nov: nothing used");
  });

  it("gives the average of the days with use, and the cost counted so far", () => {
    const d = buildModel(input({ daily })).daily;
    expect(d?.label).toBe("avg 1M a day");
    expect(d?.detail).toContain("The average is of the 4 days with any use.");
    expect(d?.detail).toContain("counted since Thu 26 Nov, 09:00: $16.70 in all.");
  });

  it("counts the tokens the speedometer counts", () => {
    const all = withValue(DEFAULT_CONFIG, "speed.count", "all");
    expect(buildModel(input({ daily }, all)).daily?.bars.at(-1)?.tip).toContain("6M tokens so far");
    const output = withValue(DEFAULT_CONFIG, "speed.count", "output");
    expect(buildModel(input({ daily }, output)).daily?.bars.at(-1)?.tokens).toBe(60_000);
  });

  it("says when it's still reading, and stays away with nothing to show or switched off", () => {
    const first = buildModel(input({ daily: emptyHistory(NOW) })).daily;
    expect(first?.label).toBe("reading past days…");
    expect(first?.scanning).toBe(true);
    const none = { ...emptyHistory(NOW), scanned: true };
    expect(buildModel(input({ daily: none })).daily).toBeNull();
    expect(buildModel(input()).daily).toBeNull();
    const off = withValue(DEFAULT_CONFIG, "panel.days", false);
    expect(buildModel(input({ daily }, off)).daily).toBeNull();
  });
});

describe("the CO₂ page", () => {
  const one = { input: 0, cacheCreate: 0, cacheRead: 0, output: 100_000 };
  /** Three sessions' use today, 32.6 g each. */
  const daily: Counted = {
    ...emptyHistory(NOW),
    days: { "2026-11-27": { ...one, output: 300_000, costUsd: null } },
    first: "2026-11-27",
    sessions: { day: "2026-11-27", use: { s1: one, s2: one, elsewhere: one } },
    scanned: true,
  };
  const readings = [
    reading({ sessionId: "s1", terminal: "t1" }),
    reading({ sessionId: "s2", terminal: "t1", at: NOW - 3600 }),
    reading({ sessionId: "s3", terminal: "t2" }),
  ];
  const agents = [agent({ address: "t1", name: "api" }), agent({ address: "t2", name: "docs" })];
  const lines = (over: Partial<ModelInput>, cfg = DEFAULT_CONFIG) =>
    buildModel(input({ daily, readings, agents, ...over }, cfg)).co2.view?.agents.map(
      (a) => `${a.name}: ${a.value}`,
    );

  it("adds up every session an agent's terminal ran today", () => {
    expect(lines({})).toEqual(["api: 65 g", "Closed, or outside Herdr: 33 g"]);
    expect(lines({ agents: [] })).toEqual([]);
  });

  it("hides the agents' names when those are hidden", () => {
    const hidden = withValue(DEFAULT_CONFIG, "display.privacy", true);
    expect(lines({}, hidden)?.[0]).toBe("Agent 1: 65 g");
  });

  it("lists nobody by yesterday's use, just after midnight", () => {
    const late = { ...daily, sessions: { ...daily.sessions, day: "2026-11-26" } };
    expect(lines({ daily: late })).toEqual([]);
  });

  it("counts with the power grid picked, whether or not the daily chart is on", () => {
    let cfg = withValue(DEFAULT_CONFIG, "co2.grid", 210);
    cfg = withValue(cfg, "panel.days", false);
    expect(buildModel(input({ daily }, cfg)).co2.view?.today).toBe("60 g");
    expect(buildModel(input({ daily })).co2.view?.today).toBe("98 g");
  });

  it("waits while nothing has been counted yet", () => {
    expect(buildModel(input()).co2).toEqual({ state: "counting", view: null });
    expect(buildModel(input({ daily: emptyHistory(NOW) })).co2.state).toBe("counting");
  });
});
