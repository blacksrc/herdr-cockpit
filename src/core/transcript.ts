// Token usage from Claude Code's transcripts (~/.claude/projects/**/*.jsonl).
//
// Transcripts can grow past 100 MB, and Herdr mods can only read whole files,
// so Cockpit runs TAIL_SCRIPT through exec(): it reads only the bytes added
// since the last offset, keeps whole lines (a line still being written waits
// for the next read) and prints only assistant lines that carry usage, and of a
// tool's result only whose it is.
//
// Claude Code writes one assistant message on several lines (one per content
// block), each with the same usage, so events are counted once per message id.

import { callOf, type ToolCall } from "./asking.ts";
import type { CountMode } from "./config.ts";
import { actionOf, type Action } from "./doing.ts";
import { limitHit, type LastTurn } from "./hold.ts";

/**
 * POSIX sh. Arguments: file, offset, cap, and an optional end offset to stop
 * before (0: the file's end). A negative offset starts that many bytes before
 * the end (a first look at a long file). Prints "#SIZE <size> <start> <length>",
 * the matching lines ("#DONE <ids>" for the results of tool calls), then
 * "#END <offset>", the offset just past the last whole line read.
 */
export const TAIL_SCRIPT = `f=$1; o=$2; cap=$3; e=\${4:-0}
s=$(wc -c < "$f") || exit 1
s=\${s##* }
case $o in -*) o=$((s + o)); [ "$o" -lt 0 ] && o=0 ;; esac
[ "$s" -lt "$o" ] && o=0
lim=$s; [ "$e" -gt 0 ] && [ "$e" -lt "$lim" ] && lim=$e
n=$((lim - o)); [ "$n" -gt "$cap" ] && n=$cap; [ "$n" -lt 0 ] && n=0
printf '#SIZE %s %s %s\\n' "$s" "$o" "$n"
[ "$n" -le 0 ] && exit 0
tail -c +$((o + 1)) "$f" | head -c "$n" | LC_ALL=C awk -v o="$o" -v n="$n" '
{ len = length($0) + 1; if (pos + len > n) exit; pos += len
  if (index($0, "\\"usage\\"") && index($0, "\\"assistant\\"")) print
  if (index($0, "\\"tool_use_id\\":\\"")) { ids = ""; rest = $0
    while (match(rest, /"tool_use_id":"[A-Za-z0-9_-]+"/)) {
      ids = ids " " substr(rest, RSTART + 15, RLENGTH - 16); rest = substr(rest, RSTART + RLENGTH) }
    if (ids != "") print "#DONE" ids } }
END { print "#END " (o + pos) }'
`;

export interface TailChunk {
  size: number;
  start: number;
  length: number;
  end: number;
  lines: string[];
}

export function parseTailOutput(stdout: string): TailChunk | null {
  const lines = stdout.split("\n");
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  const head = /^#SIZE (\d+) (\d+) (\d+)$/.exec(lines[0] ?? "");
  if (!head) return null;
  const [size, start, length] = [Number(head[1]), Number(head[2]), Number(head[3])];
  if (length === 0) return { size, start, length, end: start, lines: [] };
  const tail = /^#END (\d+)$/.exec(lines[lines.length - 1] ?? "");
  if (!tail || lines.length < 2) return null;
  return { size, start, length, end: Number(tail[1]), lines: lines.slice(1, -1) };
}

/** The tool calls a line of it says are done; null for any other line. */
export function doneCalls(line: string): string[] | null {
  return line.startsWith("#DONE ") ? line.slice(6).split(" ") : null;
}

/** Where the next read starts. A line longer than `cap` is skipped rather than read forever. */
export function nextOffset(chunk: TailChunk, cap: number): number {
  if (chunk.end > chunk.start) return chunk.end;
  if (chunk.length >= cap) return chunk.start + chunk.length;
  return chunk.start;
}

export interface UsageEvent {
  /** The message id: Claude Code repeats each message's usage on several lines. */
  id: string;
  /** Milliseconds since the epoch. */
  t: number;
  model: string | null;
  sidechain: boolean;
  input: number;
  cacheCreate: number;
  cacheRead: number;
  output: number;
  /** How many of `cacheCreate` the cache keeps for an hour, not 5 minutes. */
  cacheHour?: number;
}

function n(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** What one assistant line tells: its usage, and how the turn went on the main thread. */
export interface AssistantLine {
  usage: UsageEvent | null;
  /** Null for a subagent's line (a sidechain) or one without a time. */
  turn: LastTurn | null;
  /** What it started doing (a tool, a reply, thinking); main-thread lines only. */
  action: Action | null;
  /** The message this is a line of, and the tool call on it; main-thread lines only. */
  part: { message: string; t: number; call: ToolCall | null } | null;
}

export function parseAssistantLine(line: string): AssistantLine | null {
  let o: unknown;
  try {
    o = JSON.parse(line);
  } catch {
    return null;
  }
  if (!isObj(o) || o.type !== "assistant") return null;
  const t = typeof o.timestamp === "string" ? Date.parse(o.timestamp) : Number.NaN;
  const main = Number.isFinite(t) && o.isSidechain !== true;
  const turn = main ? { t: t / 1000, limit: limitHit(o) } : null;
  const message = isObj(o.message) && typeof o.message.id === "string" ? o.message.id : null;
  return {
    usage: usageOf(o, t),
    turn,
    action: main ? actionOf(o, t / 1000) : null,
    part: main && message !== null ? { message, t: t / 1000, call: callOf(o) } : null,
  };
}

export function parseUsageLine(line: string): UsageEvent | null {
  return parseAssistantLine(line)?.usage ?? null;
}

function usageOf(o: Obj, t: number): UsageEvent | null {
  const m = o.message;
  if (!isObj(m) || !isObj(m.usage)) return null;
  const u = m.usage;
  if (!Number.isFinite(t)) return null;
  const id =
    typeof m.id === "string"
      ? m.id
      : typeof o.requestId === "string"
        ? o.requestId
        : typeof o.uuid === "string"
          ? o.uuid
          : null;
  if (!id) return null;
  const hour = isObj(u.cache_creation) ? n(u.cache_creation.ephemeral_1h_input_tokens) : 0;
  return {
    id,
    t,
    model: typeof m.model === "string" ? m.model : null,
    sidechain: o.isSidechain === true,
    input: n(u.input_tokens),
    cacheCreate: n(u.cache_creation_input_tokens),
    cacheRead: n(u.cache_read_input_tokens),
    output: n(u.output_tokens),
    cacheHour: hour,
  };
}

export interface TokenCounts {
  input: number;
  cacheCreate: number;
  cacheRead: number;
  output: number;
}

/** The tokens a message counts for: new ones (no cache reads), all, or output only. */
export function countTokens(e: TokenCounts, mode: CountMode): number {
  if (mode === "output") return e.output;
  const fresh = e.input + e.cacheCreate + e.output;
  return mode === "all" ? fresh + e.cacheRead : fresh;
}

/**
 * Which transcripts to read in one pass, at most `cap`. The hot ones come
 * first (new, behind, or a working agent's), up to three quarters of the cap;
 * the rest take turns from `turn`, so with more transcripts than a pass
 * reads, every one still comes up. Returns where the next turn starts.
 */
export function readOrder(
  files: readonly string[],
  hot: ReadonlySet<string>,
  turn: number,
  cap: number,
): { files: string[]; next: number } {
  if (files.length <= cap) return { files: [...files], next: 0 };
  const first = files.filter((f) => hot.has(f)).slice(0, cap - Math.ceil(cap / 4));
  const chosen = new Set(first);
  const rest = files.filter((f) => !chosen.has(f));
  const room = cap - first.length;
  const start = rest.length > 0 ? turn % rest.length : 0;
  const turnFiles = [...rest.slice(start), ...rest.slice(0, start)].slice(0, room);
  return {
    files: [...first, ...turnFiles],
    next: rest.length > 0 ? (start + turnFiles.length) % rest.length : 0,
  };
}

/**
 * The session a transcript belongs to: its own name (<session>.jsonl), or for
 * a subagent's, the session folder it sits in (<session>/subagents/…).
 */
export function sessionOfTranscript(path: string): string | null {
  const parts = path.split("/");
  const name = parts[parts.length - 1] ?? "";
  if (!name.endsWith(".jsonl")) return null;
  const sub = parts.lastIndexOf("subagents");
  if (sub > 0) return parts[sub - 1] || null;
  return name.slice(0, -".jsonl".length) || null;
}

/**
 * Whether a path a reading names is a transcript Cockpit may read: a .jsonl
 * file inside Claude Code's projects folder, with no way out of it. Readings
 * are files any program of yours could write, so their paths aren't trusted.
 */
export function isTranscriptPath(path: string, claudeDir: string): boolean {
  const projects = `${claudeDir.replace(/\/+$/, "")}/projects/`;
  return (
    path.startsWith(projects) &&
    path.endsWith(".jsonl") &&
    !path.split("/").some((part) => part === ".." || part === ".")
  );
}
