import { spawnSync } from "node:child_process";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  countTokens,
  doneCalls,
  isTranscriptPath,
  nextOffset,
  parseAssistantLine,
  parseTailOutput,
  parseUsageLine,
  readOrder,
  sessionOfTranscript,
  TAIL_SCRIPT,
} from "../src/core/transcript.ts";

const dir = mkdtempSync(join(tmpdir(), "cockpit-tail-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Runs TAIL_SCRIPT the way the mod does: exec("sh", ["-c", TAIL_SCRIPT, "sh", file, offset, cap]). */
function tail(file: string, offset: number, cap = 1_000_000, end = 0) {
  const r = spawnSync(
    "sh",
    ["-c", TAIL_SCRIPT, "sh", file, String(offset), String(cap), String(end)],
    {
      encoding: "utf8",
    },
  );
  if (r.status !== 0) throw new Error(`tail script failed: ${r.stderr}`);
  const chunk = parseTailOutput(r.stdout);
  if (!chunk) throw new Error(`unparsable output: ${r.stdout}`);
  return chunk;
}

const assistant = (
  id: string,
  ts: string,
  usage: Record<string, unknown>,
  extra: Record<string, unknown> = {},
) =>
  JSON.stringify({
    type: "assistant",
    timestamp: ts,
    requestId: `req_${id}`,
    message: {
      id,
      model: "claude-opus-5-5",
      role: "assistant",
      content: [{ type: "text", text: "hi" }],
      usage,
    },
    ...extra,
  });

/** The results of these tool calls, as one line. */
const result = (...ids: string[]) =>
  JSON.stringify({
    type: "user",
    message: {
      role: "user",
      content: ids.map((id) => ({ tool_use_id: id, type: "tool_result", content: "secret" })),
    },
  });

describe("TAIL_SCRIPT", () => {
  it("prints only assistant lines with usage, and where whole lines end", () => {
    const file = join(dir, "a.jsonl");
    const usageLine = assistant("msg_1", "2026-11-27T19:24:32.351Z", { output_tokens: 5 });
    writeFileSync(
      file,
      `${JSON.stringify({ type: "user", message: "the word usage" })}\n${usageLine}\n`,
    );
    const chunk = tail(file, 0);
    expect(chunk.lines).toEqual([usageLine]);
    expect(chunk.end).toBe(chunk.size);
  });

  it("says whose a tool's result is, not what's in it", () => {
    const file = join(dir, "g.jsonl");
    // One that read a transcript: the ids in there aren't its own.
    const quoting = JSON.stringify({
      type: "user",
      message: {
        content: [{ tool_use_id: "toolu_3", type: "tool_result", content: result("toolu_9") }],
      },
    });
    const use = assistant("msg_1", "2026-11-27T19:24:32.351Z", { output_tokens: 5 });
    writeFileSync(file, `${[use, result("toolu_1", "toolu_2"), quoting].join("\n")}\n`);
    const chunk = tail(file, 0);
    expect(chunk.lines).toEqual([use, "#DONE toolu_1 toolu_2", "#DONE toolu_3"]);
    expect(chunk.end).toBe(chunk.size);
    expect(chunk.lines.map(doneCalls)).toEqual([null, ["toolu_1", "toolu_2"], ["toolu_3"]]);
  });

  it("leaves a line that is still being written for the next read", () => {
    const file = join(dir, "b.jsonl");
    const first = assistant("msg_1", "2026-11-27T19:24:32.351Z", { output_tokens: 1 });
    const second = assistant("msg_2", "2026-11-27T19:24:40.000Z", { output_tokens: 2 });
    writeFileSync(file, `${first}\n${second.slice(0, 30)}`);
    const one = tail(file, 0);
    expect(one.lines).toEqual([first]);
    expect(one.end).toBe(Buffer.byteLength(first) + 1);

    appendFileSync(file, `${second.slice(30)}\n`);
    const two = tail(file, nextOffset(one, 1_000_000));
    expect(two.lines).toEqual([second]);
    expect(two.end).toBe(two.size);
  });

  it("counts bytes, not characters, in multi-byte text", () => {
    const file = join(dir, "c.jsonl");
    const line = assistant(
      "msg_ü",
      "2026-11-27T19:24:32.351Z",
      { output_tokens: 3 },
      { note: "Grüße, 日本 €" },
    );
    writeFileSync(file, `${line}\n`);
    expect(tail(file, 0).end).toBe(Buffer.byteLength(line) + 1);
  });

  it("starts near the end on a negative offset, and from 0 after truncation", () => {
    const file = join(dir, "d.jsonl");
    const line = assistant("msg_1", "2026-11-27T19:24:32.351Z", { output_tokens: 1 });
    writeFileSync(file, `${"x".repeat(500)}\n${line}\n`);
    const near = tail(file, -(Buffer.byteLength(line) + 1));
    expect(near.lines).toEqual([line]);
    const after = tail(file, 10_000_000);
    expect(after.start).toBe(0);
  });

  it("stops before an end offset, leaving the line that crosses it", () => {
    const file = join(dir, "f.jsonl");
    const a = assistant("msg_a", "2026-11-27T19:00:00.000Z", { output_tokens: 1 });
    const b = assistant("msg_b", "2026-11-27T19:00:01.000Z", { output_tokens: 2 });
    const c = assistant("msg_c", "2026-11-27T19:00:02.000Z", { output_tokens: 3 });
    writeFileSync(file, `${a}\n${b}\n${c}\n`);
    const ab = Buffer.byteLength(`${a}\n${b}\n`);
    // An end in the middle of the third line: the first two lines only.
    expect(tail(file, 0, 1_000_000, ab + 5).lines).toEqual([a, b]);
    expect(tail(file, 0, 1_000_000, ab + 5).end).toBe(ab);
    // No end: everything.
    expect(tail(file, 0).lines).toEqual([a, b, c]);
  });

  it("reports no progress inside a line longer than the cap, which nextOffset skips", () => {
    const file = join(dir, "e.jsonl");
    writeFileSync(file, `${"y".repeat(5000)}\n`);
    const chunk = tail(file, 0, 1000);
    expect(chunk.end).toBe(0);
    expect(nextOffset(chunk, 1000)).toBe(1000);
  });
});

describe("parseTailOutput and nextOffset", () => {
  it("reads an empty read", () => {
    expect(parseTailOutput("#SIZE 100 100 0\n")).toEqual({
      size: 100,
      start: 100,
      length: 0,
      end: 100,
      lines: [],
    });
  });

  it("rejects output it doesn't recognise", () => {
    expect(parseTailOutput("")).toBeNull();
    expect(parseTailOutput("#SIZE 1 0 1\n")).toBeNull();
  });

  it("waits on a partial line that fits under the cap", () => {
    expect(nextOffset({ size: 50, start: 0, length: 50, end: 0, lines: [] }, 1000)).toBe(0);
  });
});

describe("parseUsageLine", () => {
  it("reads one message's usage", () => {
    const e = parseUsageLine(
      assistant(
        "msg_1",
        "2026-11-27T19:24:32.351Z",
        {
          input_tokens: 2,
          cache_creation_input_tokens: 1298,
          cache_read_input_tokens: 122_350,
          output_tokens: 2066,
          cache_creation: { ephemeral_5m_input_tokens: 298, ephemeral_1h_input_tokens: 1000 },
        },
        { isSidechain: true },
      ),
    );
    expect(e).toEqual({
      id: "msg_1",
      t: Date.parse("2026-11-27T19:24:32.351Z"),
      model: "claude-opus-5-5",
      sidechain: true,
      input: 2,
      cacheCreate: 1298,
      cacheRead: 122_350,
      output: 2066,
      cacheHour: 1000,
    });
  });

  it.each([
    [
      "a user line",
      JSON.stringify({ type: "user", timestamp: "2026-11-27T19:24:32Z", message: { usage: {} } }),
    ],
    [
      "no usage",
      JSON.stringify({
        type: "assistant",
        timestamp: "2026-11-27T19:24:32Z",
        message: { id: "m" },
      }),
    ],
    ["no timestamp", JSON.stringify({ type: "assistant", message: { id: "m", usage: {} } })],
    ["broken JSON", '{"type":"assistant"'],
    ["a fragment of a skipped line", 'usage" and "assistant" in text'],
  ])("ignores %s", (_why, line) => {
    expect(parseUsageLine(line)).toBeNull();
  });
});

describe("parseAssistantLine", () => {
  it("tells how a main-thread turn ended", () => {
    const line = assistant("msg_2", "2026-11-28T09:00:00Z", { output_tokens: 5 });
    expect(parseAssistantLine(line)?.turn).toEqual({
      t: Date.parse("2026-11-28T09:00:00Z") / 1000,
      limit: null,
    });
    expect(parseAssistantLine(line)?.usage?.output).toBe(5);
  });

  it("notes a usage limit that stopped it", () => {
    const line = assistant(
      "msg_3",
      "2026-11-28T09:00:00Z",
      { input_tokens: 0, output_tokens: 0 },
      {
        isApiErrorMessage: true,
        apiError: "usage_limit_reached",
        apiErrorParams: {
          rate_limit_info: { resetsAt: 1_795_828_800, rateLimitType: "five_hour" },
        },
      },
    );
    expect(parseAssistantLine(line)?.turn?.limit).toEqual({
      resetsAt: 1_795_828_800,
      kind: "five_hour",
    });
  });

  it("leaves a subagent's turns out", () => {
    const line = assistant("msg_4", "2026-11-28T09:00:00Z", {}, { isSidechain: true });
    expect(parseAssistantLine(line)?.turn).toBeNull();
    expect(parseAssistantLine(line)?.action).toBeNull();
  });

  it("says what the main thread started doing", () => {
    const line = assistant("msg_5", "2026-11-28T09:00:00Z", { output_tokens: 1 });
    expect(parseAssistantLine(line)?.action).toEqual({
      t: Date.parse("2026-11-28T09:00:00Z") / 1000,
      text: "writing a reply",
      plain: "writing a reply",
    });
  });

  it("says which message it's part of, and the tool call on it", () => {
    const line = assistant(
      "msg_6",
      "2026-11-28T09:00:00Z",
      {},
      {
        message: {
          id: "msg_6",
          content: [
            { type: "tool_use", id: "toolu_1", name: "Edit", input: { file_path: "a.ts" } },
          ],
        },
      },
    );
    expect(parseAssistantLine(line)?.part).toEqual({
      message: "msg_6",
      t: Date.parse("2026-11-28T09:00:00Z") / 1000,
      call: {
        id: "toolu_1",
        ask: { text: "wants to edit a.ts", plain: "wants to edit a file" },
        rarely: false,
      },
    });
    const reply = assistant("msg_7", "2026-11-28T09:00:00Z", {});
    expect(parseAssistantLine(reply)?.part).toMatchObject({ message: "msg_7", call: null });
    const sub = assistant("msg_8", "2026-11-28T09:00:00Z", {}, { isSidechain: true });
    expect(parseAssistantLine(sub)?.part).toBeNull();
  });
});

describe("countTokens", () => {
  const e = { input: 2, cacheCreate: 1298, cacheRead: 122_350, output: 2066 };
  it("counts new tokens, all tokens or output only", () => {
    expect(countTokens(e, "new")).toBe(2 + 1298 + 2066);
    expect(countTokens(e, "all")).toBe(2 + 1298 + 122_350 + 2066);
    expect(countTokens(e, "output")).toBe(2066);
  });
});

describe("readOrder", () => {
  const files = Array.from({ length: 20 }, (_, i) => `/p/f${i}.jsonl`);

  it("reads everything when it fits in one pass", () => {
    expect(readOrder(files.slice(0, 5), new Set(), 3, 16)).toEqual({
      files: files.slice(0, 5),
      next: 0,
    });
  });

  it("puts hot transcripts first and lets the rest take turns", () => {
    const hot = new Set([files[19] ?? ""]);
    const first = readOrder(files, hot, 0, 16);
    expect(first.files).toHaveLength(16);
    expect(first.files[0]).toBe(files[19]);
    const second = readOrder(files, hot, first.next, 16);
    // The four left out the first time come up the second time.
    for (const f of files.slice(15, 19)) expect(second.files).toContain(f);
  });

  it("leaves room for turns even when everything is hot", () => {
    const seen = new Set<string>();
    let turn = 0;
    for (let pass = 0; pass < 3; pass++) {
      const r = readOrder(files, new Set(files), turn, 16);
      turn = r.next;
      for (const f of r.files) seen.add(f);
    }
    expect(seen.size).toBe(20);
  });
});

describe("sessionOfTranscript", () => {
  it("names a session's own transcript after it", () => {
    expect(sessionOfTranscript("/h/.claude/projects/-h-app/5f2b8c1e-3a4d.jsonl")).toBe(
      "5f2b8c1e-3a4d",
    );
  });

  it("gives a subagent's transcript to the session it runs in", () => {
    expect(
      sessionOfTranscript("/h/.claude/projects/-h-app/5f2b8c1e-3a4d/subagents/agent-a1b2.jsonl"),
    ).toBe("5f2b8c1e-3a4d");
  });

  it("ignores anything else", () => {
    expect(sessionOfTranscript("/h/.claude/projects/-h-app/notes.txt")).toBeNull();
  });
});

describe("isTranscriptPath", () => {
  const claude = "/h/.claude";

  it("takes Claude Code's own transcripts, subagents' included", () => {
    expect(isTranscriptPath("/h/.claude/projects/-h-app/5f2b8c1e.jsonl", claude)).toBe(true);
    expect(
      isTranscriptPath("/h/.claude/projects/-h-app/5f2b8c1e/subagents/a.jsonl", "/h/.claude/"),
    ).toBe(true);
  });

  it("refuses anything else a reading might name", () => {
    expect(isTranscriptPath("/h/.ssh/id_ed25519", claude)).toBe(false);
    expect(isTranscriptPath("/h/.claude/projects/../../.ssh/x.jsonl", claude)).toBe(false);
    expect(isTranscriptPath("/h/.claude/projects/-h-app/notes.txt", claude)).toBe(false);
    expect(isTranscriptPath("/h/.claude/projectsX/a.jsonl", claude)).toBe(false);
  });
});
