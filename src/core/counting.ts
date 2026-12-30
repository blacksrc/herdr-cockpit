// Reading transcripts for what Cockpit counts and keeps: daily use (history.ts)
// and the logbook (logbook.ts).
//
// Transcripts reach 100 MB and more, and Herdr's QuickJS is slow at JSON, so
// COUNT_SCRIPT reads them outside Herdr and prints only a few words per
// message. How far each one was counted is a byte offset, kept under a hash of
// its path, so nothing is counted twice across restarts.

import { sessionOfTranscript, type UsageEvent } from "./transcript.ts";

/** Message ids kept per transcript: one message's lines can straddle two reads. */
const LAST_IDS = 4;
/** Transcripts that didn't grow for this many days are forgotten. */
const FORGET_DAYS = 15;
/** Transcripts kept track of, those that grew last: Herdr doesn't read a file over 1 MiB. */
const MOST_MARKS = 3000;
const DAY_SEC = 86_400;

/**
 * POSIX sh. Arguments: file, offset, cap, and an optional end offset to stop
 * before (0: the file's end). Prints "#SIZE <size> <start> <length>", then one
 * line per assistant message line with usage, "<timestamp> <message id> <input>
 * <cache writes> <cache reads> <output> <model> <cache writes kept an hour>"
 * ("-" with no model); then a "#DIR <JSON string>" for each folder these lines
 * name, a "#TITLE <the transcript's line>" for the last title of each kind,
 * and "#END <offset>", the offset just past the last whole line read. A file
 * shorter than the offset is read from its start.
 *
 * Only a line whose first "role" is the assistant's counts (a user line can
 * carry a subagent's usage in its tool result). The usage is the line's last
 * "usage" object, read key by key at its own depth (its "iterations" repeat
 * the same keys); the time and the folder are the line's last "timestamp" and
 * "cwd" (the top-level ones follow the message); the model is the line's first
 * (it comes before what the message says). Checked against Claude Code's
 * transcripts with a JSON parser: the same totals, day by day and model by model.
 */
export const COUNT_SCRIPT = `f=$1; o=$2; cap=$3; e=\${4:-0}
s=$(wc -c < "$f") || exit 1
s=\${s##* }
[ "$s" -lt "$o" ] && o=0
lim=$s; [ "$e" -gt 0 ] && [ "$e" -lt "$lim" ] && lim=$e
n=$((lim - o)); [ "$n" -gt "$cap" ] && n=$cap; [ "$n" -lt 0 ] && n=0
printf '#SIZE %s %s %s\\n' "$s" "$o" "$n"
[ "$n" -le 0 ] && exit 0
tail -c +$((o + 1)) "$f" | head -c "$n" | LC_ALL=C awk -v o="$o" -v n="$n" '
function lastAt(t,   i, j, rest) {
  i = 0; rest = $0
  while ((j = index(rest, t)) > 0) { i += j; rest = substr(rest, j + 1) }
  return i
}
function valueAt(i, most,   v) { v = substr($0, i, most); return substr(v, 1, index(v, "\\"") - 1) }
function usage(p,   seg, m, i, c, d, str, esc, k0, key, v) {
  seg = substr($0, p, 4000); m = length(seg)
  d = 0; str = 0; esc = 0; key = ""
  ui = uc = ur = uo = -1; uh = 0
  for (i = 1; i <= m; i++) {
    c = substr(seg, i, 1)
    if (str) {
      if (esc) esc = 0
      else if (c == "\\\\") esc = 1
      else if (c == "\\"") { str = 0; if (d == 1 || d == 2) key = substr(seg, k0, i - k0) }
      continue
    }
    if (c == "\\"") { str = 1; k0 = i + 1 }
    else if (c == "{" || c == "[") d++
    else if (c == "}" || c == "]") { d--; if (d == 0) return 1 }
    else if (c == ":" && key != "") {
      v = substr(seg, i + 1, 24); sub(/^ +/, "", v)
      if (match(v, /^[0-9]+/)) {
        v = substr(v, 1, RLENGTH) + 0
        if (d == 2) { if (key == "ephemeral_1h_input_tokens") uh = v }
        else if (key == "input_tokens") ui = v
        else if (key == "cache_creation_input_tokens") uc = v
        else if (key == "cache_read_input_tokens") ur = v
        else if (key == "output_tokens") uo = v
      }
      key = ""
    }
    else if (c == ",") key = ""
  }
  return 0
}
{ len = length($0) + 1; if (pos + len > n) exit; pos += len
  if (len < 4000) {
    kind = substr($0, 1, 60)
    if (index(kind, "\\"type\\":\\"ai-title\\"")) title = $0
    else if (index(kind, "\\"type\\":\\"custom-title\\"")) named = $0
  }
  if (!index($0, "\\"usage\\"") || !index($0, "\\"assistant\\"")) next
  r = index($0, "\\"role\\":\\""); if (!r || substr($0, r + 8, 10) != "assistant\\"") next
  u = lastAt("\\"usage\\":{"); if (!u || !usage(u + 8) || (ui < 0 && uo < 0)) next
  t = lastAt("\\"timestamp\\":\\""); if (!t) next
  ts = valueAt(t + 13, 200)
  i = index($0, "\\"id\\":\\"msg_"); id = i ? valueAt(i + 6, 200) : ""
  if (id == "") { i = index($0, "\\"requestId\\":\\""); if (i) id = valueAt(i + 13, 200) }
  if (id == "") { i = index($0, "\\"uuid\\":\\""); if (i) id = valueAt(i + 8, 200) }
  if (id == "" || ts == "") next
  i = index($0, "\\"model\\":\\""); m = i ? valueAt(i + 9, 200) : ""; gsub(/[^!-~]/, "_", m)
  print ts, id, (ui < 0 ? 0 : ui), (uc < 0 ? 0 : uc), (ur < 0 ? 0 : ur), (uo < 0 ? 0 : uo), (m == "" ? "-" : m), uh
  i = lastAt("\\"cwd\\":\\""); dir = i ? valueAt(i + 7, 2000) : ""
  if (dir != "" && !(dir in had) && dirs < 20) { had[dir] = 1; list[dirs++] = dir }
}
END {
  for (i = 0; i < dirs; i++) print "#DIR \\"" list[i] "\\""
  if (title != "") print "#TITLE " title
  if (named != "") print "#TITLE " named
  print "#END " (o + pos)
}'
`;

/** What a read of a transcript found. */
export interface Found {
  events: UsageEvent[];
  /** The folders Claude Code worked in, the first one first. */
  dirs: string[];
  /** The last title Claude Code gave the conversation, and the last its person did (/rename). */
  title: string | null;
  named: string | null;
}

function tokensOf(s: string | undefined): number {
  const v = Number(s);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/** A message's line in COUNT_SCRIPT's output. */
function eventOf(line: string): UsageEvent | null {
  const f = line.split(" ");
  if (f.length !== 8) return null;
  const [ts = "", id = ""] = f;
  const model = f[6] ?? "-";
  const t = Date.parse(ts);
  if (!Number.isFinite(t) || id === "") return null;
  return {
    id,
    t,
    model: model === "-" ? null : model,
    sidechain: false,
    input: tokensOf(f[2]),
    cacheCreate: tokensOf(f[3]),
    cacheRead: tokensOf(f[4]),
    output: tokensOf(f[5]),
    cacheHour: tokensOf(f[7]),
  };
}

function parsed(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** The lines COUNT_SCRIPT prints between its first and its last. */
export function parseFound(lines: readonly string[]): Found {
  const found: Found = { events: [], dirs: [], title: null, named: null };
  for (const line of lines) {
    if (line.startsWith("#DIR ")) {
      const dir = parsed(line.slice(5));
      if (typeof dir === "string") found.dirs.push(dir);
    } else if (line.startsWith("#TITLE ")) {
      const o = parsed(line.slice(7));
      if (!isObj(o)) continue;
      if (typeof o.aiTitle === "string") found.title = o.aiTitle;
      if (typeof o.customTitle === "string") found.named = o.customTitle;
    } else {
      const e = eventOf(line);
      if (e !== null) found.events.push(e);
    }
  }
  return found;
}

/** A key for a longer text (cyrb53: 53 bits in base 36, so 11 letters at most). */
export function keyOf(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** How a message's id is kept: a long one by its key, a short one (or a key) as it is. */
const shortId = (id: string): string => (id.length > 11 ? keyOf(id) : id);

/** What a transcript goes by in Cockpit's files, and what its path tells. */
export interface Transcript {
  /** Of its path, so no file names it. */
  key: string;
  session: string | null;
  /** Its folder in Claude Code's projects folder: the project's path with a "-" for all but letters and digits. */
  folder: string;
  /** A subagent's, in its session's folder. */
  subagent: boolean;
}

export function transcriptAt(path: string): Transcript {
  const parts = path.split("/");
  const sub = parts.lastIndexOf("subagents");
  return {
    key: keyOf(path),
    session: sessionOfTranscript(path),
    folder: parts[sub > 1 ? sub - 2 : parts.length - 2] ?? "",
    subagent: sub > 1,
  };
}

/** How far a transcript was counted. */
export interface FileMark {
  /** The byte offset just past the last line counted. */
  at: number;
  /** The last few message ids counted in it (see `shortId`). */
  last: string[];
  /** Messages before this moment (unix seconds) aren't counted: a transcript found after the first scan may start with ones copied from another. */
  from: number;
  /** When it last grew, unix seconds. */
  grew: number;
  /** For the logbook: when its last message was (unix seconds), and how many tokens long the conversation was then. */
  t?: number;
  context?: number;
}

/** By `Transcript.key`. */
export type Marks = Record<string, FileMark>;

/** Ids counted already: this run's, or this pass's. */
export interface Seen {
  has(id: string): boolean;
  add(id: string): unknown;
}

/**
 * Moves a transcript's mark to `next`, and picks the messages of that read
 * that count: not one counted before (its other lines, or `seen`), nor one
 * before the mark's `from`, which is set when the mark is made.
 */
export function newEvents(
  marks: Marks,
  key: string,
  events: readonly UsageEvent[],
  next: number,
  now: number,
  from: number,
  seen?: Seen,
): UsageEvent[] {
  const mark = marks[key] ?? { at: 0, last: [], from, grew: now };
  const last = [...mark.last];
  const fresh: UsageEvent[] = [];
  for (const e of events) {
    const id = shortId(e.id);
    if (last.includes(id) || seen?.has(e.id)) continue;
    seen?.add(e.id);
    last.push(id);
    if (last.length > LAST_IDS) last.shift();
    if (e.t / 1000 >= mark.from) fresh.push(e);
  }
  marks[key] = {
    ...mark,
    at: Math.max(mark.at, next),
    last,
    grew: next > mark.at ? now : mark.grew,
  };
  return fresh;
}

/** What didn't grow, or wasn't seen, since then is forgotten. */
export const forgottenBefore = (now: number): number => now - FORGET_DAYS * DAY_SEC;

/** True when there were too many, and not only the old ones went. */
export function pruneMarks(marks: Marks, now: number): boolean {
  const stale = forgottenBefore(now);
  for (const [key, m] of Object.entries(marks)) if (m.grew < stale) delete marks[key];
  const left = Object.entries(marks);
  const over = left.length - MOST_MARKS;
  if (over <= 0) return false;
  const first = left.toSorted(([, a], [, b]) => a.grew - b.grew).slice(0, over);
  for (const [key] of first) delete marks[key];
  return true;
}

// ---- reading the files Cockpit keeps ------------------------------------------------------

export type Obj = Record<string, unknown>;

export function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** A number of something: zero for anything else. */
export function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0;
}

/** An object's entries that are objects themselves. */
export function entries(v: unknown): Array<[string, Obj]> {
  return isObj(v) ? Object.entries(v).filter((e): e is [string, Obj] => isObj(e[1])) : [];
}

export function marksOf(v: unknown): Marks {
  const marks: Marks = {};
  for (const [key, m] of entries(v)) {
    const last = Array.isArray(m.last)
      ? m.last
          .filter((x): x is string => typeof x === "string")
          .slice(-LAST_IDS)
          .map(shortId)
      : [];
    marks[key] = {
      at: num(m.at),
      last,
      from: num(m.from),
      grew: num(m.grew),
      ...(typeof m.t === "number" ? { t: num(m.t), context: num(m.context) } : {}),
    };
  }
  return marks;
}
