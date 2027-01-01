// What an agent is doing right now, from the latest line of its transcript:
// the tool it runs ("editing hub.ts", "running pnpm test"), or that it's
// writing a reply or thinking; and what it wants when that tool needs your yes
// ("wants to edit hub.ts"). Each phrase has a plain twin without names, for
// privacy mode ("editing a file").

export interface Phrase {
  /** "editing hub.ts", "running pnpm test", "writing a reply". */
  text: string;
  /** The same without file names, commands or searches: "editing a file". */
  plain: string;
}

/** An agent's latest action on its main thread. */
export interface Action extends Phrase {
  /** When it started, unix seconds. */
  t: number;
}

type Obj = Record<string, unknown>;

/** Longest a phrase's own words get, before an ellipsis. */
const MAX_WORDS = 60;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** One line of text, at most MAX_WORDS characters; null when empty. */
function words(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const one = v.replace(/\s+/g, " ").trim();
  if (one === "") return null;
  if (one.length <= MAX_WORDS) return one;
  // Never half an emoji at the end.
  return `${one.slice(0, MAX_WORDS - 1).replace(/[\uD800-\uDBFF]$/, "")}…`;
}

/** A path's last part: "src/host/hub.ts" → "hub.ts". */
function fileName(v: unknown): string | null {
  if (typeof v !== "string") return null;
  return words(v.split(/[\\/]/).findLast((part) => part !== "") ?? null);
}

/** A URL's host: "https://docs.example.com/a" → "docs.example.com". */
function host(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const m = /^[a-z]+:\/\/([^/?#:]+)/i.exec(v.trim());
  return m?.[1] ? words(m[1]) : null;
}

/** The part of a shell line worth showing: its first line, past a leading `cd somewhere &&`. */
function shell(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const first = v.trim().split("\n")[0] ?? "";
  return words(first.replace(/^cd\s+[^&;|]+(?:&&|;)\s*/, ""));
}

/** "Run the tests" → "run the tests"; a name with more capitals stays: "SSH into it", "GitHub…". */
function lowerFirst(s: string): string {
  return /^\S+[A-Z]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);
}

/** "editing hub.ts", plainly "editing a file". */
function named(verb: string, what: string | null, thing: string): Phrase {
  return { text: `${verb} ${what ?? thing}`, plain: `${verb} ${thing}` };
}

/** A phrase with no names in it. */
function same(text: string): Phrase {
  return { text, plain: text };
}

/** A tool call: what it does, and what the agent wants while it waits for your yes. */
export interface ToolPhrases extends Phrase {
  /** Goes after the agent's name; null for a tool that never asks. */
  ask: Phrase | null;
}

/** "editing hub.ts" and "wants to edit hub.ts". */
function call(doing: string, todo: string, what: string | null, thing: string): ToolPhrases {
  return { ...named(doing, what, thing), ask: named(`wants to ${todo}`, what, thing) };
}

/** Claude describes a command as an order ("Run the tests"); rarely as "Running…" or "Checks…". */
function isOrder(why: string): boolean {
  return !/^\S*(?:ing|ed|[^s]s)(?:\s|$)/i.test(why);
}

/** What a tool call does, as a phrase and its plain twin. */
export function toolPhrases(name: string, input: Obj): ToolPhrases {
  switch (name) {
    case "Edit":
    case "MultiEdit":
      return call("editing", "edit", fileName(input.file_path), "a file");
    case "Write":
      return call("writing", "write", fileName(input.file_path), "a file");
    case "Read":
      return call("reading", "read", fileName(input.file_path), "a file");
    case "NotebookEdit":
      return call("editing", "edit", fileName(input.notebook_path), "a notebook");
    case "Bash": {
      // Claude says what a command is for; that reads better than the command.
      const why = words(input.description);
      const run = call("running", "run", shell(input.command), "a command");
      if (!why) return run;
      const order = `wants to ${lowerFirst(why)}`;
      return {
        text: lowerFirst(why),
        plain: run.plain,
        ask: isOrder(why) ? { text: order, plain: "wants to run a command" } : run.ask,
      };
    }
    case "BashOutput":
      return { ...same("checking a background command"), ask: null };
    case "KillShell":
    case "KillBash":
      return { ...same("stopping a background command"), ask: null };
    case "Grep": {
      const pattern = words(input.pattern);
      return {
        text: pattern ? `searching for ${pattern}` : "searching",
        plain: "searching the code",
        ask: named("wants to search", pattern && `for ${pattern}`, "the code"),
      };
    }
    case "Glob":
      return call("finding", "find", words(input.pattern), "files");
    case "WebFetch":
      return call("reading", "read", host(input.url), "a web page");
    case "WebSearch": {
      const query = words(input.query);
      return call("searching", "search", query && `the web for ${query}`, "the web");
    }
    case "Task":
    case "Agent": {
      const what = words(input.description);
      return {
        text: what ? `delegating: ${lowerFirst(what)}` : "running a subagent",
        plain: "running a subagent",
        // Starting one needs no yes, but what it does then may.
        ask: same("has a subagent that waits for you"),
      };
    }
    case "TodoWrite":
      return { ...same("updating its to-do list"), ask: null };
    case "AskUserQuestion": {
      const [first] = Array.isArray(input.questions) ? input.questions : [];
      const question = words(isObj(first) ? first.question : null);
      const ask = "asks you a question";
      return {
        ...same("asking you a question"),
        ask: { text: question ? `asks “${question}”` : ask, plain: ask },
      };
    }
    case "ExitPlanMode":
      return { ...same("proposing a plan"), ask: same("wants your yes to its plan") };
    case "Skill": {
      const skill = words(input.skill);
      return call("using", "use", skill && `the skill ${skill}`, "a skill");
    }
    default: {
      const mcp = name.startsWith("mcp__");
      const tool = mcp ? (name.split("__").slice(2).join("__") || name).replace(/_/g, " ") : name;
      return call("using", "use", tool, mcp ? "a connector" : "a tool");
    }
  }
}

/** The action a transcript entry's last content block starts, or null. */
export function actionOf(o: Obj, t: number): Action | null {
  if (o.isApiErrorMessage === true) return null;
  const message = isObj(o.message) ? o.message : null;
  const blocks = message && Array.isArray(message.content) ? message.content : [];
  for (const block of blocks.toReversed()) {
    if (!isObj(block)) continue;
    if (block.type === "tool_use" && typeof block.name === "string") {
      const { text, plain } = toolPhrases(block.name, isObj(block.input) ? block.input : {});
      return { t, text, plain };
    }
    if (block.type === "text") return { t, text: "writing a reply", plain: "writing a reply" };
    if (block.type === "thinking" || block.type === "redacted_thinking") {
      return { t, text: "thinking", plain: "thinking" };
    }
  }
  return null;
}
