// What a screen reader says for what the panel draws. The panel's texts are
// short and full of signs; read aloud, they need words.

import type { DatesLane, DatesRow } from "./dates.ts";
import { formatPercent, formatTokens, formatUsd } from "./format.ts";
import type { LogbookRow } from "./logbook-view.ts";
import type { AgentRow, FuelModel, GlideChart, Light, TapeModel } from "./model.ts";
import type { Outlook } from "./outlook.ts";

/** Before and after a number with a unit, so a name such as "api-2m" stays as it is. */
const BEFORE = String.raw`(?<=^|[\s(<$+−])`;
const AFTER = String.raw`(?=$|[\s,.;:!?)/])`;
const count = (n: string, one: string): string => `${n} ${one}${n === "1" ? "" : "s"}`;
/** "2h 50m", "1h36m", "3d 4h", "45s": spelled out. */
const TIME = new RegExp(String.raw`${BEFORE}(?:(\d+)d ?)?(?:(\d+)h ?)?(?:(\d+)m)?${AFTER}`, "g");
const SECONDS = new RegExp(String.raw`${BEFORE}(\d+)s${AFTER}`, "g");
const LARGE = new RegExp(String.raw`${BEFORE}(\d+(?:\.\d+)?)([kM])${AFTER}`, "g");

/** Signs without a sound, or with a wrong one, and what's said for them; in this order. */
const SIGNS: ReadonlyArray<readonly [RegExp, string]> = [
  [/[▲▼◆✓✗↻↓↑›] ?/gu, ""],
  [/≈ ?/g, "about "],
  [/\/h\b/g, " per hour"],
  [/ ?\/ ?min\b/g, " per minute"],
  [/\bpts\b/g, "points"],
  [/\bavg\b/g, "average"],
  [/\bms\b/g, "milliseconds"],
  [/\bMbit\/s/g, "megabits per second"],
  [/\bGbit\/s/g, "gigabits per second"],
  [/CO₂/g, "CO2"],
  [/\bPR (?=\d)/g, "pull request "],
  [/\bMR (?=\d)/g, "merge request "],
  [/<(?=\d)/g, "less than "],
  [/\s*·\s*/g, ", "],
  [/…/g, ""],
  [/\s+/g, " "],
];

/** Texts already put into words: most stay the same from one drawing to the next. */
const known = new Map<string, string>();
const KNOWN_MOST = 1000;

/** One of the panel's texts as it's read aloud. */
export function spoken(text: string): string {
  const before = known.get(text);
  if (before !== undefined) return before;
  if (known.size >= KNOWN_MOST) known.clear();
  const said = inWords(text);
  known.set(text, said);
  return said;
}

function inWords(text: string): string {
  let said = text;
  for (const [sign, word] of SIGNS) said = said.replace(sign, word);
  return said
    .replace(TIME, (all, d?: string, h?: string, m?: string) => {
      const parts = [d && count(d, "day"), h && count(h, "hour"), m && count(m, "minute")];
      return parts.some(Boolean) ? parts.filter(Boolean).join(" ") : all;
    })
    .replace(SECONDS, (_all, s: string) => count(s, "second"))
    .replace(LARGE, (_all, n: string, unit: string) =>
      unit === "k" ? `${n} thousand` : `${n} million`,
    )
    .trim();
}

type Part = string | null | undefined | false;

/** Parts of a sentence, without the ones that aren't there. */
export const listed = (...parts: Part[]): string => parts.filter(Boolean).join(", ");

/** Sentences one after the other, each with a full stop. */
export const told = (...sentences: Part[]): string =>
  sentences
    .filter((s): s is string => Boolean(s))
    .map((s) => (/[.!?]$/.test(s) ? s : `${s}.`))
    .join(" ");

/** The answer at the top, whole. Its detail goes on with the title ("at 16:39, …"), or is a sentence of its own. */
export function outlookSaid({ title, detail, more }: Outlook): string {
  return /^[A-Z]/.test(detail)
    ? told(title, detail, more?.text)
    : told(listed(title, detail), more?.text);
}

/** The speed, with its limit: also the status bar's tooltip. */
export function speedSaid(t: TapeModel): string {
  if (t.perMin === null) return "Speed: waiting for Claude Code's transcripts";
  const limit = t.limitLabel
    ? ` · speed limit ≈ ${t.limitLabel}`
    : t.learning
      ? " · learning the speed limit"
      : "";
  return `Speed: ${t.label} ${t.unit}${limit}`;
}

/** A limit: what's left, against the glide path, until when. Also the status bar's tooltip. */
export function limitSaid(f: FuelModel): string {
  return [
    `${f.title} limit: ${f.value}`,
    f.glide ? `${f.glide.label.slice(2)} the glide path` : null,
    f.reset,
    f.note,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The glide path chart. */
export function glideSaid(g: GlideChart): string {
  const which = g.span === "sevenDay" ? "week" : "5-hour window";
  return told(
    `Glide path of the ${which} from ${g.openedLabel} to ${g.resetLabel}`,
    listed(`${formatPercent(g.usedPct)} used`, g.glide.label, g.usual?.text),
  );
}

const STATUS = { working: "working", blocked: "waiting for you", done: "done", idle: "idle" };

/** An agent's row: who it is and what it's doing, then what its columns say. */
export function agentSaid(r: AgentRow, columns: readonly Part[]): string {
  return told(
    listed(r.name, r.space === r.name ? null : `in ${r.space}`, r.model),
    r.doing
      ? listed(r.doing.text, r.doing.time)
      : listed(r.ask ?? STATUS[r.status], r.hold?.label ?? (r.landing && "landing")),
    r.pr?.label,
    listed(...columns),
    !r.reported && "no numbers yet",
  );
}

/** What an agent's columns say, by their setting; null where the row has only a dash. */
export const COLUMNS_SAID = {
  context: (r: AgentRow): Part => r.ctxPct !== null && `context ${formatPercent(r.ctxPct)} full`,
  speed: (r: AgentRow): Part =>
    r.speedPerMin !== null && `${formatTokens(r.speedPerMin)} tokens / min`,
  share: (r: AgentRow): Part => r.share !== null && `${r.shareLabel} of this 5-hour window`,
  cost: (r: AgentRow): Part => r.costUsd !== null && formatUsd(r.costUsd),
  lines: (r: AgentRow): Part =>
    (r.linesAdded !== null || r.linesRemoved !== null) &&
    `${r.linesAdded ?? 0} lines added and ${r.linesRemoved ?? 0} removed`,
  cache: (r: AgentRow): Part =>
    r.cache !== null && `cache ${r.cache.replace(" ≈ ", ", to go on costs about ")}`,
};

/** A warning and what it's about. */
export function lightSaid({ name, detail }: Pick<Light, "name" | "detail">): string {
  return `${name}: ${detail}`;
}

/** A calendar's next four weeks. */
export function laneSaid(l: DatesLane): string {
  return `${l.label}: ${l.marks.length === 0 ? "nothing in the next four weeks" : told(...l.marks.map((m) => m.tip))}`;
}

/** A date in the list. */
export function dateSaid(r: DatesRow): string {
  return told(`${r.date}: ${listed(r.name, r.about, r.aside)}`);
}

/** A project's line in the Logbook, or a conversation's. */
export function logSaid(r: LogbookRow): string {
  return told(listed(r.name, r.label), listed(r.note, r.warn), r.tip);
}
