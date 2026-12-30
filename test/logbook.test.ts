import { describe, expect, it } from "vitest";
import { transcriptAt, type Found } from "../src/core/counting.ts";
import {
  countFound,
  emptyLogbook,
  endLogbookPass,
  nothingSpent,
  OTHERS,
  parseLogbook,
  pruneLogbook,
  serializeLogbook,
  spentOn,
  type Conversation,
  type Logbook,
} from "../src/core/logbook.ts";
import { dayKey } from "../src/core/history.ts";
import type { UsageEvent } from "../src/core/transcript.ts";

// Friday 27 November 2026, 12:00 UTC (the tests run in UTC).
const NOW = Date.UTC(2026, 10, 27, 12) / 1000;
const DAY = 86_400;
const TODAY = "2026-11-27";

const PROJECTS = "/home/me/.claude/projects";
const SHOP = transcriptAt(`${PROJECTS}/-home-me-shop/s1.jsonl`);
const AGENT = transcriptAt(`${PROJECTS}/-home-me-shop/s1/subagents/agent-1.jsonl`);
const SITE = transcriptAt(`${PROJECTS}/-home-me-site/s2.jsonl`);

let made = 0;
function event(use: Partial<UsageEvent> = {}): UsageEvent {
  made += 1;
  const none = { input: 0, cacheCreate: 0, cacheRead: 0, output: 0, cacheHour: 0 };
  const model = "claude-opus-5-6";
  return { id: `m${made}`, t: NOW * 1000, model, sidechain: false, ...none, ...use };
}

const found = (events: UsageEvent[], more: Partial<Found> = {}): Found => ({
  events,
  dirs: ["/home/me/shop"],
  title: null,
  named: null,
  ...more,
});

/** What the first conversation used today. */
const today = (b: Logbook, session = "s1") => b.conversations[session]?.days[TODAY];

/** What one message weighs. */
function weightOf(use: Partial<UsageEvent>): number {
  const b = emptyLogbook();
  countFound(b, SHOP, found([event(use)]), 1, NOW, 0);
  return b.days[TODAY]?.["1"]?.[0] ?? 0;
}
const fresh = (model: string | null): number => weightOf({ model, input: 1000 });
const again = (model: string | null): number => weightOf({ model, cacheRead: 1000 });

describe("weights", () => {
  it("are what the tokens cost, in thousandths of a dollar", () => {
    // Opus 5.6: $4 per million, five times that for the answer.
    expect(weightOf({ input: 1000 })).toBeCloseTo(4);
    expect(weightOf({ output: 1000 })).toBeCloseTo(20);
    expect(weightOf({ cacheRead: 1000 })).toBeCloseTo(0.2);
    expect(weightOf({ cacheCreate: 1000 })).toBeCloseTo(5);
    expect(weightOf({ cacheCreate: 1000, cacheHour: 1000 })).toBeCloseTo(8);
    expect(weightOf({ cacheCreate: 1000, cacheHour: 400 })).toBeCloseTo(3 + 3.2);
  });

  it("follow each model's own price", () => {
    expect([fresh("claude-fable-5-2"), again("claude-fable-5-2")]).toEqual([8, 0.2]);
    expect([fresh("claude-fable-5-1"), again("claude-fable-5-1")]).toEqual([10, 0.25]);
    expect([fresh("claude-fable-5"), again("claude-fable-5")]).toEqual([10, 1]);
    expect([fresh("claude-opus-5-5"), again("claude-opus-5-5")]).toEqual([4, 0.2]);
    expect([fresh("claude-opus-4-8"), again("claude-opus-4-8")]).toEqual([5, 0.5]);
    expect(fresh("claude-opus-4-1-20250805")).toBe(15);
    expect([fresh("claude-sonnet-5-6"), again("claude-sonnet-5-6")]).toEqual([2, 0.1]);
    expect([fresh("claude-sonnet-5"), again("claude-sonnet-5")]).toEqual([2, 0.2]);
    expect(fresh("claude-sonnet-4-6")).toBe(3);
    expect(fresh("claude-haiku-5-5")).toBeCloseTo(0.1);
    expect(fresh("us.anthropic.claude-haiku-4-5-20251001-v1:0")).toBe(1);
    // One it doesn't know counts as the newest Opus; a version to come as the newest of its kind.
    expect(fresh("glm-5")).toBe(4);
    expect(fresh(null)).toBe(4);
    expect(fresh("claude-sonnet-7")).toBe(2);
  });
});

describe("countFound", () => {
  it("counts by project and by conversation, a subagent's with its session", () => {
    const b = emptyLogbook();
    countFound(b, SHOP, found([event({ input: 1000 })]), 1, NOW, 0);
    countFound(b, AGENT, found([event({ output: 100 })]), 1, NOW, 0);
    countFound(b, SITE, found([event({ input: 500 })], { dirs: ["/home/me/site"] }), 1, NOW, 0);
    expect(b.projects).toEqual({
      "-home-me-shop": { id: "1", dir: "/home/me/shop" },
      "-home-me-site": { id: "2", dir: "/home/me/site" },
    });
    expect(b.days).toEqual({ [TODAY]: { "1": [6, 1100], "2": [2, 500] } });
    expect(today(b)?.all).toBeCloseTo(6);
    expect(today(b, "s2")?.all).toBeCloseTo(2);
    expect(b.conversations.s1).toMatchObject({ project: "1", title: null, at: NOW });
  });

  it("knows a project's folder by its name, not where an agent went", () => {
    const b = emptyLogbook();
    countFound(b, SHOP, found([event({ input: 1 })], { dirs: ["/tmp"] }), 1, NOW, 0);
    expect(b.projects["-home-me-shop"]?.dir).toBeNull();
    const dirs = ["/tmp/x", "/home/me/shop", "/home/me-shop"];
    countFound(b, SHOP, found([event({ input: 1 })], { dirs }), 2, NOW, 0);
    expect(b.projects["-home-me-shop"]?.dir).toBe("/home/me/shop");
    // Claude Code cuts a long name and adds a hash.
    const long = `/home/me/${"a".repeat(230)}`;
    const cut = `${long.replaceAll("/", "-").slice(0, 200)}-1x2y3z`;
    const deep = transcriptAt(`${PROJECTS}/${cut}/s3.jsonl`);
    countFound(b, deep, found([event({ input: 1 })], { dirs: [long] }), 1, NOW, 0);
    expect(b.projects[cut]?.dir).toBe(long);
  });

  it("takes the person's title for a conversation before Claude Code's", () => {
    const b = emptyLogbook();
    const title = (more: Partial<Found>) => {
      countFound(b, SHOP, found([], more), 1, NOW, 0);
      return b.conversations.s1?.title;
    };
    expect(title({ title: "Fix the login" })).toBe("Fix the login");
    expect(title({ title: "Fix the login page" })).toBe("Fix the login page");
    expect(title({ named: "Login" })).toBe("Login");
    expect(title({ title: "Fix login and logout" })).toBe("Login");
    // Its name taken away again.
    expect(title({ named: "", title: "Fix login and logout" })).toBe("Fix login and logout");
    // Subagents have titles of their own.
    countFound(b, AGENT, found([], { title: "Search" }), 1, NOW, 0);
    expect(b.conversations.s1?.title).toBe("Fix login and logout");
  });

  it("tells when a conversation was last used, not when its title changed", () => {
    const b = emptyLogbook();
    const used = event({ input: 1, t: (NOW - 3 * DAY) * 1000 });
    countFound(b, SHOP, found([used], { title: "Old" }), 1, NOW, 0);
    expect(b.conversations.s1?.at).toBe(NOW - 3 * DAY);
    countFound(b, SHOP, found([], { title: "Older" }), 2, NOW, 0);
    expect(b.conversations.s1?.at).toBe(NOW - 3 * DAY);
    countFound(b, AGENT, found([event({ input: 1, t: (NOW - DAY) * 1000 })]), 1, NOW, 0);
    expect(b.conversations.s1?.at).toBe(NOW - DAY);
  });

  it("leaves out what's counted already, what's older than a month, and notes without tokens", () => {
    const b = emptyLogbook();
    const seen = new Set<string>();
    const one = event({ input: 1000 });
    countFound(b, SHOP, found([one, one]), 1, NOW, 0, seen);
    countFound(b, SITE, found([one]), 1, NOW, 0, seen);
    countFound(b, SHOP, found([event({ input: 9, t: (NOW - 40 * DAY) * 1000 })]), 2, NOW, 0, seen);
    countFound(b, SHOP, found([event({ model: "<synthetic>" })]), 3, NOW, 0, seen);
    expect(b.days).toEqual({ [TODAY]: { "1": [4, 1000] } });
    expect(b.files[SHOP.key]).toMatchObject({ at: 3, t: NOW - 40 * DAY, context: 9 });
  });
});

/** That many minutes from now, as a message has it. */
const at = (minutes: number): number => (NOW + minutes * 60) * 1000;
/** A message that keeps what it writes to the cache for an hour. */
const hour = (minutes: number, cacheCreate: number, cacheRead: number): UsageEvent =>
  event({ t: at(minutes), cacheCreate, cacheHour: cacheCreate, cacheRead, output: 10 });

describe("what makes a conversation dear", () => {
  it("counts what's used over 200k tokens, and reading the part over 100k again", () => {
    const b = emptyLogbook();
    const events = [
      event({ cacheRead: 90_000, output: 100, t: at(0) }),
      event({ cacheRead: 150_000, output: 100, t: at(1) }),
      event({ cacheRead: 240_000, output: 100, t: at(2) }),
    ];
    countFound(b, SHOP, found(events), 1, NOW, 0);
    const spent = today(b);
    // Reading 1,000 tokens again weighs 0.2, an answer of 100 tokens 2.
    expect(spent?.all).toBeCloseTo(96 + 6);
    expect(spent?.long).toBeCloseTo(10 + 28);
    expect(spent?.big).toBeCloseTo(48 + 2);
    expect(spent).toMatchObject({ cold: 0, breaks: 0 });
  });

  it("notices a conversation that went cold, across reads", () => {
    const b = emptyLogbook();
    countFound(b, SHOP, found([hour(0, 60_000, 0), hour(50, 1000, 60_000)]), 1, NOW, 0);
    expect(today(b)?.breaks).toBe(0);
    // An hour and ten minutes later all of it is written again.
    countFound(b, SHOP, found([hour(120, 62_000, 0)]), 2, NOW, 0);
    // What that weighs, less what reading it from the cache would have.
    const cold = 62 * 2 * 4 - 62 * 0.2;
    expect(today(b)?.breaks).toBe(1);
    expect(today(b)?.cold).toBeCloseTo(cold);
    // Long after, but only a little is new: it was still warm somewhere.
    countFound(b, SHOP, found([hour(300, 2000, 62_000)]), 3, NOW, 0);
    expect(today(b)?.breaks).toBe(1);
  });

  it("calls it cold after five minutes when nothing was kept for an hour", () => {
    const b = emptyLogbook();
    const events = [
      event({ t: at(0), cacheCreate: 60_000 }),
      event({ t: at(4), cacheCreate: 60_000 }),
      event({ t: at(10), cacheCreate: 60_000 }),
    ];
    countFound(b, SHOP, found(events), 1, NOW, 0);
    expect(today(b)?.breaks).toBe(1);
  });

  it("doesn't mind short conversations, a new start after /compact, or subagents", () => {
    const b = emptyLogbook();
    const events = [
      event({ t: at(0), cacheCreate: 40_000 }),
      event({ t: at(90), cacheCreate: 40_000 }),
      event({ t: at(100), cacheRead: 40_000, cacheCreate: 110_000 }),
      // Compacted before the break: little to write again.
      event({ t: at(300), cacheCreate: 30_000 }),
    ];
    countFound(b, SHOP, found(events), 1, NOW, 0);
    const agent = [
      event({ t: at(0), cacheCreate: 250_000 }),
      event({ t: at(90), cacheCreate: 250_000 }),
    ];
    countFound(b, AGENT, found(agent), 1, NOW, 0);
    expect(today(b)).toMatchObject({ breaks: 0, cold: 0, big: 0 });
  });
});

const talk = (used: number, all: number, project = "1"): Conversation => ({
  project,
  title: null,
  named: false,
  at: used,
  days: { [TODAY]: { ...nothingSpent(), all } },
});

/** A day with 23 projects, the first the smallest. */
const manyProjects = (): Logbook["days"][string] =>
  Object.fromEntries(Array.from({ length: 23 }, (_, i) => [String(i + 1), [i + 1, 10]]));

const longId = (i: number): string => String(i).padStart(12, "0");

describe("pruneLogbook", () => {
  it("keeps the days for good, and conversations for a month", () => {
    const b = emptyLogbook();
    b.projects = {
      a: { id: "1", dir: "/a" },
      b: { id: "2", dir: "/b" },
      gone: { id: "3", dir: "/gone" },
    };
    b.days = { "2025-01-05": { "2": [5, 100] }, [TODAY]: { "1": [1, 10] } };
    b.conversations = {
      now: { ...talk(NOW, 5), days: { "2026-10-01": nothingSpent(), [TODAY]: nothingSpent() } },
      old: talk(NOW - 40 * DAY, 9, "3"),
    };
    b.files = {
      old: { at: 1, last: [], from: 0, grew: NOW - 20 * DAY },
      new: { at: 1, last: [], from: 0, grew: NOW },
    };
    pruneLogbook(b, NOW);
    expect(b.days["2025-01-05"]).toEqual({ "2": [5, 100] });
    expect(Object.keys(b.conversations)).toEqual(["now"]);
    expect(Object.keys(b.conversations.now?.days ?? {})).toEqual([TODAY]);
    // A project goes with the last of its days and conversations.
    expect(Object.keys(b.projects)).toEqual(["a", "b"]);
    expect(Object.keys(b.files)).toEqual(["new"]);
  });

  it("drops the smallest of more than 400 conversations, but none of today's", () => {
    const b = emptyLogbook();
    b.projects.a = { id: "1", dir: "/a" };
    for (let i = 0; i < 450; i++) b.conversations[`s${i}`] = talk(NOW - 2 * DAY, i + 1);
    b.conversations.tiny = talk(NOW, 0.1);
    pruneLogbook(b, NOW);
    expect(Object.keys(b.conversations)).toHaveLength(400);
    expect(b.conversations.tiny).toBeDefined();
    expect(b.conversations.s50).toBeUndefined();
    expect(b.conversations.s51).toBeDefined();
  });

  it("adds up the small projects of a day with more than 20, once it's over", () => {
    const b = emptyLogbook();
    for (let i = 1; i <= 23; i++) b.projects[`p${i}`] = { id: String(i), dir: null };
    b.days = { "2026-11-26": manyProjects(), [TODAY]: manyProjects() };
    pruneLogbook(b, NOW);
    pruneLogbook(b, NOW);
    const over = b.days["2026-11-26"] ?? {};
    expect(over[OTHERS]).toEqual([1 + 2 + 3, 30]);
    expect(Object.keys(over)).toHaveLength(21);
    expect(Object.keys(b.days[TODAY] ?? {})).toHaveLength(23);
  });

  it("stays under the 1 MiB Herdr reads, however much there is", () => {
    const b = emptyLogbook();
    for (let i = 1; i <= 20; i++) b.projects[`p${i}`] = { id: String(i), dir: `/home/me/p${i}` };
    for (let i = 0; i < 1500; i++) {
      const day = dayKey(NOW - i * DAY);
      b.days[day] = Object.fromEntries(
        Object.keys(b.projects).map((_, p) => [String(p + 1), [123_456.7, 12_345_678]]),
      );
    }
    for (let i = 0; i < 1000; i++) {
      const c = talk(NOW, 123_456.7);
      const title = "A title as long as Claude Code's are, or a bit longer";
      b.conversations[`${longId(i)}-aaaa-bbbb-cccc`] = { ...c, title, at: NOW - 3 * DAY };
    }
    for (let i = 0; i < 9000; i++) {
      const last = [1, 2, 3, 4].map((n) => longId(n * i).slice(-10));
      const mark = {
        at: 12_345_678,
        last,
        from: NOW,
        grew: NOW - i / 10,
        t: NOW,
        context: 123_456,
      };
      b.files[longId(i)] = mark;
    }
    pruneLogbook(b, NOW);
    expect(b.scanned).toBe(true);
    expect(Object.keys(b.days)).toHaveLength(750);
    expect(b.days[TODAY]).toBeDefined();
    expect(serializeLogbook(b).length).toBeLessThan(1024 * 1024);
  });
});

describe("endLogbookPass", () => {
  it("starts from nothing until there's a transcript, so the first ones count in full", () => {
    const b = emptyLogbook();
    endLogbookPass(b, NOW);
    expect(b).toMatchObject({ scanned: true, listedAt: 0 });
    const old = event({ input: 1000, t: (NOW - DAY) * 1000 });
    countFound(b, SHOP, found([old]), 100, NOW, b.listedAt);
    expect(b.days["2026-11-26"]).toEqual({ "1": [4, 1000] });
    endLogbookPass(b, NOW + 300);
    expect(b.listedAt).toBe(NOW + 300);
    // Forgotten later on, they have still been counted.
    b.files = {};
    endLogbookPass(b, NOW + 600);
    expect(b.listedAt).toBe(NOW + 600);
  });
});

describe("spentOn", () => {
  it("adds up some days", () => {
    const spent = { all: 5, big: 4, long: 3, cold: 2, breaks: 1 };
    const c = { ...talk(NOW, 1), days: { a: spent, b: spent, c: spent } };
    expect(spentOn(c, ["a", "c", "none"])).toEqual({
      all: 10,
      big: 8,
      long: 6,
      cold: 4,
      breaks: 2,
    });
    expect(spentOn(c, [])).toEqual(nothingSpent());
  });
});

describe("logbook.json", () => {
  it("reads back what it wrote", () => {
    const b = emptyLogbook();
    const events = [
      event({ input: 1000, t: (NOW - DAY) * 1000 }),
      event({ cacheRead: 250_000, output: 40 }),
    ];
    countFound(b, SHOP, found(events, { title: "Fix the login" }), 700, NOW, 0);
    countFound(b, SITE, found([event({ input: 3 })], { dirs: [], named: "Mine" }), 80, NOW, 0);
    endLogbookPass(b, NOW);
    pruneLogbook(b, NOW);
    const read = parseLogbook(serializeLogbook(b));
    expect(read).toMatchObject({ scanned: true, listedAt: NOW, files: b.files });
    expect(read?.projects).toEqual(b.projects);
    expect(read?.conversations.s1).toMatchObject({ title: "Fix the login", named: false, at: NOW });
    expect(read?.conversations.s2).toMatchObject({ title: "Mine", named: true });
    expect(read?.days["2026-11-26"]).toEqual({ "1": [4, 1000] });
    // Weights are kept to a tenth.
    expect(read?.conversations.s1?.days[TODAY]).toEqual({
      all: 50.8,
      big: 50.8,
      long: 30,
      cold: 0,
      breaks: 0,
    });
    // And from then on it stays the same.
    expect(serializeLogbook(read ?? emptyLogbook())).toBe(serializeLogbook(b));
  });

  it("starts over from a file it can't use, and leaves out what makes no sense", () => {
    expect(parseLogbook(null)).toBeNull();
    expect(parseLogbook("{oops")).toBeNull();
    expect(parseLogbook(JSON.stringify({ version: 2 }))).toBeNull();
    const b = parseLogbook(
      JSON.stringify({
        version: 1,
        projects: { a: { id: "1", dir: 4 }, b: { id: 2 }, c: "x" },
        days: { [TODAY]: { "1": [5, "x"], "2": 7 }, someday: { "1": [1, 1] } },
        conversations: {
          s1: { project: "1", title: 5, named: "yes", at: "now", days: { [TODAY]: [1, -2] } },
          s2: { title: "No project" },
        },
        files: { k: { at: 5 } },
        listedAt: "never",
        scanned: 1,
      }),
    );
    expect(b).toEqual({
      projects: { a: { id: "1", dir: null } },
      days: { [TODAY]: { "1": [5, 0], "2": [0, 0] } },
      conversations: {
        s1: {
          project: "1",
          title: null,
          named: false,
          at: 0,
          days: { [TODAY]: { ...nothingSpent(), all: 1 } },
        },
      },
      files: { k: { at: 5, last: [], from: 0, grew: 0 } },
      listedAt: 0,
      scanned: false,
    });
  });
});
