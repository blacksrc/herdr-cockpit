import { describe, expect, it } from "vitest";
import { MAX_TRIES, RESUME_WITHIN_SEC, RETRY_SEC } from "../src/core/hold.ts";
import {
  askDue,
  claimAsk,
  claimGoOn,
  endLanding,
  followLandings,
  FRESH_SEC,
  GO_ON_DELAY_SEC,
  goOnDue,
  goOnText,
  landBefore,
  landingOf,
  landText,
  noteAsked,
  parseLandings,
  serializeLandings,
  SETTLE_SEC,
  sharesLimit,
  STIR_SEC,
  type Landing,
  type Look,
  type LowLimit,
} from "../src/core/landing.ts";
import type { ForecastInput } from "../src/core/forecast.ts";
import { NO_LIMITS, type AccountLimits } from "../src/core/limits.ts";

/** Mon 28 Dec 2026, 12:00 UTC. */
const NOW = Date.UTC(2026, 11, 28, 12) / 1000;
const HOUR = 3600;
/** The 5-hour limit's reset, at 13:30. */
const RESET = NOW + 1.5 * HOUR;

const limits = (
  five: [usedPct: number, resetsAt: number | null] | null,
  seven: [usedPct: number, resetsAt: number | null] | null = null,
): AccountLimits => ({
  ...NO_LIMITS,
  fiveHour: five && { window: { usedPct: five[0], resetsAt: five[1] }, firstSeen: NOW },
  sevenDay: seven && { window: { usedPct: seven[0], resetsAt: seven[1] }, firstSeen: NOW },
});

const LOW: LowLimit = { kind: "five_hour", usedPct: 95, resetsAt: RESET };

const before = (
  known: AccountLimits,
  left: number,
  speed: ForecastInput["speed"] = { tokensPerPct: null },
) => landBefore({ now: NOW, limits: known, speed }, left);

describe("landBefore", () => {
  it("waits until no more than the set share is left", () => {
    expect(before(limits([94, RESET]), 5)).toBeNull();
    expect(before(limits([95, RESET]), 5)).toEqual(LOW);
    expect(before(limits([91, RESET]), 10)).toMatchObject({ usedPct: 91 });
  });

  it("leaves a limit alone that lasts until its reset, or is empty already", () => {
    // 95% used in 4 h 50 min: the rest takes 15 min, and the reset is 10 min off.
    expect(before(limits([95, NOW + 600]), 5)).toBeNull();
    expect(before(limits([100, RESET]), 5)).toBeNull();
  });

  it("says nothing without a limit, or without its reset", () => {
    expect(before(NO_LIMITS, 5)).toBeNull();
    expect(before(limits([96, null]), 5)).toBeNull();
    expect(before(limits([96, NOW - 1]), 5)).toBeNull();
  });

  it("goes by the forecast of the 5-hour limit, the last 30 minutes too", () => {
    // 20 minutes to go with 5% left: that lasts, unless 2% a minute go now.
    const soon = limits([95, NOW + 1200]);
    expect(before(soon, 5, { tokensPerPct: 1000, recentPerMin: 0 })).toBeNull();
    expect(before(soon, 5, { tokensPerPct: 1000, recentPerMin: 2000 })).toMatchObject({
      usedPct: 95,
    });
  });

  it("lands even minutes after the window opened, with that much used", () => {
    expect(before(limits([96, NOW + 4.95 * HOUR]), 5)).toMatchObject({ usedPct: 96 });
  });

  it("goes by the weekly limit first, at 1% left whatever the setting", () => {
    const friday = NOW + 4 * 24 * HOUR;
    expect(before(limits(null, [98, friday]), 10)).toBeNull();
    expect(before(limits([96, RESET], [99, friday]), 5)).toEqual({
      kind: "seven_day",
      usedPct: 99,
      resetsAt: friday,
    });
  });
});

const reading = (resetsAt: number | null) => ({
  fiveHour: { usedPct: 40, resetsAt },
  sevenDay: null,
});

describe("sharesLimit", () => {
  it("tells an agent of the same account by its limit's reset", () => {
    expect(sharesLimit(reading(RESET + 1), LOW)).toBe(true);
    expect(sharesLimit(reading(RESET + HOUR), LOW)).toBe(false);
  });

  it("leaves out one without such a limit, an API key's say", () => {
    expect(sharesLimit({ fiveHour: null, sevenDay: null }, LOW)).toBe(false);
    expect(sharesLimit(reading(null), LOW)).toBe(false);
    expect(sharesLimit(reading(RESET), { ...LOW, kind: "seven_day" })).toBe(false);
  });
});

describe("the messages", () => {
  it("ask an agent to finish, with when the limit resets", () => {
    expect(landText({ ...LOW, usedPct: 95.7 }, NOW, "24h")).toBe(
      "Automatic message from Cockpit: 95% of the 5-hour limit is used. It resets at 13:30. " +
        "Finish the step you are on, leave the files in a working state and start nothing new. " +
        "Then stop with a short note: what is done, and what comes next.",
    );
    expect(landText(LOW, NOW, "12h")).toMatch(/It resets at 1:30\s?pm\./i);
  });

  it("name the day of a reset further off, but not of one just past midnight", () => {
    const friday = { kind: "seven_day", usedPct: 99, resetsAt: NOW + 4 * 24 * HOUR } as const;
    expect(landText(friday, NOW, "24h")).toContain(
      "99% of the weekly limit is used. It resets on Fri 1 Jan at 12:00.",
    );
    const late = Date.UTC(2026, 11, 28, 22) / 1000;
    expect(landText({ ...LOW, resetsAt: late + 3 * HOUR }, late, "24h")).toContain(
      "It resets at 01:00.",
    );
  });

  it("stay one line, and never start like a command", () => {
    for (const text of [landText(LOW, NOW, "24h"), goOnText("five_hour"), goOnText(null)]) {
      expect(text).not.toContain("\n");
      expect(text).toMatch(/^Automatic message from Cockpit: /);
    }
    expect(goOnText("five_hour")).toContain("the 5-hour limit has reset");
  });
});

const asked = (over: Partial<Landing> = {}): Landing => ({
  session: "s1",
  kind: "five_hour",
  resetsAt: RESET,
  tried: NOW,
  tries: 0,
  asked: NOW,
  landed: null,
  over: false,
  ...over,
});

describe("asking an agent", () => {
  it("gives one that has just started some time first", () => {
    expect(askDue([], "s1", LOW, FRESH_SEC - 1, NOW)).toBe(false);
    expect(askDue([], "s1", LOW, FRESH_SEC, NOW)).toBe(true);
  });

  it("happens once per session and limit", () => {
    const claimed = claimAsk([], "s1", LOW, NOW);
    expect(claimed).toEqual([asked({ asked: null, tries: 1 })]);
    // Another window looks at the same moment.
    expect(claimAsk(claimed ?? [], "s1", LOW, NOW)).toBeNull();
    expect(claimAsk(claimed ?? [], "s2", LOW, NOW)).toHaveLength(2);
    const list = noteAsked(claimed ?? [], "s1", { ...LOW, resetsAt: RESET + 1 }, NOW + 3);
    expect(list).toEqual([asked({ asked: NOW + 3 })]);
    const later = NOW + RETRY_SEC + 60;
    expect(askDue(list, "s1", LOW, 9999, later)).toBe(false);
    expect(askDue([asked({ over: true })], "s1", LOW, 9999, later)).toBe(false);
  });

  it("is tried again a while after a message that didn't go in, but not for ever", () => {
    let list = claimAsk([], "s1", LOW, NOW) ?? [];
    expect(askDue(list, "s1", LOW, 9999, NOW + RETRY_SEC - 1)).toBe(false);
    for (let i = 1; i < MAX_TRIES; i++) list = claimAsk(list, "s1", LOW, NOW + i * RETRY_SEC) ?? [];
    expect(list).toHaveLength(1);
    expect(list[0]?.tries).toBe(MAX_TRIES);
    expect(askDue(list, "s1", LOW, 9999, NOW + 20 * RETRY_SEC)).toBe(false);
  });

  it("waits for the last landing to be over before the next limit's", () => {
    const next = { ...LOW, resetsAt: RESET + 5 * HOUR };
    expect(askDue([asked()], "s1", next, 9999, NOW)).toBe(false);
    expect(askDue([asked({ over: true })], "s1", next, 9999, NOW)).toBe(true);
    expect(askDue([asked({ session: "s2" })], "s1", next, 9999, NOW)).toBe(true);
  });
});

const look = (over: Partial<Look> = {}): Look => ({ quiet: true, sec: 60, held: false, ...over });
const follow = (l: Landing, seen: Look | null, now = NOW + 300) =>
  followLandings([l], () => seen, now);

describe("following a landing", () => {
  it("has landed once its turn is over for a few seconds", () => {
    expect(follow(asked(), look({ quiet: false, sec: 400 }))).toBeNull();
    expect(follow(asked(), look({ sec: SETTLE_SEC - 1 }))).toBeNull();
    expect(follow(asked(), look({ sec: 60 }))).toEqual([asked({ landed: NOW + 240 })]);
    // It can't have landed before it was asked.
    expect(follow(asked(), look({ sec: 900 }))?.[0]?.landed).toBe(NOW);
  });

  it("changes nothing for one that isn't open, wasn't asked or is over", () => {
    expect(follow(asked(), null)).toBeNull();
    expect(follow(asked({ asked: null }), look())).toBeNull();
    expect(follow(asked({ over: true }), look())).toBeNull();
    expect(follow(asked({ landed: NOW + 60 }), look())).toBeNull();
  });

  it("isn't a landing when the limit stopped it after all", () => {
    const held = look({ held: true });
    expect(follow(asked(), held)).toBeNull();
    expect(follow(asked({ landed: NOW + 60 }), held)).toEqual([asked()]);
  });

  it("is over when someone talks to it, but not for a flicker", () => {
    const landed = asked({ landed: NOW + 60 });
    expect(follow(landed, look({ quiet: false, sec: STIR_SEC - 1 }))).toBeNull();
    expect(follow(landed, look({ quiet: false, sec: STIR_SEC }))).toEqual([
      { ...landed, over: true },
    ]);
  });

  it("forgets landings long after their reset", () => {
    const late = RESET + RESUME_WITHIN_SEC;
    expect(follow(asked({ over: true }), null, late)).toBeNull();
    expect(follow(asked({ over: true }), null, late + 1)).toEqual([]);
  });
});

describe("going on after the reset", () => {
  const due = RESET + GO_ON_DELAY_SEC;

  it("comes a moment after the reset, and not when that's long past", () => {
    expect(goOnDue(asked(), due - 1)).toBe(false);
    expect(goOnDue(asked(), due)).toBe(true);
    expect(goOnDue(asked({ landed: NOW }), due)).toBe(true);
    expect(goOnDue(asked(), RESET + RESUME_WITHIN_SEC + 1)).toBe(false);
  });

  it("is only for one that was asked and isn't over", () => {
    expect(goOnDue(null, due)).toBe(false);
    expect(goOnDue(asked({ asked: null }), due)).toBe(false);
    expect(goOnDue(asked({ over: true }), due)).toBe(false);
  });

  it("is claimed by one window, tried again a while later, and then done", () => {
    const other = asked({ session: "s2" });
    const claimed = claimGoOn([asked(), other], "s1", due) ?? [];
    expect(claimed).toEqual([asked({ tried: due, tries: 1 }), other]);
    expect(claimGoOn(claimed, "s1", due + 1)).toBeNull();
    expect(claimGoOn(claimed, "s1", due + RETRY_SEC)?.[0]?.tries).toBe(2);
    const done = endLanding(claimed, "s1") ?? [];
    expect(landingOf(done, "s1")).toBeNull();
    expect(landingOf(done, "s2")).toEqual(other);
    expect(endLanding(done, "s1")).toBeNull();
    expect(claimGoOn(done, "s1", due + RETRY_SEC)).toBeNull();
  });
});

describe("landings.json", () => {
  it("reads back what it saved", () => {
    const list = [asked(), asked({ session: "s2", landed: NOW + 9, over: true, tries: 2 })];
    expect(parseLandings(serializeLandings(list))).toEqual(list);
  });

  it("starts empty without a file, or with one it can't read", () => {
    for (const text of [null, "", "{", "[]", '{"v":2,"landings":[]}', '{"v":1}'])
      expect(parseLandings(text)).toEqual([]);
  });

  it("leaves out entries that make no sense", () => {
    const text = JSON.stringify({
      v: 1,
      landings: [
        null,
        { session: "", kind: "five_hour", resetsAt: 1, tried: 1 },
        { session: "s1", kind: "monthly", resetsAt: 1, tried: 1 },
        { session: "s1", kind: "five_hour", resetsAt: "soon", tried: 1 },
        { session: "s1", kind: "five_hour", resetsAt: RESET, tried: NOW, asked: "yes" },
      ],
    });
    expect(parseLandings(text)).toEqual([asked({ asked: null })]);
  });
});
