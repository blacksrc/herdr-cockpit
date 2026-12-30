import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  COUNT_SCRIPT,
  marksOf,
  newEvents,
  parseFound,
  keyOf,
  pruneMarks,
  transcriptAt,
  type Marks,
} from "../src/core/counting.ts";
import { parseTailOutput, type UsageEvent } from "../src/core/transcript.ts";

const dir = mkdtempSync(join(tmpdir(), "cockpit-counting-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Runs COUNT_SCRIPT the way the mod does: exec("sh", ["-c", COUNT_SCRIPT, "sh", file, offset, cap, end]). */
function scan(file: string, offset = 0, cap = 1_000_000, end = 0) {
  const args = ["-c", COUNT_SCRIPT, "sh", file, String(offset), String(cap), String(end)];
  const r = spawnSync("sh", args, { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`the script failed: ${r.stderr}`);
  const chunk = parseTailOutput(r.stdout);
  if (!chunk) throw new Error(`unparsable output: ${r.stdout}`);
  return chunk;
}

/** The messages it prints, without the folders and titles after them. */
const messages = (file: string, offset = 0, cap = 1_000_000, end = 0): string[] =>
  scan(file, offset, cap, end).lines.filter((l) => !l.startsWith("#"));
const ids = (lines: readonly string[]): Array<string | undefined> =>
  lines.map((l) => l.split(" ")[1]);

/** An assistant line in the order Claude Code writes one: the message, then the line's own fields. */
function reply(
  id: string,
  ts: string,
  usage: Record<string, unknown>,
  content: unknown[] = [{ type: "text", text: "hi" }],
  { model = "claude-opus-5-5", cwd = "/somewhere" }: { model?: string | null; cwd?: string } = {},
): string {
  return JSON.stringify({
    parentUuid: "p",
    isSidechain: false,
    message: {
      ...(model === null ? {} : { model }),
      id,
      type: "message",
      role: "assistant",
      content,
      stop_reason: null,
      usage,
    },
    requestId: `req_${id}`,
    type: "assistant",
    uuid: `u_${id}_${content.length}`,
    timestamp: ts,
    cwd,
  });
}

const AT = "2026-11-27T10:00:00.000Z";
const USAGE = {
  input_tokens: 3,
  cache_creation_input_tokens: 1200,
  cache_read_input_tokens: 50_000,
  output_tokens: 90,
  output_tokens_details: { thinking_tokens: 40 },
  server_tool_use: { web_search_requests: 0 },
  service_tier: "standard",
  cache_creation: { ephemeral_5m_input_tokens: 200, ephemeral_1h_input_tokens: 1000 },
  // Each step of the reply again, with the same keys.
  iterations: [
    {
      input_tokens: 999,
      output_tokens: 999,
      cache_creation: { ephemeral_1h_input_tokens: 999 },
    },
  ],
};

const title = (aiTitle: string): string =>
  JSON.stringify({ type: "ai-title", aiTitle, sessionId: "s" });
const named = (customTitle: string): string =>
  JSON.stringify({ type: "custom-title", customTitle, sessionId: "s" });

describe("COUNT_SCRIPT", () => {
  it("prints a few words per assistant line, from its own usage", () => {
    const file = join(dir, "a.jsonl");
    writeFileSync(file, `${reply("msg_1", AT, USAGE)}\n`);
    const chunk = scan(file);
    expect(chunk.lines).toEqual([
      `${AT} msg_1 3 1200 50000 90 claude-opus-5-5 1000`,
      '#DIR "/somewhere"',
    ]);
    expect(chunk.end).toBe(chunk.size);
  });

  it("finds the usage whatever its keys' order, past nested ones and strings with braces", () => {
    const file = join(dir, "order.jsonl");
    const usage = {
      cache_creation: { input_tokens: 7, ephemeral_5m_input_tokens: 5 },
      note: 'a "quoted" {brace} [bracket] \\ slash',
      output_tokens: 12,
      cache_read_input_tokens: 0,
      input_tokens: 4,
    };
    writeFileSync(file, `${reply("msg_2", AT, usage)}\n`);
    expect(messages(file)).toEqual([`${AT} msg_2 4 0 0 12 claude-opus-5-5 0`]);
  });

  it("takes the message's usage and model, not a tool's input that has them", () => {
    const file = join(dir, "tool.jsonl");
    const tool = [
      {
        type: "tool_use",
        id: "toolu_1",
        name: "Record",
        input: {
          usage: { input_tokens: 5000, output_tokens: 5000 },
          model: "claude-sonnet-5-5",
          timestamp: "2020-01-01",
          cwd: "/a/tool's",
        },
      },
    ];
    const haiku = "claude-haiku-5-5";
    writeFileSync(file, `${reply("msg_3", AT, USAGE, tool, { model: haiku })}\n`);
    expect(scan(file).lines).toEqual([
      `${AT} msg_3 3 1200 50000 90 ${haiku} 1000`,
      '#DIR "/somewhere"',
    ]);
  });

  it("leaves out user lines, even one whose tool result carries a subagent's usage", () => {
    const file = join(dir, "user.jsonl");
    const user = JSON.stringify({
      parentUuid: "p",
      message: { role: "user", content: [{ type: "tool_result", content: "done" }] },
      type: "user",
      uuid: "u1",
      timestamp: AT,
      toolUseResult: { role: "assistant", usage: { input_tokens: 10, output_tokens: 10 } },
    });
    writeFileSync(file, `${user}\n${reply("msg_4", "2026-11-27T10:01:00.000Z", USAGE)}\n`);
    expect(messages(file)).toEqual([
      "2026-11-27T10:01:00.000Z msg_4 3 1200 50000 90 claude-opus-5-5 1000",
    ]);
  });

  it("names a message without a message id by its request", () => {
    const file = join(dir, "req.jsonl");
    writeFileSync(file, `${reply("x9", AT, { input_tokens: 1, output_tokens: 2 })}\n`);
    expect(messages(file)).toEqual([`${AT} req_x9 1 0 0 2 claude-opus-5-5 0`]);
  });

  it("keeps a model's name one word, and marks a message without one", () => {
    const file = join(dir, "model.jsonl");
    const usage = { input_tokens: 1, output_tokens: 2 };
    const lines = [
      reply("msg_a", AT, usage, [], { model: "my own mödel" }),
      reply("msg_b", AT, usage, [], { model: null }),
      reply("msg_c", AT, usage, [], { model: "" }),
    ];
    writeFileSync(file, `${lines.join("\n")}\n`);
    const models = parseFound(scan(file).lines).events.map((e) => e.model);
    // Some versions of awk count the ö as one character, some as its two bytes.
    expect(models[0]).toMatch(/^my_own_m_+del$/);
    expect(models.slice(1)).toEqual([null, null]);
  });

  it("reads whole lines only, from an offset, within the cap", () => {
    const file = join(dir, "lines.jsonl");
    const one = reply("msg_5", AT, USAGE);
    const two = reply("msg_6", "2026-11-27T11:00:00.000Z", USAGE);
    // The last line is still being written.
    writeFileSync(file, `${one}\n${two}\n${reply("msg_7", "2026-11-27T12:00:00.000Z", USAGE)}`);
    const first = scan(file, 0, one.length + 10);
    expect(ids(messages(file, 0, one.length + 10))).toEqual(["msg_5"]);
    expect(first.end).toBe(one.length + 1);
    const rest = scan(file, first.end);
    expect(ids(messages(file, first.end))).toEqual(["msg_6"]);
    expect(rest.end).toBe(one.length + two.length + 2);
    // A file shorter than the offset was written anew: read from its start.
    expect(scan(file, rest.size + 100).start).toBe(0);
  });

  it("stops before the end offset, when there is one", () => {
    const file = join(dir, "end.jsonl");
    const lines = ["msg_a", "msg_b", "msg_c"].map((id) => reply(id, AT, USAGE));
    writeFileSync(file, `${lines.join("\n")}\n`);
    const line = (lines[0] ?? "").length + 1;
    expect(ids(messages(file, 0, 1_000_000, 2 * line))).toEqual(["msg_a", "msg_b"]);
    expect(scan(file, 0, 1_000_000, 2 * line)).toMatchObject({ size: 3 * line, end: 2 * line });
    expect(scan(file, 2 * line, 1_000_000, 2 * line)).toMatchObject({ size: 3 * line, lines: [] });
    // One past the file's end doesn't matter.
    expect(ids(messages(file, line, 1_000_000, 9 * line))).toEqual(["msg_b", "msg_c"]);
  });

  it("names each folder once, and the last title of each kind", () => {
    const file = join(dir, "names.jsonl");
    const quoting = [{ type: "text", text: title("A title in what it says") }];
    const lines = [
      title("First"),
      reply("msg_1", AT, USAGE, [], { cwd: "/home/me/shop" }),
      named("Mine"),
      reply("msg_2", AT, USAGE, quoting, { cwd: "/tmp" }),
      reply("msg_3", AT, USAGE, [], { cwd: "/home/me/back\\slash ü" }),
      // One with a quote in it is left out: its end can't be told.
      reply("msg_4", AT, USAGE, [], { cwd: '/home/me/"quoted"' }),
      title('The "last" one'),
      reply("msg_5", AT, USAGE, [], { cwd: "/home/me/shop" }),
    ];
    writeFileSync(file, `${lines.join("\n")}\n`);
    const found = parseFound(scan(file).lines);
    expect(found.dirs).toEqual(["/home/me/shop", "/tmp", "/home/me/back\\slash ü"]);
    expect(found).toMatchObject({ title: 'The "last" one', named: "Mine" });
    expect(found.events).toHaveLength(5);
  });
});

describe("parseFound", () => {
  it("reads a message", () => {
    const line = `${AT} msg_1 3 1200 50000 90 claude-opus-5-5 1000`;
    expect(parseFound([line])).toEqual({
      events: [
        {
          id: "msg_1",
          t: Date.parse(AT),
          model: "claude-opus-5-5",
          sidechain: false,
          input: 3,
          cacheCreate: 1200,
          cacheRead: 50_000,
          output: 90,
          cacheHour: 1000,
        },
      ],
      dirs: [],
      title: null,
      named: null,
    });
  });

  it("drops what makes no sense", () => {
    const found = parseFound([
      "not-a-time msg_1 1 2 3 4 - 0",
      `${AT} msg_1 1 2 3 4 -`,
      "#DIR /not/json",
      "#DIR 7",
      '#TITLE {"type":"ai-title"',
      '#TITLE ["ai-title"]',
      '#TITLE {"type":"ai-title","aiTitle":5}',
      `${AT} msg_2 -5 x 3 4 - 0`,
    ]);
    expect(found).toMatchObject({ dirs: [], title: null, named: null });
    expect(found.events).toHaveLength(1);
    expect(found.events[0]).toMatchObject({ id: "msg_2", model: null, input: 0, cacheCreate: 0 });
  });
});

describe("transcriptAt", () => {
  const PROJECTS = "/home/someone/.claude/projects";

  it("goes by a key, not its path", () => {
    const { key } = transcriptAt(`${PROJECTS}/-home-someone-secret/abc.jsonl`);
    expect(key).toMatch(/^[0-9a-z]+$/);
    expect(key).toBe(keyOf(`${PROJECTS}/-home-someone-secret/abc.jsonl`));
    expect(key).not.toBe(keyOf(`${PROJECTS}/-home-someone-secret/abd.jsonl`));
  });

  it("knows its session and its project's folder, a subagent's too", () => {
    const main = transcriptAt(`${PROJECTS}/-home-someone-shop/s1.jsonl`);
    expect(main).toMatchObject({ session: "s1", folder: "-home-someone-shop", subagent: false });
    for (const sub of ["agent-1.jsonl", "workflows/w1/agent-2.jsonl"])
      expect(transcriptAt(`${PROJECTS}/-home-someone-shop/s1/subagents/${sub}`)).toMatchObject({
        session: "s1",
        folder: "-home-someone-shop",
        subagent: true,
      });
  });
});

const NOW = Date.parse(AT) / 1000;

function event(id: string, t = NOW): UsageEvent {
  const none = { input: 1, cacheCreate: 0, cacheRead: 0, output: 1 };
  return { id, t: t * 1000, model: null, sidechain: false, ...none };
}

describe("newEvents", () => {
  it("gives each message once, across reads and transcripts, and moves the mark", () => {
    const marks: Marks = {};
    const seen = new Set<string>();
    const read = (key: string, list: string[], next: number, now = NOW) =>
      newEvents(
        marks,
        key,
        list.map((id) => event(id)),
        next,
        now,
        0,
        seen,
      ).map((e) => e.id);
    expect(read("k", ["a", "a", "b"], 500)).toEqual(["a", "b"]);
    expect(read("k", ["b", "c"], 900, NOW + 60)).toEqual(["c"]);
    expect(read("k2", ["c", "d"], 100)).toEqual(["d"]);
    expect(marks.k).toEqual({ at: 900, last: ["a", "b", "c"], from: 0, grew: NOW + 60 });
    // Nothing new: it didn't grow.
    expect(read("k", [], 900, NOW + 120)).toEqual([]);
    expect(marks.k?.grew).toBe(NOW + 60);
  });

  it("leaves out what's from before the mark's own start", () => {
    const marks: Marks = {};
    const list = [event("copied", NOW - 3600), event("new", NOW - 60)];
    expect(newEvents(marks, "fork", list, 100, NOW, NOW - 600).map((e) => e.id)).toEqual(["new"]);
    // The start is set once.
    expect(newEvents(marks, "fork", [event("old", NOW - 3000)], 200, NOW, 0)).toEqual([]);
    expect(marks.fork?.from).toBe(NOW - 600);
  });
});

describe("marks", () => {
  it("are forgotten two weeks after their transcripts last grew", () => {
    const mark = { at: 1, last: [], from: 0 };
    const marks = {
      old: { ...mark, grew: NOW - 16 * 86_400 },
      new: { ...mark, grew: NOW - 14 * 86_400 },
    };
    expect(pruneMarks(marks, NOW)).toBe(false);
    expect(Object.keys(marks)).toEqual(["new"]);
  });

  it("are no more than fit in a file, the last to grow", () => {
    const marks: Marks = {};
    for (let i = 0; i < 3100; i++) marks[`k${i}`] = { at: 1, last: [], from: 0, grew: NOW - i };
    expect(pruneMarks(marks, NOW)).toBe(true);
    expect(Object.keys(marks)).toHaveLength(3000);
    expect(marks.k0).toBeDefined();
    expect(marks.k3099).toBeUndefined();
  });

  it("keep long ids short, whatever tells them apart", () => {
    const marks: Marks = {};
    const id = "msg_01AbCdEfGhIjKlMnOpQrStUv";
    const alike = "msg_02AbCdEfGhIjKlMnOpQrStUv";
    expect(newEvents(marks, "k", [event(id), event(alike)], 1, NOW, 0)).toHaveLength(2);
    expect(marks.k?.last.every((l) => /^[0-9a-z]{6,11}$/.test(l))).toBe(true);
    expect(newEvents(marks, "k", [event(id)], 2, NOW, 0)).toEqual([]);
    // Saved and read again they stay the same.
    const read = marksOf(JSON.parse(JSON.stringify(marks)));
    expect(read.k?.last).toEqual(marks.k?.last);
    // An older version kept them whole.
    const old = marksOf({ k: { at: 1, last: [id], from: 0, grew: NOW } });
    expect(newEvents(old, "k", [event(id)], 2, NOW, 0)).toEqual([]);
  });

  it("read back, with what makes no sense left out", () => {
    const whole = { at: 7, last: ["a"], from: 1, grew: 2, t: 3, context: 4 };
    const read = marksOf({
      whole,
      half: { at: -3, last: ["a", 7, "b", "c", "d", "e"], t: "now", context: 5 },
      none: 4,
    });
    expect(read).toEqual({
      whole,
      half: { at: 0, last: ["b", "c", "d", "e"], from: 0, grew: 0 },
    });
    expect(marksOf(null)).toEqual({});
  });
});
