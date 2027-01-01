import { describe, expect, it } from "vitest";
import { askedFor, callOf, withCall, withResults, type LatestCalls } from "../src/core/asking.ts";

/** A transcript line with one tool call. */
const line = (id: string, name: string, input: Record<string, unknown> = {}) =>
  callOf({ message: { content: [{ type: "tool_use", id, name, input }] } });

/** A message of calls, a second between its lines. */
function message(
  name: string,
  t: number,
  calls: Array<[id: string, tool: string, input?: Record<string, unknown>]>,
  before?: LatestCalls,
): LatestCalls {
  let latest = withCall(before, { message: name, t, call: null });
  for (const [i, [id, tool, input]] of calls.entries())
    latest = withCall(latest, { message: name, t: t + i, call: line(id, tool, input) });
  return latest;
}

const edit = { file_path: "/work/app/src/hub.ts" };

describe("what an agent asks for", () => {
  it("is the one call it has just made", () => {
    expect(askedFor(message("m1", 10, [["a", "Edit", edit]]))).toEqual({
      text: "wants to edit hub.ts",
      plain: "wants to edit a file",
    });
  });

  it("is the first without a result, when it made several", () => {
    const calls = message("m1", 10, [
      ["a", "Bash", { description: "Run the tests" }],
      ["b", "Edit", edit],
      ["c", "Write", { file_path: "notes.md" }],
    ]);
    expect(askedFor(calls)?.text).toBe("wants to run the tests");
    expect(askedFor(withResults(calls, ["a"]))?.text).toBe("wants to edit hub.ts");
    expect(askedFor(withResults(withResults(calls, ["a"]), ["b"]))?.text).toBe(
      "wants to write notes.md",
    );
    expect(askedFor(withResults(calls, ["a", "b", "c"]))).toBeNull();
  });

  it("is rather not a read or a search, which seldom need a yes", () => {
    const calls = message("m1", 10, [
      ["a", "Read", edit],
      ["b", "WebFetch", { url: "https://docs.example.com/a" }],
    ]);
    expect(askedFor(calls)?.text).toBe("wants to read docs.example.com");
    expect(askedFor(withResults(calls, ["b"]))?.text).toBe("wants to read hub.ts");
  });

  it("is nothing once a new message began, or before any", () => {
    const calls = message("m1", 10, [["a", "Edit", edit]]);
    expect(askedFor(withCall(calls, { message: "m2", t: 20, call: null }))).toBeNull();
    expect(askedFor(undefined)).toBeNull();
  });

  it("isn't a tool that never asks", () => {
    expect(askedFor(message("m1", 10, [["a", "TodoWrite"]]))).toBeNull();
  });

  it("isn't changed by an older part of the transcript, read after its end", () => {
    const calls = message("m9", 90, [["a", "Edit", edit]]);
    expect(withCall(calls, { message: "m1", t: 10, call: line("z", "Write") })).toBe(calls);
    // The same line read twice: its result still counts.
    const again = { message: "m9", t: 90, call: line("a", "Edit", edit) };
    expect(askedFor(withCall(withResults(calls, ["a"]), again))).toBeNull();
    // Results of other calls change nothing.
    expect(withResults(calls, ["y"])).toBe(calls);
  });

  it("reads only tool calls with an id", () => {
    expect(callOf({ message: { content: [{ type: "text", text: "Hi" }] } })).toBeNull();
    expect(callOf({ message: { content: [{ type: "tool_use", name: "Edit" }] } })).toBeNull();
    expect(callOf({ message: {} })).toBeNull();
    expect(callOf({})).toBeNull();
  });
});
