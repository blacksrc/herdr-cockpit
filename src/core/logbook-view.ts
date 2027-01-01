// The Logbook page: the year (logbook-year.ts), then where your use went, by
// project and by conversation, and the one habit whose change would save the
// most. All from logbook.json (see logbook.ts), and as shares: Anthropic
// doesn't say how it counts a limit.

import { formatDate, formatShare, formatTokens } from "./format.ts";
import { dayKey, dayStart, lastDays, oldestKey } from "./history.ts";
import { foldersOf, totalsOf, type Folder, type Total } from "./logbook-folders.ts";
import { yearView, type YearAsk, type YearView } from "./logbook-year.ts";
import { BIG, OTHERS, spentOn, type Conversation, type Logbook, type Spent } from "./logbook.ts";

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

/** What the page is asked for. A day that was clicked goes before the span. */
export interface Ask extends YearAsk {
  span: Span;
  by: By;
  /** A project that was clicked (its `Folder.key`): only its days and conversations show. */
  project: string | null;
  /** Every line, not only the first ones. */
  all: boolean;
}

export const FIRST_ASK: Ask = {
  span: "month",
  by: "projects",
  project: null,
  all: false,
  day: null,
  whole: false,
};

/** What the page needs to know besides the logbook. */
export interface Around {
  now: number;
  /** The person's home folder. */
  home: string;
  privacy: boolean;
  /** The pane of each session open in Herdr. */
  open: ReadonlyMap<string, string>;
  /** False for a window too low for the whole year with something under it: it shows four months. */
  tall?: boolean;
}

/** What a click on a line does. */
export type Go =
  | { kind: "project"; project: string }
  | { kind: "conversations" }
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
  year: YearView;
  /** Whether there's a choice between four months and the whole year. */
  wider: boolean;
  /** The project it shows by itself; null for all of them. */
  project: string | null;
  /** The day it shows by itself, "Tue 22 Dec"; null for the span asked for. */
  day: string | null;
  /** Whether there's a choice between projects and conversations. */
  choice: boolean;
  rows: LogbookRow[];
  /** What to say without any. */
  empty: string;
  /** "Save up to 18%", how, and where the most of it is. */
  tip: Tip | null;
}

export interface Tip {
  save: string;
  how: string;
  /** "In “Checkout” alone it's 9%." */
  where: string;
  /** What to do about it with a click: go to it, or see them all; null when they're listed already. */
  act: { label: string; said: string; go: Go } | null;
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
/** An open conversation with this much of it goes before a bigger one that's closed. */
const TIP_OPEN = 0.02;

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
    const share = { label: formatShare(weight / total), fraction: weight / top };
    return { ...line, ...share, name, tip: tip(name) };
  });
  if (!many) return rows;
  const rest = Math.max(0, total - shown.reduce((sum, l) => sum + l.weight, 0));
  const more = {
    id: "all",
    name: all ? "Show fewer" : `${used.length - MOST_ROWS} more`,
    note: null,
    warn: null,
    label: all ? "" : formatShare(rest / total),
    fraction: 0,
    tip: all ? "Show only the biggest" : "Show all of them",
    go: { kind: "all", all: !all },
  } as const;
  return [...rows, more];
}

function projectLine(
  { folder, weight, tokens, days }: Total,
  around: Around,
  oneDay: boolean,
  talks: boolean,
): Line {
  const { dir, key } = folder;
  const where =
    dir === null || around.privacy
      ? folder.name
      : dir.startsWith(`${around.home}/`)
        ? `~${dir.slice(around.home.length)}`
        : dir;
  const when = oneDay ? "" : ` on ${days === 1 ? "one day" : `${days} days`}`;
  const used = `${formatTokens(tokens)} new tokens${when}`;
  return {
    id: key,
    name: folder.name,
    note: null,
    warn: null,
    weight,
    tip: () =>
      key === OTHERS
        ? `${used}, in projects too small to list.`
        : `${where}: ${used}. Click for its ${talks ? "conversations" : "days"}.`,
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
    warn: `${formatShare(big)} over ${formatTokens(BIG)} tokens`,
    why: `${formatShare(big)} of it went to messages sent when it was over ${formatTokens(BIG)} tokens long: each one reads all of that again.`,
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

/** A conversation as the tip sees it. */
interface Talk {
  name: string | null;
  spent: Spent;
  /** Where it's open in Herdr. */
  pane: string | undefined;
}

const HABITS = {
  long: "Long conversations are read again for every message. Start a new one for a new task, or type /compact.",
  cold: "After a long break the whole conversation is written to the cache again. Type /compact before one, or start a new conversation after it.",
};

/**
 * The one habit whose change would save the most, if it's worth a word, and the
 * conversation to begin with: one that's open now, since something can be done
 * about it, or else the one with the biggest part. `listed`: they're all on the
 * page already.
 */
function tipOf(talks: readonly Talk[], total: number, listed: boolean): Tip | null {
  const shareOf = (habit: "long" | "cold", of = talks): number =>
    of.reduce((sum, t) => sum + t.spent[habit], 0) / total;
  const [long, cold] = [shareOf("long"), shareOf("cold")];
  const habit = long >= TIP_LONG && long >= cold ? "long" : cold >= TIP_COLD ? "cold" : null;
  if (habit === null) return null;
  const biggest = (of: readonly Talk[]): Talk | undefined =>
    of.toSorted((a, b) => b.spent[habit] - a.spent[habit])[0];
  const open = biggest(talks.filter((t) => t.pane !== undefined));
  const isOpen = open !== undefined && shareOf(habit, [open]) >= TIP_OPEN;
  const one = isOpen ? open : biggest(talks);
  const name = one?.name ? `“${one.name}”` : "one conversation";
  const share = formatShare(one ? shareOf(habit, [one]) : 0);
  return {
    save: `Save up to ${formatShare(shareOf(habit))}`,
    how: HABITS[habit],
    where: `In ${name}${isOpen ? ", which is open now," : " alone"} it's ${share}.`,
    act:
      isOpen && open.pane !== undefined
        ? {
            label: "Go to it",
            said: `Go to ${open.name ?? "it"}`,
            go: { kind: "focus", pane: open.pane },
          }
        : listed
          ? null
          : {
              label: "Show them",
              said: "Show the conversations",
              go: { kind: "conversations" },
            },
  };
}

/** Said in place of a day's conversations once they're gone. */
const LONG_AGO = "Conversations are kept for a month. Older days show projects only.";
const NOTHING: Readonly<Record<Span, string>> = {
  today: "Nothing used today yet.",
  week: "Nothing used in the last 7 days.",
  month: "Nothing used in the last 30 days.",
};

export function logbookModel(b: Logbook | null, ask: Ask, around: Around): LogbookModel {
  if (b === null || !b.scanned) return { state: "counting", view: null };
  if (Object.keys(b.days).length === 0) return { state: "nothing", view: null };
  const { tall = true } = around;
  const folders = foldersOf(b, around);
  const picked = [...folders.values()].find((f) => f.key === ask.project) ?? null;
  const day = ask.day === null ? null : formatDate(dayStart(ask.day));
  const days = ask.day === null ? lastDays(around.now, SPANS[ask.span]).map(dayKey) : [ask.day];
  // An older day's projects are still known, but not its conversations.
  const talks = ask.day === null || ask.day >= oldestKey(around.now);
  const totals = totalsOf(b, folders, days);
  const total = picked
    ? (totals.get(picked.key)?.weight ?? 0)
    : [...totals.values()].reduce((sum, t) => sum + t.weight, 0);

  // A worktree's conversation opens again only in the worktree.
  const dirs = new Map(Object.values(b.projects).map((p) => [p.id, p.dir]));
  const talked: Talk[] = [];
  const lines: Line[] = [];
  for (const [session, c] of Object.entries(b.conversations)) {
    const folder = folders.get(c.project);
    if (picked && folder?.key !== picked.key) continue;
    const spent = spentOn(c, days);
    if (spent.all <= 0) continue;
    const name = around.privacy ? null : c.title;
    talked.push({ name, spent, pane: around.open.get(session) });
    const dir = dirs.get(c.project) ?? null;
    lines.push(conversationLine(session, c, spent, folder, dir, picked !== null, around));
  }
  const byProject = picked === null && (ask.by === "projects" || !talks);
  const rows = byProject
    ? rowsOf(
        [...totals.values()].map((t) => projectLine(t, around, day !== null, talks)),
        total,
        ask.all,
        null,
      )
    : rowsOf(lines, total, ask.all, around.privacy ? "Conversation" : null);
  return {
    state: "ready",
    view: {
      year: yearView(b, folders, picked, { ...ask, whole: ask.whole && tall }, around.now),
      wider: tall,
      project: picked?.name ?? null,
      day,
      choice: picked === null && talks,
      rows,
      empty: !talks ? LONG_AGO : day === null ? NOTHING[ask.span] : `Nothing used on ${day}.`,
      tip:
        day !== null || ask.span === "today" || total <= 0
          ? null
          : tipOf(talked, total, !byProject),
    },
  };
}
