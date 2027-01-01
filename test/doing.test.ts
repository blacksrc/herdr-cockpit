import { describe, expect, it } from "vitest";
import { actionOf, toolPhrases } from "../src/core/doing.ts";

const T = 1_795_820_000;

/** A transcript entry whose message ends with these content blocks. */
function entry(...content: unknown[]): Record<string, unknown> {
  return { type: "assistant", message: { role: "assistant", content } };
}

const tool = (name: string, input: Record<string, unknown> = {}) =>
  entry({ type: "tool_use", id: "toolu_1", name, input });

/** What a command with this description shows. */
const running = (description: string) => actionOf(tool("Bash", { description }), T)?.text;

describe("actionOf", () => {
  it.each([
    ["Edit", { file_path: "/work/app/src/host/hub.ts" }, "editing hub.ts", "editing a file"],
    ["MultiEdit", { file_path: "src/a.ts" }, "editing a.ts", "editing a file"],
    ["Write", { file_path: "notes/plan.md" }, "writing plan.md", "writing a file"],
    ["Read", { file_path: "/etc/hosts" }, "reading hosts", "reading a file"],
    ["NotebookEdit", { notebook_path: "x/y.ipynb" }, "editing y.ipynb", "editing a notebook"],
    [
      "Bash",
      { command: "pnpm test", description: "Run the test suite" },
      "run the test suite",
      "running a command",
    ],
    ["Bash", { command: "cd /work/app && pnpm build" }, "running pnpm build", "running a command"],
    ["Grep", { pattern: "TODO" }, "searching for TODO", "searching the code"],
    ["Glob", { pattern: "**/*.ts" }, "finding **/*.ts", "finding files"],
    [
      "WebFetch",
      { url: "https://docs.example.com/a?b=1", prompt: "x" },
      "reading docs.example.com",
      "reading a web page",
    ],
    ["WebSearch", { query: "gpui flex" }, "searching the web for gpui flex", "searching the web"],
    [
      "Agent",
      { description: "Review the auth flow" },
      "delegating: review the auth flow",
      "running a subagent",
    ],
    ["Skill", { skill: "dataviz" }, "using the skill dataviz", "using a skill"],
    ["TodoWrite", { todos: [] }, "updating its to-do list", "updating its to-do list"],
    ["mcp__claude_ai_Gmail__search_threads", {}, "using search threads", "using a connector"],
    ["SomethingNew", {}, "using SomethingNew", "using a tool"],
  ])("words a %s call", (name, input, text, plain) => {
    expect(actionOf(tool(name, input), T)).toEqual({ t: T, text, plain });
  });

  it.each([
    [
      "Edit",
      { file_path: "/work/app/src/host/hub.ts" },
      "wants to edit hub.ts",
      "wants to edit a file",
    ],
    ["Write", { file_path: "notes/plan.md" }, "wants to write plan.md", "wants to write a file"],
    ["Bash", { description: "Run the tests" }, "wants to run the tests", "wants to run a command"],
    ["Bash", { command: "pnpm build" }, "wants to run pnpm build", "wants to run a command"],
    // Not an order: the command says more.
    [
      "Bash",
      { command: "pnpm test", description: "Running the tests" },
      "wants to run pnpm test",
      "wants to run a command",
    ],
    [
      "Bash",
      { command: "pnpm lint", description: "Checks the code" },
      "wants to run pnpm lint",
      "wants to run a command",
    ],
    [
      "Bash",
      { description: "Process the files" },
      "wants to process the files",
      "wants to run a command",
    ],
    ["Grep", { pattern: "TODO" }, "wants to search for TODO", "wants to search the code"],
    [
      "WebFetch",
      { url: "https://docs.example.com/a" },
      "wants to read docs.example.com",
      "wants to read a web page",
    ],
    [
      "WebSearch",
      { query: "gpui flex" },
      "wants to search the web for gpui flex",
      "wants to search the web",
    ],
    [
      "AskUserQuestion",
      { questions: [{ question: "Where should it open?" }, { question: "And how big?" }] },
      "asks “Where should it open?”",
      "asks you a question",
    ],
    ["AskUserQuestion", {}, "asks you a question", "asks you a question"],
    ["ExitPlanMode", {}, "wants your yes to its plan", "wants your yes to its plan"],
    [
      "Agent",
      { description: "Review the auth flow" },
      "has a subagent that waits for you",
      "has a subagent that waits for you",
    ],
    ["Skill", { skill: "dataviz" }, "wants to use the skill dataviz", "wants to use a skill"],
    [
      "mcp__claude_ai_Gmail__search_threads",
      {},
      "wants to use search threads",
      "wants to use a connector",
    ],
    ["SomethingNew", {}, "wants to use SomethingNew", "wants to use a tool"],
  ])("words what it wants with %s %j", (name, input, text, plain) => {
    expect(toolPhrases(name, input).ask).toEqual({ text, plain });
  });

  it("falls back to the kind of thing when the input says nothing", () => {
    expect(actionOf(tool("Edit"), T)?.text).toBe("editing a file");
    expect(actionOf(tool("Bash"), T)?.text).toBe("running a command");
  });

  it("keeps the capitals of a name it starts with", () => {
    expect(running("SSH into the server")).toBe("SSH into the server");
    expect(running("GitHub release notes")).toBe("GitHub release notes");
    expect(running("Check GitHub")).toBe("check GitHub");
    expect(running("A quick look")).toBe("a quick look");
  });

  it("never cuts an emoji in half", () => {
    const text = actionOf(tool("Grep", { pattern: `${"x".repeat(58)}🎉🎉` }), T)?.text ?? "";
    expect(text).toBe(`searching for ${"x".repeat(58)}…`);
  });

  it("cuts long words short", () => {
    const long = actionOf(tool("Grep", { pattern: "x".repeat(200) }), T)?.text ?? "";
    expect(long.length).toBeLessThan(80);
    expect(long.endsWith("…")).toBe(true);
  });

  it("tells a reply and thinking apart, by the entry's last block", () => {
    expect(actionOf(entry({ type: "text", text: "Done." }), T)?.text).toBe("writing a reply");
    expect(actionOf(entry({ type: "thinking", thinking: "…" }), T)?.text).toBe("thinking");
    expect(
      actionOf(
        entry(
          { type: "text", text: "Let me look." },
          { type: "tool_use", name: "Read", input: {} },
        ),
        T,
      )?.text,
    ).toBe("reading a file");
  });

  it("ignores errors and entries without content", () => {
    expect(
      actionOf({ ...entry({ type: "text", text: "limit" }), isApiErrorMessage: true }, T),
    ).toBeNull();
    expect(actionOf({ type: "assistant", message: {} }, T)).toBeNull();
  });
});
