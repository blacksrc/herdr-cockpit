// The Logbook page: where your use went, by project and by conversation, and
// the one habit whose change would save the most. All from logbook.json (see
// logbook.ts), and as shares: Anthropic doesn't say how it counts a limit.

import { formatDate, formatPercent, formatTokens } from "./format.ts";
import { dayKey, lastDays } from "./history.ts";
import {
  BIG,
  folderOf,
  nothingSpent,
  OTHERS,
  spentOn,
  type Conversation,
  type Logbook,
  type Spent,
} from "./logbook.ts";

/** How far back "Where it went" looks, in days with today's. */
export const SPANS = { today: 1, week: 7, month: 30 } as const;
export type Span = keyof typeof SPANS;
export type By = "projects" | "conversations";

export const SPAN_CHOICES: ReadonlyArray<{ value: Span; label: string }> = [
  { value: "today", label: "Today" },
  { value: "week", label: "7 days" },
  { value: "month", label: "30 days" },
];
export const BY_CHOICES: ReadonlyArray<{ value: By; label: string }> = [
  { value: "projects", label: "Projects" },
  { value: "conversations", label: "Conversations" },
];

/** What the page is asked for. */
export interface Ask {
  span: Span;
  by: By;
  /** A project that was clicked (its `Folder.key`): only its conversations show. */
  project: string | null;
  /** Every line, not only the first ones. */
  all: boolean;
}

export const FIRST_ASK: Ask = { span: "month", by: "projects", project: null, all: false };

/** What the page needs to know besides the logbook. */
export interface Around {
  now: number;
  /** The person's home folder. */
  home: string;
  privacy: boolean;
  /** The pane of each session open in Herdr. */
  open: ReadonlyMap<string, string>;
}

/** What a click on a line does. */
export type Go =
  | { kind: "project"; project: string }
  | { kind: "focus"; pane: string }
  | { kind: "copy"; command: string }
  | { kind: "all"; all: boolean };

export interface LogbookRow {
  id: string;
  name: string;
  /** A conversation's second line: its project, and when it was last used. */
  note: string | null;
  /** What made it dear, in place of when: "71% over 200k tokens". */
  warn: string | null;
  /** "19%". */
  label: string;
  /** Of the biggest line's. */
  fraction: number;
  tip: string;
  go: Go | null;
}

export interface LogbookView {
  /** The project it shows by itself; null for all of them. */
  project: string | null;
  rows: LogbookRow[];
  /** What to say without any. */
  empty: string;
  /** "Save up to 18%", and how. */
  tip: { save: string; how: string } | null;
}

/** Still reading the past month the first time, nothing to show yet, or the page. */
export type LogbookModel =
  | { state: "counting" | "nothing"; view: null }
  | { state: "ready"; view: LogbookView };

export const HOW_WEIGHED =
  "Tokens weigh what they cost on Claude's API: a big model's more than a small one's, those of an answer most, and those read again from the cache least. It's an estimate, since Anthropic doesn't say how it counts your limits.";

/** Lines shown at first; with one more than that, all of them. */
const MOST_ROWS = 8;
/** A conversation gets a warning when this much of it was used while it was big, or it went cold this often. */
const WARN_BIG = 0.25;
const WARN_BREAKS = 2;
/** What's worth a tip: that much of all use. */
const TIP_LONG = 0.1;
const TIP_COLD = 0.05;

/** "19%", "<1%". */
const percent = (share: number): string =>
  share > 0 && share < 0.005 ? "<1%" : formatPercent(share * 100);

// ---- projects ----------------------------------------------------------------------------

/** One or more of the logbook's projects that belong together, by what they're called. */
interface Folder {
  key: string;
  name: string;
  /** Null when no transcript named it. */
  dir: string | null;
}

const lastPart = (dir: string): string => dir.slice(dir.lastIndexOf("/") + 1);
const HERDRS = "/.herdr/worktrees/";

/**
 * The folder a project belongs to: a worktree goes with what it was made from.
 * Claude Code keeps its worktrees in there, Herdr in a folder with that name.
 */
function rootOf(dir: string, dirs: readonly string[]): string {
  const inside = dir.indexOf("/.claude/worktrees/");
  if (inside > 0) return dir.slice(0, inside);
  const at = dir.indexOf(HERDRS);
  if (at < 0) return dir;
  const repo = dir.slice(at + HERDRS.length).split("/")[0] ?? "";
  const made = dirs.find((d) => !d.includes(HERDRS) && lastPart(d) === repo);
  return made ?? `${dir.slice(0, at)}${HERDRS}${repo}`;
}

/** Each project id's folder. Two with the same name get their parent's in front. */
function foldersOf(b: Logbook, { home, privacy }: Around): Map<string, Folder> {
  const projects = Object.entries(b.projects);
  const dirs = projects.flatMap(([, p]) => (p.dir === null ? [] : [p.dir]));
  const roots = projects.map(([folder, p]) => ({
    id: p.id,
    dir: p.dir === null ? null : rootOf(p.dir, dirs),
    // Without its path, what Claude Code made of it: "-home-me-shop".
    key: p.dir === null ? folder : rootOf(p.dir, dirs),
  }));
  const keys = [...new Set(roots.map((r) => r.key))];
  const inHome = folderOf(`${home}/`);
  const nameOf = (key: string): string => {
    if (key === home) return "~";
    if (key.startsWith(inHome)) return key.slice(inHome.length);
    const name = lastPart(key) || key;
    const twin = keys.some((k) => k !== key && lastPart(k) === name);
    return twin ? key.split("/").slice(-2).join("/") : name;
  };
  const folders = new Map<string, Folder>();
  for (const { id, key, dir } of roots) {
    const name = privacy ? `Project ${keys.indexOf(key) + 1}` : nameOf(key);
    folders.set(id, { key, name, dir });
  }
  folders.set(OTHERS, { key: OTHERS, name: "Smaller projects", dir: null });
  return folders;
}

interface Total {
  folder: Folder;
  weight: number;
  tokens: number;
  days: number;
}

/** What each folder used on these days. */
function totalsOf(
  b: Logbook,
  folders: ReadonlyMap<string, Folder>,
  days: readonly string[],
): Map<string, Total> {
  const totals = new Map<string, Total>();
  for (const day of days) {
    const seen = new Set<string>();
    for (const [id, [weight, tokens]] of Object.entries(b.days[day] ?? {})) {
      const folder = folders.get(id);
      if (!folder) continue;
      const total = totals.get(folder.key) ?? { folder, weight: 0, tokens: 0, days: 0 };
      totals.set(folder.key, total);
      total.weight += weight;
      total.tokens += tokens;
      if (!seen.has(folder.key)) total.days += 1;
      seen.add(folder.key);
    }
  }
  return totals;
}

// ---- lines --------------------------------------------------------------------------------

interface Line extends Omit<LogbookRow, "label" | "fraction" | "tip"> {
  weight: number;
  tip: (name: string) => string;
}

/**
 * The biggest lines first, up to MOST_ROWS and one for the rest of `total`.
 * With `hidden` they're called that and a number.
 */
function rowsOf(
  lines: readonly Line[],
  total: number,
  all: boolean,
  hidden: string | null,
): LogbookRow[] {
  // A few tokens of a small model weigh nothing once they're saved.
  const used = lines.filter((l) => l.weight > 0).toSorted((a, b) => b.weight - a.weight);
  const top = used[0]?.weight ?? 1;
  const many = used.length > MOST_ROWS + 1;
  const shown = many && !all ? used.slice(0, MOST_ROWS) : used;
  const rows = shown.map(({ weight, tip, ...line }, i) => {
    const name = hidden === null ? line.name : `${hidden} ${i + 1}`;
    const share = { label: percent(weight / total), fraction: weight / top };
    return { ...line, ...share, name, tip: tip(name) };
  });
  if (!many) return rows;
  const rest = Math.max(0, total - shown.reduce((sum, l) => sum + l.weight, 0));
  const more = {
    id: "all",
    name: all ? "Show fewer" : `${used.length - MOST_ROWS} more`,
    note: null,
    warn: null,
    label: all ? "" : percent(rest / total),
    fraction: 0,
    tip: all ? "Show only the biggest" : "Show all of them",
    go: { kind: "all", all: !all },
  } as const;
  return [...rows, more];
}

function projectLine({ folder, weight, tokens, days }: Total, around: Around): Line {
  const { dir, key } = folder;
  const where =
    dir === null || around.privacy
      ? folder.name
      : dir.startsWith(`${around.home}/`)
        ? `~${dir.slice(around.home.length)}`
        : dir;
  const used = `${formatTokens(tokens)} new tokens on ${days === 1 ? "one day" : `${days} days`}`;
  return {
    id: key,
    name: folder.name,
    note: null,
    warn: null,
    weight,
    tip: () =>
      key === OTHERS
        ? `${used}, in projects too small to list.`
        : `${where}: ${used}. Click for its conversations.`,
    go: key === OTHERS ? null : { kind: "project", project: key },
  };
}

/** "today", "yesterday", "Tue 22 Dec". */
function lastUsed(at: number, now: number): string {
  const day = dayKey(at);
  const [yesterday, today] = lastDays(now, 2).map(dayKey);
  return day === today ? "today" : day === yesterday ? "yesterday" : formatDate(at);
}

/** What made a conversation dear, if something did: its line's words, and the whole story. */
function warningOf(spent: Spent): { warn: string; why: string } | null {
  const big = spent.big / spent.all;
  const cold = spent.breaks >= WARN_BREAKS;
  if (cold && (big < WARN_BIG || spent.cold > spent.long)) {
    return {
      warn: `went cold ${spent.breaks} times`,
      why: `${spent.breaks} times it was left until the cache had let go of it, and then written there again in full.`,
    };
  }
  if (big < WARN_BIG) return null;
  return {
    warn: `${percent(big)} over ${formatTokens(BIG)} tokens`,
    why: `${percent(big)} of it went to messages sent when it was over ${formatTokens(BIG)} tokens long: each one reads all of that again.`,
  };
}

const quoted = (path: string): string => `'${path.replaceAll("'", "'\\''")}'`;

/** What opens a closed conversation again, in the folder it belongs to. */
function resumeCommand(session: string, dir: string | null): string | null {
  // It's a file's name: nothing but an id goes into a command.
  if (!/^[\w-]+$/.test(session)) return null;
  const command = `claude --resume ${session}`;
  return dir === null ? command : `cd ${quoted(dir)} && ${command}`;
}

function conversationLine(
  session: string,
  c: Conversation,
  spent: Spent,
  folder: Folder | undefined,
  dir: string | null,
  inProject: boolean,
  around: Around,
): Line {
  const when = lastUsed(c.at, around.now);
  const warning = warningOf(spent);
  const pane = around.open.get(session);
  const command = resumeCommand(session, dir);
  const go: Go | null = pane
    ? { kind: "focus", pane }
    : command === null
      ? null
      : { kind: "copy", command };
  const click = pane
    ? " Click to jump to it."
    : command === null
      ? ""
      : " Click to copy the command that opens it again.";
  const from = inProject ? [] : [folder?.name ?? "?"];
  return {
    id: session,
    name: c.title ?? "Untitled",
    note: (warning ? from : [...from, when]).join(" · "),
    warn: warning?.warn ?? null,
    weight: spent.all,
    tip: (name) => `${name}, last used ${when}.${warning ? ` ${warning.why}` : ""}${click}`,
    go,
  };
}

/** The one habit whose change would save the most, if it's worth a word. */
function tipOf(sum: Spent, total: number): LogbookView["tip"] {
  const long = sum.long / total;
  const cold = sum.cold / total;
  if (long >= TIP_LONG && long >= cold) {
    return {
      save: `Save up to ${percent(long)}`,
      how: "Long conversations are read again for every message. Start a new one for a new task, or type /compact.",
    };
  }
  if (cold < TIP_COLD) return null;
  return {
    save: `Save up to ${percent(cold)}`,
    how: "After a long break the whole conversation is written to the cache again. Type /compact before one, or start a new conversation after it.",
  };
}

const NOTHING: Readonly<Record<Span, string>> = {
  today: "Nothing used today yet.",
  week: "Nothing used in the last 7 days.",
  month: "Nothing used in the last 30 days.",
};

export function logbookModel(b: Logbook | null, ask: Ask, around: Around): LogbookModel {
  if (b === null || !b.scanned) return { state: "counting", view: null };
  if (Object.keys(b.days).length === 0) return { state: "nothing", view: null };
  const folders = foldersOf(b, around);
  const picked = [...folders.values()].find((f) => f.key === ask.project) ?? null;
  const days = lastDays(around.now, SPANS[ask.span]).map(dayKey);
  const totals = totalsOf(b, folders, days);
  const total = picked
    ? (totals.get(picked.key)?.weight ?? 0)
    : [...totals.values()].reduce((sum, t) => sum + t.weight, 0);

  // A worktree's conversation opens again only in the worktree.
  const dirs = new Map(Object.values(b.projects).map((p) => [p.id, p.dir]));
  const sum = nothingSpent();
  const lines: Line[] = [];
  for (const [session, c] of Object.entries(b.conversations)) {
    const folder = folders.get(c.project);
    if (picked && folder?.key !== picked.key) continue;
    const spent = spentOn(c, days);
    if (spent.all <= 0) continue;
    sum.long += spent.long;
    sum.cold += spent.cold;
    const dir = dirs.get(c.project) ?? null;
    lines.push(conversationLine(session, c, spent, folder, dir, picked !== null, around));
  }
  const byProject = picked === null && ask.by === "projects";
  const rows = byProject
    ? rowsOf(
        [...totals.values()].map((t) => projectLine(t, around)),
        total,
        ask.all,
        null,
      )
    : rowsOf(lines, total, ask.all, around.privacy ? "Conversation" : null);
  return {
    state: "ready",
    view: {
      project: picked?.name ?? null,
      rows,
      empty: NOTHING[ask.span],
      tip: ask.span === "today" || total <= 0 ? null : tipOf(sum, total),
    },
  };
}
