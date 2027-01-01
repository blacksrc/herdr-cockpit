// What an agent that waits for you wants. Claude Code writes each tool call to
// the transcript before it asks, and its result once it's done: of the latest
// message's calls, the first one without a result is the one it asks about.

import { toolPhrases, type Phrase } from "./doing.ts";

/** One tool call of an agent's main thread. */
export interface ToolCall {
  id: string;
  /** "wants to edit hub.ts", 'asks "Which one?"'; null for a tool that never asks. */
  ask: Phrase | null;
  /** Reads and searches rarely need a yes: with others open, it's not about this one. */
  rarely: boolean;
}

/** The calls of an agent's latest message. Once it writes a new one, all of these are done. */
export interface LatestCalls {
  message: string;
  /** When its last line was written, unix seconds. */
  t: number;
  calls: readonly ToolCall[];
  done: ReadonlySet<string>;
}

/**
 * Where you go next, out of the panes whose agents wait for you (the longest
 * wait first): to the first, or from one of them to the next, round and round.
 * Null when there's no other.
 */
export function nextWaiting(panes: readonly string[], at: string | null): string | null {
  const next = panes[(panes.indexOf(at ?? "") + 1) % panes.length];
  return next === undefined || next === at ? null : next;
}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const RARELY = new Set(["Read", "Grep", "Glob"]);

/** The tool call a transcript entry ends with, or null. */
export function callOf(o: Obj): ToolCall | null {
  const message = isObj(o.message) ? o.message : null;
  const block: unknown = Array.isArray(message?.content) ? message.content.at(-1) : null;
  if (!isObj(block) || block.type !== "tool_use") return null;
  const { id, name, input } = block;
  if (typeof id !== "string" || typeof name !== "string") return null;
  return { id, ask: toolPhrases(name, isObj(input) ? input : {}).ask, rarely: RARELY.has(name) };
}

/** The next line of a message: another call, or only text (`call` null). */
export function withCall(
  latest: LatestCalls | undefined,
  line: { message: string; t: number; call: ToolCall | null },
): LatestCalls {
  const { message, t, call } = line;
  // A transcript's older part is read after its end.
  if (latest && t < latest.t) return latest;
  const same = latest?.message === message ? latest : null;
  const calls = same?.calls ?? [];
  return {
    message,
    t,
    calls: call === null || calls.some((c) => c.id === call.id) ? calls : [...calls, call],
    done: same?.done ?? new Set(),
  };
}

/** Results came for these calls. */
export function withResults(latest: LatestCalls, ids: readonly string[]): LatestCalls {
  const own = ids.filter((id) => latest.calls.some((c) => c.id === id));
  return own.length === 0 ? latest : { ...latest, done: new Set([...latest.done, ...own]) };
}

/** What the agent asks for, if it waits for you now; null when the calls don't tell. */
export function askedFor(latest: LatestCalls | undefined): Phrase | null {
  const open = (latest?.calls ?? []).filter((c) => c.ask !== null && !latest?.done.has(c.id));
  return (open.find((c) => !c.rarely) ?? open[0])?.ask ?? null;
}
