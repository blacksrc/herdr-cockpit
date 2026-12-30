// What an agent is doing right now, from the latest line of its transcript:
// the tool it runs ("editing hub.ts", "running pnpm test"), or that it's
// writing a reply or thinking. Each phrase has a plain twin without names, for
// privacy mode ("editing a file").

/** An agent's latest action on its main thread. */
export interface Action {
  /** When it started, unix seconds. */
  t: number;
  /** "editing hub.ts", "running pnpm test", "writing a reply". */
  text: string;
  /** The same without file names, commands or searches: "editing a file". */
  plain: string;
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
function named(verb: string, what: string | null, thing: string): { text: string; plain: string } {
  return { text: `${verb} ${what ?? thing}`, plain: `${verb} ${thing}` };
}

/** A phrase with no names in it. */
function same(text: string): { text: string; plain: string } {
  return { text, plain: text };
}

/** What a tool call does, as a phrase and its plain twin. */
function toolAction(name: string, input: Obj): { text: string; plain: string } {
  switch (name) {
    case "Edit":
    case "MultiEdit":
      return named("editing", fileName(input.file_path), "a file");
    case "Write":
      return named("writing", fileName(input.file_path), "a file");
    case "Read":
      return named("reading", fileName(input.file_path), "a file");
    case "NotebookEdit":
      return named("editing", fileName(input.notebook_path), "a notebook");
    case "Bash": {
      // Claude says what a command is for; that reads better than the command.
      const why = words(input.description);
      const cmd = shell(input.command);
      return {
        text: why ? lowerFirst(why) : cmd ? `running ${cmd}` : "running a command",
        plain: "running a command",
      };
    }
    case "BashOutput":
      return same("checking a background command");
    case "KillShell":
    case "KillBash":
      return same("stopping a background command");
    case "Grep": {
      const pattern = words(input.pattern);
      return {
        text: pattern ? `searching for ${pattern}` : "searching",
        plain: "searching the code",
      };
    }
    case "Glob":
      return named("finding", words(input.pattern), "files");
    case "WebFetch":
      return named("reading", host(input.url), "a web page");
    case "WebSearch": {
      const query = words(input.query);
      return {
        text: query ? `searching the web for ${query}` : "searching the web",
        plain: "searching the web",
      };
    }
    case "Task":
    case "Agent": {
      const what = words(input.description);
      return {
        text: what ? `delegating: ${lowerFirst(what)}` : "running a subagent",
        plain: "running a subagent",
      };
    }
    case "TodoWrite":
      return same("updating its to-do list");
    case "AskUserQuestion":
      return same("asking you a question");
    case "ExitPlanMode":
      return same("proposing a plan");
    case "Skill":
      return named("using the skill", words(input.skill), "a skill");
    default:
      if (name.startsWith("mcp__")) {
        const tool = name.split("__").slice(2).join("__") || name;
        return { text: `using ${tool.replace(/_/g, " ")}`, plain: "using a connector" };
      }
      return { text: `using ${name}`, plain: "using a tool" };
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
      return { t, ...toolAction(block.name, isObj(block.input) ? block.input : {}) };
    }
    if (block.type === "text") return { t, text: "writing a reply", plain: "writing a reply" };
    if (block.type === "thinking" || block.type === "redacted_thinking") {
      return { t, text: "thinking", plain: "thinking" };
    }
  }
  return null;
}
