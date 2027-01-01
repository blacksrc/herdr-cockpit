// Everything the strip and the panel show, worked out from Cockpit's state.
// The views only draw this; every decision about what to show lives here.

import {
  cheaperModel,
  MODEL_LABELS,
  modelFamilies,
  modelKey,
  type Catalog,
  type ModelFamily,
} from "./catalog.ts";
import { runawayRate, type CockpitConfig } from "./config.ts";
import {
  clamp,
  aboutUsd,
  formatAgo,
  formatClock,
  formatDate,
  formatDuration,
  formatMoment,
  formatPercent,
  formatReset,
  formatShare,
  formatTokens,
  formatUsd,
  formatWeekday,
  formatWhen,
  niceCeil,
  type TimeStyle,
} from "./format.ts";
import {
  GLIDE_SYMBOL,
  glideCurve,
  glideLabel,
  glideSlope,
  type CurvePoint,
  type GlideMark,
} from "./glide.ts";
import type { Action, Phrase } from "./doing.ts";
import { forecast, type Forecast, type ForecastInput, type LimitId } from "./forecast.ts";
import { findWindow, usedAt, type UsualWindow, type WindowRecord } from "./ghost.ts";
import { co2Model, type AgentUse, type Co2Model } from "./co2.ts";
import {
  addUse,
  dayKey,
  HISTORY_DAYS,
  historyDays,
  KEEP_DAYS,
  noUse,
  type Counted,
} from "./history.ts";
import { limitName, RESUME_DELAY_SEC, type LimitHit } from "./hold.ts";
import type { AccountLimits } from "./limits.ts";
import {
  backShort,
  isUsedUp,
  outLevel,
  outlookOf,
  outSaid,
  outShort,
  outWhen,
  runsOut,
  type Outlook,
} from "./outlook.ts";
import { FIVE_HOURS, NEAR_LIMIT, SEVEN_DAYS, speedLimit } from "./pace.ts";
import { pullOf, type AgentPull } from "./pull.ts";
import { limitWhy, speedWhy } from "./why.ts";
import { scaleTicks } from "./speed.ts";
import { STATUS_PAGE, type ServiceStatus } from "./status.ts";
import type { LimitWindow, TapReading } from "./tap.ts";
import { PER_DOLLAR, writePrice } from "./prices.ts";
import { paidByUse, spentOf, type Spent } from "./spent.ts";
import { countTokens } from "./transcript.ts";
import { WARNING_NAMES, WARNING_WORDS, type LightId } from "./warnings.ts";

export type Level = "ok" | "warn" | "crit" | "idle";
export type AgentStatus = "working" | "blocked" | "done" | "idle";
export type StripKey = "speed" | "fiveHour" | "sevenDay" | "context";

/** An agent that works on for this long without reporting isn't reporting any more. */
export const STALE_SEC = 600;
/** "Cache going cold" comes on this close to it: a cache that lasts an hour leaves more time. */
const CACHE_WARN_SEC = 60;
const CACHE_WARN_HOUR_SEC = 5 * 60;
/** Going on with a cold cache is worth a warning from this many percent of the 5-hour limit on, or dollars. */
const COLD_WARN_PCT = 1;
const COLD_WARN_USD = 0.2;
/** Until the speed limit is learned, a runaway is an agent above this many tokens a minute. */
export const RUNAWAY_FALLBACK = 20_000;
/** A glide path this far above is red rather than amber. */
const GLIDE_CRIT_PTS = 25;

export interface AgentActivity {
  /** The agent's own tokens per minute, over the speed's window. */
  perMin: number | null;
  /** Its tokens per minute over the runaway window. */
  ratePerMin: number | null;
  /** Seconds it has worked without stopping for you; 0 while it isn't working. */
  workingSec: number;
  /** Seconds it has waited for you; 0 while it isn't waiting. */
  waitingSec: number;
  /** Tokens it used in the 5-hour window so far (all its sessions, subagents included); null with no window. */
  windowTokens?: number | null;
}

export interface AgentLite {
  /** Herdr's terminal address, the same as the tap's HC_TERMINAL_ID. */
  address: string;
  /** Herdr's pane id, to focus the agent from the panel. */
  pane: string;
  status: AgentStatus;
  name: string;
  space: string;
  focused: boolean;
  activity?: AgentActivity;
  /** The usage limit that stopped it, while it waits for the reset. */
  hold?: LimitHit | null;
  /** The limit Cockpit asked it to land before (Soft landing), and whether it has. */
  landing?: (LimitHit & { landed: boolean }) | null;
  /** Its latest action, from its transcript. */
  action?: Action | null;
  /** What it asks for while it's blocked ("wants to edit hub.ts"), when the transcript tells. */
  ask?: Phrase | null;
}

export interface ModelInput {
  /** Unix seconds. */
  now: number;
  config: CockpitConfig;
  readings: readonly TapReading[];
  limits: AccountLimits;
  speed: {
    perMin: number | null;
    tokensPerPct: number | null;
    /** The tape's end, in tokens per minute. */
    scaleMax: number;
    /** Tokens per minute over the last 30 minutes, for the forecast. */
    recentPerMin?: number | null;
    /** What a point of the 5-hour limit costs (see prices.ts). */
    pricePerPct?: number | null;
    /** An agent works, tokens still count, or did a moment ago: a moving speed bar moves. */
    moves?: boolean;
  };
  /** Claude Code agents in Herdr, in Herdr's order. */
  agents: readonly AgentLite[];
  focusedTerminal: string | null;
  /** Whether settings.json's status line goes through cockpit-tap; null before it's known. */
  connected: boolean | null;
  /** Since when that's known to be so, unix seconds. */
  connectedAt?: number;
  /** Tokens added up over the 5-hour window so far, for the glide chart. */
  curve?: { points: ReadonlyArray<{ t: number; tokens: number }>; fromStart: boolean } | null;
  /** Tokens used in the 5-hour window so far by every session Cockpit reads, for each agent's share. */
  windowTokens?: number | null;
  /** The status page, once read; null while "Trouble at Claude" is off. */
  service?: { status: ServiceStatus | null; error: boolean } | null;
  /** Your usual 5-hour window, once enough windows were seen. */
  usual?: UsualWindow | null;
  /** The weekly windows Cockpit recorded (weeks.json), for the weekly chart's line and forecast. */
  weeks?: readonly WindowRecord[];
  /** When each limit runs out, as it showed last. */
  shown?: ForecastInput["shown"];
  /** The tokens counted per day (days.json), for the daily use chart and the CO₂ page. */
  daily?: Counted | null;
  /** Claude Code's list of the models the account can use; null without one. */
  catalog?: Catalog | null;
}

export interface TapeModel {
  /** Tokens per minute, whatever the unit shown. */
  perMin: number | null;
  /** The speed in the chosen unit: "28.7k" or "18%". */
  label: string;
  /** What the number is: "new tokens / min", or "of the 5-hour limit per hour". */
  unit: string;
  /** What it counts, for its tooltip. */
  why: string;
  /** What follows the number in the status bar: "/min" or "/h". */
  shortUnit: string;
  fraction: number;
  limitPerMin: number | null;
  limitFraction: number | null;
  /** The limit in the chosen unit: "5.3k" or "9%/h". */
  limitLabel: string | null;
  /** The speed limit is on and limits are known, but there's too little history to tell it yet. */
  learning: boolean;
  level: Level;
  /** The tape's end, in the chosen unit. */
  scaleMax: number;
  ticks: string[];
  /** Something is going on, so a moving look of the speed bar moves. */
  moves: boolean;
}

export interface GlideModel {
  mark: GlideMark;
  /** ▲ ◆ ▼ */
  symbol: string;
  /** "▲ 8 pts above". */
  label: string;
  /** Percentage points above (positive) or below the path. */
  deviation: number;
  level: Level;
}

export interface FuelModel {
  id: LimitId;
  title: string;
  short: string;
  /** In a sentence: "the 5-hour limit", "the weekly limit". */
  name: string;
  usedPct: number;
  shownPct: number;
  fraction: number;
  level: Level;
  value: string;
  /** Unix seconds; null in a new window, until Claude Code reports it. */
  resetsAt: number | null;
  /** "resets in 2h 12m", "resets Thu", "resets at 07:20", or "new window". */
  reset: string | null;
  /** "2h12m", "Thu", "07:20". */
  resetShort: string | null;
  /** What's used and when it resets in whole sentences, for its tooltip. */
  why: string;
  forecast: Forecast | null;
  /** Nothing goes until the reset (unless it costs extra). */
  usedUp: boolean;
  /** "runs out around 15:50", "used up, back at 14:41"; null when all is well. */
  note: string | null;
  noteLevel: Level;
  /** What the status bar says after the percentage: "out 15:50", "back 14:41". */
  ends: { text: string; level: Level } | null;
  /** The 5-hour window only. */
  glide: GlideModel | null;
  /** Much is left, the reset is near, and it won't be used up. */
  spare: boolean;
}

/** A nudge to use a limit before it resets (what's left doesn't carry over). */
export interface SpareModel {
  id: "fiveHour" | "sevenDay";
  /** Percent of the limit left. */
  leftPct: number;
  /** For the status bar: "spare 58%". */
  label: string;
  detail: string;
}

/** A day of the weekly chart, in local time. */
export interface GlideDay {
  /** Unix seconds: its midnight, or the window's opening. */
  from: number;
  /** The next midnight, or the reset. */
  to: number;
  /** "Mon". */
  label: string;
  today: boolean;
}

export interface GlideChart {
  /** Which limit it charts. */
  span: "fiveHour" | "sevenDay";
  /** Unix seconds. */
  opened: number;
  resetsAt: number;
  now: number;
  usedPct: number;
  /** Real use so far, oldest first; empty while the transcripts are still being read. */
  curve: CurvePoint[];
  /** Where it goes from here, if you go on like this. */
  projection: CurvePoint | null;
  /** Red when it runs out before the reset. */
  projectionLevel: Level;
  glide: GlideModel;
  openedLabel: string;
  resetLabel: string;
  /** Your usual window over this one's span, drawn faintly; null until enough were seen. */
  ghost: CurvePoint[] | null;
  /** This window against the usual one: "faster than usual". */
  usual: { text: string; detail: string } | null;
  /** The weekly chart's days, for its grid and the names under it; null on the 5-hour chart. */
  days: GlideDay[] | null;
  /** When the line of real use can't start at the window's opening, why. */
  curveNote: string | null;
}

export interface ContextModel {
  pct: number;
  level: Level;
  of: string | null;
}

export interface AgentRow {
  address: string;
  pane: string;
  name: string;
  space: string;
  status: AgentStatus;
  focused: boolean;
  ctxPct: number | null;
  ctxLevel: Level;
  /** Its prompt cache: "41m", "cold ≈ 3%". */
  cache: string | null;
  cacheLevel: Level;
  /** What that means, in a sentence. */
  cacheDetail: string | null;
  /** Seconds until it goes cold. */
  coldIn: number | null;
  /** What going on costs once it's cold: "3%" of the 5-hour limit, or "$0.45" when you pay by use. */
  coldCost: string | null;
  model: string | null;
  /** It has told Cockpit its numbers. */
  reported: boolean;
  /** It works on and on without doing that: something keeps them from Cockpit. */
  silent: boolean;
  speedPerMin: number | null;
  costUsd: number | null;
  linesAdded: number | null;
  linesRemoved: number | null;
  apiMs: number | null;
  workingSec: number;
  waitingSec: number;
  /** Tokens per minute over the runaway window. */
  ratePerMin: number | null;
  /** Its share of the tokens used in the 5-hour window so far, 0–1; null when that isn't known. */
  share: number | null;
  /** "38%", "<1%", or "–". */
  shareLabel: string;
  /** What the share means, for its tooltip. */
  shareDetail: string | null;
  /** It has the biggest share (of at least 1%). */
  shareTop: boolean;
  /** What it wants while it waits for you: "wants to run the tests"; null when that isn't known. */
  ask: string | null;
  /** Stopped at a usage limit, or landed before one, until it resets. */
  hold: AgentHold | null;
  /** Asked to land, and finishing its step. */
  landing: boolean;
  /** The "now doing" line under its name; null with that setting off. */
  doing: Doing | null;
  /** The pull request of the branch it's on; null without one, or with that setting off. */
  pr: AgentPull | null;
}

export interface Doing {
  /** "editing hub.ts", "wants to run the tests", "finished 4m ago". */
  text: string;
  /** For how long, past a minute: "2m". Stays whole where the text is cut. */
  time: string | null;
  level: Level;
}

export interface AgentHold {
  /** When the limit resets, unix seconds. */
  until: number;
  /** "5-hour", "weekly"… */
  limit: string;
  /** It stopped by itself before the limit: Cockpit asked it to land. */
  landed: boolean;
  /** It goes on by itself after the reset. */
  auto: boolean;
  /**
   * For the agent's row: "resumes 16:40", or "held till 16:40" with Resume at
   * reset off or while it asks you something; "landed, resumes 16:40", or
   * "landed, resets 16:40".
   */
  label: string;
}

/** Goes to one agent, or to the next one that waits for you, or opens a page. */
export type LightAction =
  | { kind: "focus"; pane: string }
  | { kind: "waiting" }
  | { kind: "open"; url: string };

export interface Light {
  id: LightId;
  /** "Waiting for you". */
  name: string;
  /** In the status bar: "needs you". */
  word: string;
  on: boolean;
  level: Level;
  detail: string;
  /** What clicking the light does, if anything. */
  action?: LightAction;
}

/** A one-step-down offer for the agent using the most, while a limit runs out before its reset. */
export interface SaverModel {
  /** The limit and its reset: hiding the offer lasts until that reset. */
  key: string;
  /** "5-hour" or "weekly": the one that runs out. */
  limit: string;
  /** The agent to type into. */
  target: HeaderTarget;
  /** The next model down: { value: "sonnet", label: "Sonnet", from: "Opus" }; null on the cheapest. */
  model: { value: string; label: string; from: string } | null;
  /** The next effort down: { value: "medium", from: "high" }; null at low, or with none known. */
  effort: { value: string; from: string } | null;
  /** Why this agent, and why now, for the tooltip. */
  why: string;
}

export interface HeaderTarget {
  /** The agent's terminal, to type /model and /effort into. */
  terminal: string;
  name: string;
  status: AgentStatus;
  effort: string | null;
}

/** One day of the daily use chart. */
export interface DailyBar {
  /** Local midnight, unix seconds. */
  from: number;
  /** Its day of the month, under its bar. */
  label: string;
  tokens: number;
  today: boolean;
  /** "Tue 22 Dec: 1.2M new tokens · $14.20". */
  tip: string;
}

export interface DailyChart {
  /** Oldest first, today's last. */
  bars: DailyBar[];
  /** The tallest bar's tokens, at least 1. */
  max: number;
  /** Still reading the past two weeks, the first time. */
  scanning: boolean;
  /** Right of the title: "avg 1.2M a day", or "reading past days…". */
  label: string;
  /** Its tooltip. */
  detail: string;
}

export interface Model {
  tape: TapeModel;
  /** The line at the top: whether the limit lasts, or what you spent. */
  outlook: Outlook | null;
  /** What you spend, when you pay by use and there are no limits. */
  spent: Spent | null;
  fiveHour: FuelModel | null;
  sevenDay: FuelModel | null;
  glide: GlideChart | null;
  /** The weekly glide path chart. */
  weekGlide: GlideChart | null;
  /** The limit to use before it resets, if any (the 5-hour one first). */
  spare: SpareModel | null;
  /** While a limit runs out before its reset: an agent to step down. */
  saver: SaverModel | null;
  /** Tokens per day over the last two weeks. */
  daily: DailyChart | null;
  /** The CO₂ page. */
  co2: Co2Model;
  context: ContextModel | null;
  agents: AgentRow[];
  lights: Light[];
  header: {
    model: string | null;
    effort: string | null;
    updated: string | null;
    target: HeaderTarget | null;
    /** The models to pick from, with the target's own marked. */
    models: ModelFamily[];
  };
  /** The one instrument a smart strip shows; null when none is switched on. */
  smart: StripKey | null;
  /** The strip should show only its icon and lit lights. */
  quiet: boolean;
  connected: boolean | null;
  /** Any session has reported through the tap. */
  hasReadings: boolean;
}

const UNITS = {
  new: "new tokens / min",
  all: "tokens / min",
  output: "output tokens / min",
} as const;

function timeStyle(cfg: CockpitConfig): TimeStyle {
  return { clock: cfg.display.clock, resets: cfg.display.resets };
}

function latestFor(readings: readonly TapReading[], terminal: string): TapReading | null {
  let best: TapReading | null = null;
  for (const r of readings) {
    if (r.terminal === terminal && (!best || r.at > best.at)) best = r;
  }
  return best;
}

function contextLevel(pct: number | null, cfg: CockpitConfig): Level {
  if (pct === null) return "idle";
  if (pct >= cfg.context.critAt) return "crit";
  if (pct >= cfg.context.warnAt) return "warn";
  return "ok";
}

type CacheParts = Pick<AgentRow, "cache" | "cacheLevel" | "cacheDetail" | "coldIn" | "coldCost">;

/**
 * An agent's prompt cache: for how long it stays warm, and what going on costs
 * once it's cold, in dollars when you pay by use. Its whole conversation is
 * written to the cache again then.
 */
function cacheOf(r: TapReading | null, input: ModelInput, byUse: boolean): CacheParts {
  const c = r?.cache;
  const none = { cache: null, cacheDetail: null, coldIn: null, coldCost: null };
  if (!r || !c || (c.warm !== false && c.expiresAt === null))
    return { ...none, cache: c?.warm ? "warm" : null, cacheLevel: c?.warm ? "ok" : "idle" };
  const brief = c.ttl === "5m";
  // The price of a percent of the 5-hour limit, or of a dollar.
  const one = byUse ? PER_DOLLAR : input.speed.pricePerPct;
  const cost =
    c.again !== null && one ? writePrice(r.modelId, c.again, brief ? 0 : c.again) / one : null;
  const counts = cost !== null && cost >= (byUse ? 0.01 : 0.5);
  const coldCost = !counts ? null : byUse ? aboutUsd(cost) : `${Math.round(cost)}%`;
  const then = coldCost
    ? `your next message costs about ${coldCost}${byUse ? "" : " of your 5-hour limit"}, because it reads the whole conversation again.`
    : "your next message reads the whole conversation again.";
  const left = c.warm === false || c.expiresAt === null ? 0 : c.expiresAt - input.now;
  if (left <= 0) {
    return {
      cache: coldCost ? `cold ≈ ${coldCost}` : "cold",
      cacheLevel: "idle",
      cacheDetail: `Its prompt cache is cold: ${then}`,
      coldIn: null,
      coldCost,
    };
  }
  const soon = left <= (brief ? CACHE_WARN_SEC : CACHE_WARN_HOUR_SEC);
  const time = left <= 60 ? `${Math.ceil(left)}s` : formatDuration(left);
  return {
    cache: time,
    cacheLevel:
      soon && (cost === null || cost >= (byUse ? COLD_WARN_USD : COLD_WARN_PCT)) ? "warn" : "ok",
    cacheDetail: `Its prompt cache stays warm for ${time}. After that, ${then}`,
    coldIn: left,
    coldCost,
  };
}

/** 4.5% below ten, 18% above: a share of the 5-hour limit per hour. */
export function formatPctRate(v: number): string {
  if (!Number.isFinite(v) || v < 0) return "–";
  return v < 9.95 ? `${Math.round(v * 10) / 10}%` : `${Math.round(v)}%`;
}

/** `stopped`: a limit is used up, so there's no speed to keep to. */
function tape(input: ModelInput, stopped: boolean): TapeModel {
  const { config, speed, limits, now } = input;
  const five = stopped ? null : (limits.fiveHour?.window ?? null);
  const limit =
    config.speed.limitLine && five
      ? speedLimit(speed.tokensPerPct, five.usedPct, five.resetsAt, now)
      : null;
  const perMin = speed.perMin;
  let level: Level = "ok";
  if (perMin === null) level = "idle";
  else if (limit !== null && perMin > limit) level = "crit";
  else if (limit !== null && perMin > limit * NEAR_LIMIT) level = "warn";
  const learning =
    config.speed.limitLine && five !== null && five.resetsAt !== null && limit === null;

  const k = speed.tokensPerPct;
  const wantPct = config.speed.unit === "pctPerHour";
  if (wantPct && k !== null && k > 0) {
    // A share of the 5-hour limit per hour: tokens a minute × 60 ÷ tokens a point.
    const toPct = (v: number) => (v * 60) / k;
    const scale = niceCeil(Math.max(1, toPct(Math.max(1, speed.scaleMax))));
    const value = perMin === null ? null : toPct(perMin);
    const limitPct = limit === null ? null : toPct(limit);
    return {
      perMin,
      label: value === null ? "–" : formatPctRate(value),
      unit: "of the 5-hour limit per hour",
      why: speedWhy(config.speed, true),
      shortUnit: "/h",
      fraction: value === null ? 0 : clamp(value / scale, 0, 1),
      limitPerMin: limit,
      limitFraction: limitPct === null ? null : clamp(limitPct / scale, 0, 1),
      limitLabel: limitPct === null ? null : `${formatPctRate(limitPct)}/h`,
      learning,
      level,
      scaleMax: scale,
      ticks: scaleTicks(scale).map((v) => formatPctRate(v)),
      moves: speed.moves === true,
    };
  }
  const scale = Math.max(1, speed.scaleMax);
  return {
    perMin,
    label: perMin === null ? "–" : formatTokens(perMin),
    unit: UNITS[config.speed.count],
    why: speedWhy(config.speed, wantPct ? "later" : false),
    shortUnit: "/min",
    fraction: perMin === null ? 0 : clamp(perMin / scale, 0, 1),
    limitPerMin: limit,
    limitFraction: limit === null ? null : clamp(limit / scale, 0, 1),
    limitLabel: limit === null ? null : formatTokens(limit),
    learning,
    level,
    scaleMax: scale,
    ticks: scaleTicks(scale).map((v) => formatTokens(v)),
    moves: speed.moves === true,
  };
}

function glideModel(
  usedPct: number,
  resetsAt: number | null,
  windowSec: number,
  input: ModelInput,
): GlideModel | null {
  const g = glideSlope(usedPct, resetsAt, windowSec, input.now, input.config.pace.glideBand);
  if (!g) return null;
  const level: Level =
    g.mark === "above"
      ? g.deviation > GLIDE_CRIT_PTS
        ? "crit"
        : "warn"
      : g.mark === "on"
        ? "ok"
        : "idle";
  return {
    mark: g.mark,
    symbol: GLIDE_SYMBOL[g.mark],
    label: glideLabel(g),
    deviation: g.deviation,
    level,
  };
}

/** Two times of a reset this close are the same one. */
const SAME_RESET_SEC = 600;

/**
 * Whether Claude Code stopped an agent at this limit: then it's used up, though
 * the last report may still have said 99%.
 */
function refusedAt(id: LimitId, w: LimitWindow, agents: readonly AgentLite[]): boolean {
  const kind = id === "fiveHour" ? "five_hour" : "seven_day";
  const at = w.resetsAt;
  if (at === null || w.usedPct < 95) return false;
  return agents.some(
    ({ hold }) =>
      hold && (hold.kind ?? kind) === kind && Math.abs(hold.resetsAt - at) < SAME_RESET_SEC,
  );
}

function fuel(id: LimitId, input: ModelInput): FuelModel | null {
  const seen = input.limits[id];
  if (!seen) return null;
  const { config, now } = input;
  const style = timeStyle(config);
  const w = seen.window;
  const used = refusedAt(id, w, input.agents) ? 100 : clamp(w.usedPct, 0, 100);
  const left = 100 - used;
  const shown = config.fuel.show === "left" ? left : used;
  let reset: string | null = "new window";
  let resetShort: string | null = null;
  if (w.resetsAt !== null) {
    const r = formatReset(w.resetsAt, now, style);
    reset = r.long;
    resetShort = r.short;
  }
  const five = id === "fiveHour";
  const f: FuelModel = {
    id,
    title: five ? "5-hour" : "7-day",
    short: five ? "5h" : "7d",
    name: five ? "5-hour" : "weekly",
    usedPct: used,
    shownPct: shown,
    fraction: shown / 100,
    level: left < config.fuel.critBelow ? "crit" : left < config.fuel.warnBelow ? "warn" : "ok",
    value: `${formatPercent(shown)} ${config.fuel.show}`,
    resetsAt: w.resetsAt,
    reset,
    resetShort,
    why: limitWhy(used, w.resetsAt, five ? FIVE_HOURS : SEVEN_DAYS, now, style.clock),
    forecast: used >= 100 ? null : forecast(id, input),
    usedUp: used >= 100 && w.resetsAt !== null,
    note: null,
    noteLevel: "idle",
    ends: null,
    glide: five ? glideModel(used, w.resetsAt, FIVE_HOURS, input) : null,
    spare: false,
  };
  f.spare = isSpare(f, input);
  if (isUsedUp(f)) {
    f.note = `used up, back ${formatWhen(f.resetsAt, now, style.clock)}`;
    f.noteLevel = "crit";
    f.ends = { text: backShort(f, now, style.clock), level: "idle" };
  } else if (runsOut(f)) {
    f.note = `runs out ${outWhen(f, now, style.clock)}`;
    f.noteLevel = outLevel(f, now);
    f.ends = { text: outShort(f, now, style.clock), level: f.noteLevel };
  } else if (f.spare) {
    f.note = `${formatPercent(left)} to spare: use it before the reset`;
    f.noteLevel = "ok";
  }
  return f;
}

/**
 * Whether what's left of a limit would go unused: at least the set share is
 * left, the reset is close (the set time for the 5-hour limit, a day for the
 * 7-day one), and it wouldn't run out first.
 */
function isSpare(f: FuelModel, input: ModelInput): boolean {
  const cfg = input.config.fuel;
  if (!cfg.spare || f.resetsAt === null) return false;
  const toReset = f.resetsAt - input.now;
  const within = f.id === "fiveHour" ? cfg.spareWithin * 60 : 86_400;
  if (toReset <= 0 || toReset > within || 100 - f.usedPct < cfg.spareLeft) return false;
  return !runsOut(f);
}

function spareModel(five: FuelModel | null, seven: FuelModel | null): SpareModel | null {
  const f = five?.spare ? five : seven?.spare ? seven : null;
  // Nothing big can start while the other one is used up.
  if (!f || five?.usedUp || seven?.usedUp) return null;
  const left = 100 - f.usedPct;
  const pct = formatPercent(left);
  return {
    id: f.id,
    leftPct: left,
    label: `spare ${pct}`,
    detail: `${pct} of your ${f.title} limit is left, and it ${f.reset ?? "resets soon"}. What's left doesn't carry over: a good time to start something big.`,
  };
}

function glideChart(five: FuelModel | null, input: ModelInput): GlideChart | null {
  const resetsAt = input.limits.fiveHour?.window.resetsAt ?? null;
  if (!five?.glide || resetsAt === null) return null;
  const { now, config } = input;
  const opened = resetsAt - FIVE_HOURS;
  const curve = input.curve
    ? glideCurve(
        input.curve.points,
        five.usedPct,
        input.speed.tokensPerPct,
        input.curve.fromStart,
      ).filter((p) => p.t >= opened && p.t <= now)
    : [];
  const proj = projection(five, now, resetsAt);
  const usual = config.panel.ghost ? (input.usual ?? null) : null;
  return {
    span: "fiveHour",
    opened,
    resetsAt,
    now,
    usedPct: five.usedPct,
    curve,
    projection: proj,
    projectionLevel: runsOut(five) ? "crit" : "ok",
    glide: five.glide,
    openedLabel: formatClock(opened, config.display.clock),
    resetLabel: formatClock(resetsAt, config.display.clock),
    ghost: usual ? usual.points.map(([m, pct]) => ({ t: opened + m * 60, pct })) : null,
    usual: usual ? usualNote(usual, five.usedPct, (now - opened) / 60) : null,
    days: null,
    curveNote: null,
  };
}

/** A line of real use that starts this late into the week says so. */
const LATE_START_MIN = 60;

/**
 * The weekly glide path chart: the same as the 5-hour one over the week, with
 * real use from what Cockpit recorded (weeks.json).
 */
function weekChart(seven: FuelModel | null, input: ModelInput): GlideChart | null {
  const resetsAt = input.limits.sevenDay?.window.resetsAt ?? null;
  if (!seven || resetsAt === null) return null;
  const { now, config } = input;
  const glide = glideModel(seven.usedPct, resetsAt, SEVEN_DAYS, input);
  if (!glide) return null;
  const opened = resetsAt - SEVEN_DAYS;
  const seen = findWindow(input.weeks ?? [], resetsAt);
  const curve = (seen?.samples ?? [])
    .map(([m, pct]) => ({ t: opened + m * 60, pct }))
    .filter((q) => q.t <= now);
  const first = curve[0];
  const clock = config.display.clock;
  const curveNote = !first
    ? "Cockpit draws this week's use from now on."
    : first.t - opened > LATE_START_MIN * 60
      ? `Cockpit has drawn this week's use since ${formatWeekday(first.t)} ${formatClock(first.t, clock)}.`
      : null;
  const proj = projection(seven, now, resetsAt);
  return {
    span: "sevenDay",
    opened,
    resetsAt,
    now,
    usedPct: seven.usedPct,
    curve,
    projection: proj,
    projectionLevel: runsOut(seven) ? "crit" : "ok",
    glide,
    openedLabel: `${formatWeekday(opened)} ${formatClock(opened, clock)}`,
    resetLabel: `${formatWeekday(resetsAt)} ${formatClock(resetsAt, clock)}`,
    ghost: null,
    usual: null,
    days: localDays(opened, resetsAt, now),
    curveNote,
  };
}

/** Where a limit goes from here: to 100% when it runs out before the reset, or to its level at the reset. */
function projection(f: FuelModel, now: number, resetsAt: number): CurvePoint | null {
  if (f.forecast === null || f.forecast.dryAt === null || resetsAt <= now) return null;
  return runsOut(f) ? { t: f.forecast.dryAt, pct: 100 } : { t: resetsAt, pct: f.forecast.endPct };
}

/** The days from `from` to `to`, split at local midnights. */
function localDays(from: number, to: number, now: number): GlideDay[] {
  const out: GlideDay[] = [];
  let start = from;
  while (start < to && out.length < 10) {
    const d = new Date(start * 1000);
    d.setHours(24, 0, 0, 0);
    const end = Math.min(to, d.getTime() / 1000);
    if (!(end > start)) break;
    out.push({
      from: start,
      to: end,
      label: formatWeekday(start),
      today: now >= start && now < end,
    });
    start = end;
  }
  return out;
}

/** This window against the usual one, by now: "faster than usual" within 5 points either way is "as usual". */
function usualNote(
  usual: UsualWindow,
  usedPct: number,
  minutes: number,
): { text: string; detail: string } {
  const typical = usedAt(usual.points, minutes);
  const diff = usedPct - typical;
  const pts = Math.round(Math.abs(diff));
  const text = pts < 5 ? "as usual" : diff > 0 ? "faster than usual" : "slower than usual";
  const by =
    pts < 1 ? "the same" : `${pts} ${pts === 1 ? "point" : "points"} ${diff > 0 ? "more" : "less"}`;
  return {
    text,
    detail: `The faint line is your usual 5-hour window: the median of the last ${usual.count} windows Cockpit saw. By this point you usually use ${formatPercent(typical)}; this window, ${formatPercent(usedPct)} (${by}).`,
  };
}

/**
 * Whether an agent works on without reporting. It had no reason to report
 * before it was connected and at work, nor since its latest step began: one
 * that takes long has nothing new to say.
 */
function isSilent(a: AgentLite, r: TapReading | null, input: ModelInput): boolean {
  if (input.connected !== true || a.status !== "working") return false;
  const { now, connectedAt = 0 } = input;
  const from = Math.max(r?.at ?? 0, connectedAt, now - (a.activity?.workingSec ?? 0));
  // Without a report there's no telling which transcript is its own.
  const latest = r === null ? now : (a.action?.t ?? 0);
  return latest - from >= STALE_SEC;
}

function lights(
  input: ModelInput,
  tapeModel: TapeModel,
  five: FuelModel | null,
  seven: FuelModel | null,
  context: ContextModel | null,
  rows: readonly AgentRow[],
): Light[] {
  const { config, now } = input;
  const clock = config.display.clock;
  const out: Light[] = [];
  const add = (l: Omit<Light, "name" | "word"> & { name?: string; word?: string }): void => {
    const name = l.name ?? WARNING_NAMES[l.id];
    const word = l.word ?? WARNING_WORDS[l.id] ?? name.charAt(0).toLowerCase() + name.slice(1);
    out.push({ ...l, name, word });
  };

  if (config.lights.pace) {
    const early = [five, seven].filter((f) => runsOut(f));
    add({
      id: "pace",
      on: early.length > 0,
      level: early.some((f) => outLevel(f, now) === "crit") ? "crit" : "warn",
      detail:
        early.length > 0
          ? `${early.map((f) => outSaid(f, now, clock)).join(". ")}, if you go on like this.`
          : "No limit is about to run out before its reset.",
    });
  }

  if (config.lights.context) {
    const on = context !== null && context.pct >= config.context.warnAt;
    add({
      id: "context",
      on,
      level: context?.level === "crit" ? "crit" : "warn",
      detail: context
        ? `${context.of ?? "The agent"}'s context is ${formatPercent(context.pct)} full.`
        : "No context reported yet.",
    });
  }

  if (config.lights.cache) {
    // Where you'd go on: in the agent you're at, or one that waits for you.
    const next = rows
      .filter(
        (r) =>
          r.cacheLevel === "warn" &&
          r.hold === null &&
          (r.status === "blocked" || (r.focused && r.status !== "working")),
      )
      .toSorted((a, b) => (a.coldIn ?? 0) - (b.coldIn ?? 0))[0];
    const name = `${WARNING_NAMES.cache}${next?.coldCost ? ` ≈ ${next.coldCost}` : ""}`;
    add({
      id: "cache",
      on: next !== undefined,
      level: "warn",
      name,
      detail: next
        ? `${next.name}: ${next.cacheDetail?.replace("Its", "its") ?? ""}`
        : "No prompt cache you'd need is about to go cold.",
      ...(next ? { action: { kind: "focus" as const, pane: next.pane } } : {}),
    });
  }

  if (config.lights.fast) {
    const fast = rows.filter(
      (r) => latestFor(input.readings, r.address)?.fast && r.status !== "idle",
    );
    add({
      id: "fast",
      on: fast.length > 0,
      level: "warn",
      detail:
        fast.length > 0
          ? `${fast.map((r) => r.name).join(", ")} ${fast.length === 1 ? "runs" : "run"} in fast mode, which costs more per token.`
          : "No agent runs in fast mode.",
    });
  }

  if (config.lights.stale) {
    const stale = rows.filter((r) => r.silent);
    add({
      id: "stale",
      on: stale.length > 0,
      level: "warn",
      detail:
        stale.length > 0
          ? `${stale.map((r) => r.name).join(", ")} ${stale.length === 1 ? "has" : "have"} worked for ${STALE_SEC / 60} minutes without reporting. A project's own statusLine setting can bypass Cockpit.`
          : "Every working agent reports to Cockpit.",
    });
  }

  if (config.lights.runaway) {
    const fixed = runawayRate(config.runaway.over);
    const threshold = fixed ?? tapeModel.limitPerMin ?? RUNAWAY_FALLBACK;
    const over =
      fixed !== null
        ? `${formatTokens(fixed)} a minute`
        : tapeModel.limitPerMin !== null
          ? `the ${formatTokens(tapeModel.limitPerMin)} speed limit`
          : `${formatTokens(RUNAWAY_FALLBACK)} a minute (the speed limit isn't learned yet)`;
    const minutes = config.runaway.minutes;
    const runaways = rows
      .filter(
        (r) => r.workingSec >= minutes * 60 && r.ratePerMin !== null && r.ratePerMin > threshold,
      )
      .toSorted((a, b) => (b.ratePerMin ?? 0) - (a.ratePerMin ?? 0));
    const top = runaways[0];
    add({
      id: "runaway",
      on: top !== undefined,
      level: "warn",
      detail: top
        ? runaways
            .map(
              (r) =>
                `${r.name} has burned ${formatTokens(r.ratePerMin ?? 0)} tokens a minute for ${minutes} min without a stop, over ${over}.`,
            )
            .join(" ")
        : `No agent has burned faster than ${over} for ${minutes} min straight.`,
      ...(top ? { action: { kind: "focus" as const, pane: top.pane } } : {}),
    });
  }

  if (config.lights.wait) {
    const after = config.wait.minutes * 60;
    const waiting = rows
      .filter((r) => r.status === "blocked" && r.waitingSec >= after)
      .toSorted((a, b) => b.waitingSec - a.waitingSec);
    const top = waiting[0];
    add({
      id: "wait",
      on: top !== undefined,
      level: "warn",
      detail: top
        ? waiting
            .map(
              (r) =>
                `${r.name}${r.ask ? ` ${r.ask}, and` : ""} has waited for you for ${formatDuration(r.waitingSec)}.`,
            )
            .join(" ")
        : `No agent has waited for you for ${config.wait.minutes} min or more.`,
      ...(top ? { action: { kind: "waiting" as const } } : {}),
      ...(waiting.length > 1
        ? { name: `${waiting.length} waiting for you`, word: `${waiting.length} need you` }
        : {}),
    });
  }

  if (config.lights.hold) {
    const held = rows
      .filter((r): r is AgentRow & { hold: AgentHold } => r.hold !== null)
      .toSorted((a, b) => a.hold.until - b.hold.until);
    const first = held[0];
    const resets = (t: number) => {
      if (t <= now) return "which has reset";
      const day = formatMoment(t, now, clock);
      const time = formatClock(t, clock);
      return `which resets ${day === time ? `at ${time}` : /^\d+d$/.test(day) ? `in ${day}` : `${day} ${time}`}`;
    };
    const landed = held.filter((r) => r.hold.landed).length;
    const stopped = held.filter((r) => !r.hold.landed && r.status !== "blocked").length;
    const goOn = [
      stopped > 0
        ? ` If ${held.length === 1 ? "it hasn't" : "one hasn't"} carried on by itself ${RESUME_DELAY_SEC / 60} minutes after, Cockpit types "continue" into it.`
        : "",
      landed > 0
        ? ` Cockpit tells ${held.length === 1 ? "it" : landed === 1 ? "the one that landed" : "those that landed"} to go on then.`
        : "",
    ].join("");
    const then = !config.resume.auto
      ? " Resume at reset is off."
      : goOn !== ""
        ? goOn
        : ` Cockpit doesn't type into ${held.length === 1 ? "an agent" : "agents"} asking you something.`;
    add({
      id: "hold",
      on: first !== undefined,
      level: "warn",
      detail: first
        ? held
            .map(
              (r) =>
                `${r.name} ${r.hold.landed ? "landed before" : "stopped at"} the ${r.hold.limit} limit, ${resets(r.hold.until)}.`,
            )
            .join(" ") + then
        : "No agent is stopped at a usage limit.",
      ...(first
        ? {
            ...(landed === held.length ? { name: "Stopped before the limit" } : {}),
            word:
              first.hold.until > now
                ? `back ${formatMoment(first.hold.until, now, clock)}`
                : first.hold.auto
                  ? "goes on soon"
                  : "can go on",
            action: { kind: "focus" as const, pane: first.pane },
          }
        : {}),
    });
  }

  if (config.lights.status) {
    const s = input.service ?? null;
    const status = s?.status ?? null;
    add({
      id: "status",
      on: status !== null && status.level !== "none",
      level: status?.level === "major" ? "crit" : "warn",
      detail: status
        ? status.summary
        : s?.error
          ? "Couldn't read status.claude.com; Cockpit tries again in 5 minutes."
          : "Reading status.claude.com…",
      action: { kind: "open", url: STATUS_PAGE },
    });
  }
  return out;
}

/** An agent's share of the 5-hour window's tokens, and what it comes to. */
function shareOf(
  tokens: number | null,
  input: ModelInput,
  name: string,
): Pick<AgentRow, "share" | "shareLabel" | "shareDetail"> {
  const total = input.windowTokens ?? null;
  if (tokens === null || total === null || !(total > 0)) {
    return { share: null, shareLabel: "–", shareDetail: null };
  }
  const share = clamp(tokens / total, 0, 1);
  const label = formatShare(share);
  const k = input.speed.tokensPerPct;
  const pts = k !== null && k > 0 ? tokens / k : null;
  const points =
    pts === null
      ? ""
      : pts < 0.5
        ? ", under a point of the limit"
        : `, about ${Math.round(pts)} ${Math.round(pts) === 1 ? "point" : "points"} of the limit`;
  return {
    share,
    shareLabel: label,
    shareDetail: `${name}: ${label} of the tokens used in this 5-hour window (${formatTokens(tokens)} of ${formatTokens(total)})${points}.`,
  };
}

/** Effort levels, least first: a step down is the one before. */
const EFFORT_LEVELS = ["low", "medium", "high", "xhigh", "max"] as const;

/**
 * While a limit runs out before its reset: the agent using the most (over the
 * runaway window, or else of the 5-hour window), with the next model and the
 * next effort level down. An agent already on the cheapest of both gives way
 * to the next one.
 */
function saverModel(
  input: ModelInput,
  rows: readonly AgentRow[],
  five: FuelModel | null,
  seven: FuelModel | null,
): SaverModel | null {
  const { config, readings, now } = input;
  if (!config.panel.saver) return null;
  const out = [five, seven].find((f) => runsOut(f));
  if (!out) return null;
  const busiest = rows
    .filter((r) => (r.ratePerMin ?? 0) > 0 || (r.share ?? 0) > 0)
    .toSorted((a, b) => desc(a.ratePerMin, b.ratePerMin) || desc(a.share, b.share));
  for (const r of busiest) {
    const reading = latestFor(readings, r.address);
    const key = modelKey(reading?.modelId ?? null);
    const nextModel = cheaperModel(key);
    const effort = reading?.effort ?? null;
    const at = EFFORT_LEVELS.findIndex((e) => e === effort);
    const nextEffort = at > 0 ? EFFORT_LEVELS[at - 1] : undefined;
    if (nextModel === null && nextEffort === undefined) continue;
    const rate = r.ratePerMin ?? 0;
    const when = ` ${outSaid(out, now, config.display.clock)}, if you go on like this.`;
    return {
      key: `${out.id}:${input.limits[out.id]?.window.resetsAt ?? 0}`,
      limit: out.name,
      target: {
        terminal: r.address,
        name: r.name,
        status: r.status,
        effort,
      },
      model:
        nextModel === null || key === null
          ? null
          : { value: nextModel, label: MODEL_LABELS[nextModel], from: MODEL_LABELS[key] },
      effort:
        nextEffort === undefined || effort === null ? null : { value: nextEffort, from: effort },
      why:
        rate > 0
          ? `${r.name} uses the most right now (${formatTokens(rate)} tokens a minute).${when}`
          : `${r.name} used the most of this 5-hour window (${r.shareLabel}).${when}`,
    };
  }
  return null;
}

/** Highest first, unknown last. */
function desc(x: number | null, y: number | null): number {
  return (y ?? -1) - (x ?? -1);
}

/** A question you answer at once doesn't move its row. */
const WAITS_SEC = 3;

function sortRows(rows: AgentRow[], cfg: CockpitConfig): void {
  const herdrOrder = new Map(rows.map((r, i) => [r, i]));
  const order = (a: AgentRow, b: AgentRow) => (herdrOrder.get(a) ?? 0) - (herdrOrder.get(b) ?? 0);
  switch (cfg.agents.sort) {
    case "speed":
      rows.sort((a, b) => desc(a.speedPerMin, b.speedPerMin) || order(a, b));
      return;
    case "share":
      rows.sort((a, b) => desc(a.share, b.share) || order(a, b));
      return;
    case "context":
      rows.sort((a, b) => desc(a.ctxPct, b.ctxPct) || order(a, b));
      return;
    case "name":
      rows.sort((a, b) => {
        const x = a.name.toLowerCase();
        const y = b.name.toLowerCase();
        return x < y ? -1 : x > y ? 1 : order(a, b);
      });
      return;
    default: {
      // Who waits for you (the longest first), then the focused agent, the ones at work and idle ones.
      const waits = (r: AgentRow) => (r.waitingSec >= WAITS_SEC ? r.waitingSec : 0);
      const rank = (r: AgentRow) => (r.focused ? 0 : r.status === "idle" ? 2 : 1);
      rows.sort((a, b) => waits(b) - waits(a) || rank(a) - rank(b) || order(a, b));
    }
  }
}

/** How long something has gone on, once that's a minute. */
function lasted(sec: number): string | null {
  return sec >= 60 ? formatDuration(sec) : null;
}

/** What an agent wants while it waits for you: "wants to run the tests", or null. */
function askOf(a: AgentLite, config: CockpitConfig): string | null {
  return (config.display.privacy ? a.ask?.plain : a.ask?.text) ?? null;
}

/**
 * An agent's "now doing" line: its action while it works, what it wants while
 * it waits for you, when it finished, or the stop at a limit. Privacy mode
 * leaves out file names and commands.
 */
function doingOf(
  a: AgentLite | undefined,
  hold: AgentHold | null,
  config: CockpitConfig,
  now: number,
): Doing | null {
  if (!a) return null;
  if (hold) return { text: hold.label, time: null, level: "warn" };
  if (isLanding(a)) return { text: "landing", time: null, level: "warn" };
  const act = a.action ?? null;
  const what = act ? (config.display.privacy ? act.plain : act.text) : null;
  const since = act ? Math.max(0, now - act.t) : 0;
  switch (a.status) {
    case "working": {
      // Not counting a wait for you since it began (an approval, say): that
      // ends its stretch of work.
      const ran = Math.min(since, a.activity?.workingSec ?? since);
      return { text: what ?? "working", time: what ? lasted(ran) : null, level: "idle" };
    }
    case "blocked":
      return {
        text: askOf(a, config) ?? "waiting for you",
        time: lasted(a.activity?.waitingSec ?? 0),
        level: "warn",
      };
    case "done":
      return {
        text: act ? `finished ${formatAgo(since)}` : "finished",
        time: null,
        level: "idle",
      };
    default:
      return {
        text: act && since >= 60 ? `idle for ${formatDuration(since, true)}` : "idle",
        time: null,
        level: "idle",
      };
  }
}

/** Asked to land, and at work on its last step. */
function isLanding(a: AgentLite): boolean {
  return a.landing?.landed === false && !a.hold && a.status === "working";
}

/**
 * Whether agents go on though a limit is used up: tokens still count after the
 * ones from before it are out of the speed's average. Usage credits pay for
 * that, or an API key in one agent; Claude Code doesn't say which.
 */
function costsExtra({ config, limits, speed, now }: ModelInput): boolean {
  if (!(speed.perMin !== null && speed.perMin > 0)) return false;
  const since = [limits.fiveHour, limits.sevenDay]
    .filter((l) => l !== null && l.window.resetsAt !== null && l.window.usedPct >= 100)
    .map((l) => l?.firstSeen ?? now);
  return since.length > 0 && now - Math.max(...since) > config.speed.windowSec + 60;
}

/** An agent's stop at a usage limit, or its landing before one, worded for its row. */
function holdOf(a: AgentLite, config: CockpitConfig, now: number): AgentHold | null {
  const landed = !a.hold && a.landing?.landed === true;
  const hit = landed ? a.landing : a.hold;
  if (!hit) return null;
  // Cockpit never types into an agent that asks you something.
  const auto = config.resume.auto && a.status !== "blocked";
  const at = formatMoment(hit.resetsAt, now, config.display.clock);
  const past = hit.resetsAt <= now;
  const then = auto ? `resumes ${at}` : landed ? `resets ${at}` : `held till ${at}`;
  return {
    until: hit.resetsAt,
    limit: limitName(hit.kind),
    landed,
    auto,
    label: past ? (auto ? "resuming" : "limit reset") : landed ? `landed, ${then}` : then,
  };
}

/** The one instrument a smart strip shows: whichever matters most right now. */
export function smartPick(
  cfg: CockpitConfig,
  tapeModel: TapeModel,
  five: FuelModel | null,
  seven: FuelModel | null,
  context: ContextModel | null,
): StripKey | null {
  const s = cfg.strip;
  if (s.sevenDay && seven?.usedUp) return "sevenDay";
  if (s.fiveHour && (five?.usedUp || runsOut(five))) return "fiveHour";
  if (s.speed && tapeModel.level === "crit") return "speed";
  if (s.fiveHour && five && (five.level === "crit" || five.level === "warn")) return "fiveHour";
  if (s.context && context?.level === "crit") return "context";
  if (s.sevenDay && seven?.level === "crit") return "sevenDay";
  if (s.speed) return "speed";
  if (s.fiveHour && five) return "fiveHour";
  if (s.sevenDay && seven) return "sevenDay";
  if (s.context && context) return "context";
  return null;
}

/** Which tokens a day's bar counts, as the speedometer does. */
const DAY_UNITS = {
  new: ["new tokens", "New tokens (input, cache writes and output; not cache reads)"],
  all: ["tokens", "Tokens (cache reads included)"],
  output: ["output tokens", "Output tokens"],
} as const;

/** The daily use chart: a bar a day, with its cost from the day Cockpit began counting it. */
function dailyChart(input: ModelInput): DailyChart | null {
  const d = input.daily;
  const { config, now } = input;
  if (!d || !config.panel.days) return null;
  const [unit, unitLong] = DAY_UNITS[config.speed.count];
  const clock = config.display.clock;
  const days = historyDays(d.days, now);
  let costSum = 0;
  let costKnown = false;
  const bars = days.map((day, i): DailyBar => {
    const tokens = countTokens(day.totals, config.speed.count);
    const until = days[i + 1]?.from ?? Infinity;
    const cost = day.totals.costUsd;
    const parts = [
      tokens > 0 ? `${formatTokens(tokens)} ${unit}${day.today ? " so far" : ""}` : "nothing used",
    ];
    if (cost !== null && cost > 0) {
      costSum += cost;
      costKnown = true;
      // Counting began that day: the cost covers only the rest of it.
      const from =
        d.since > day.from && d.since < until ? ` since ${formatClock(d.since, clock)}` : "";
      parts.push(`${formatUsd(cost)}${from}`);
    }
    return {
      from: day.from,
      label: String(new Date(day.from * 1000).getDate()),
      tokens,
      today: day.today,
      tip: `${formatDate(day.from)}${day.today ? ", today" : ""}: ${parts.join(" · ")}`,
    };
  });
  const used = bars.filter((b) => b.tokens > 0);
  if (d.scanned && used.length === 0) return null;
  const avg = used.reduce((s, b) => s + b.tokens, 0) / Math.max(1, used.length);
  const since = `${formatDate(d.since)}, ${formatClock(d.since, clock)}`;
  const costNote = costKnown
    ? `Cost is Claude Code's own estimate, from its status line, counted since ${since}: ${formatUsd(costSum)} in all.`
    : `Cost is counted from ${since} on, from Claude Code's status line.`;
  return {
    bars,
    max: Math.max(1, ...bars.map((b) => b.tokens)),
    scanning: !d.scanned,
    label: !d.scanned ? "reading past days…" : `avg ${formatTokens(avg)} a day`,
    detail: !d.scanned
      ? `Reading the last ${KEEP_DAYS} days of Claude Code's transcripts, once. Only totals are kept, in days.json.`
      : [
          `${unitLong} per day over the last ${HISTORY_DAYS} days, read from Claude Code's transcripts, as on the speedometer.`,
          `The average is of the ${used.length} ${used.length === 1 ? "day" : "days"} with any use.`,
          costNote,
        ].join(" "),
  };
}

/** What each open agent used today: every session its terminal ran, their subagents included. */
function usedToday(
  rows: readonly AgentRow[],
  daily: Counted,
  { readings, now }: ModelInput,
): AgentUse[] {
  const { day, use } = daily.sessions;
  if (day !== dayKey(now)) return [];
  return rows.map(({ address, pane, name }) => {
    const all = noUse();
    for (const r of readings) {
      const one = r.terminal === address ? use[r.sessionId] : undefined;
      if (one) addUse(all, one);
    }
    return { address, pane, name, use: all };
  });
}

function co2(input: ModelInput, rows: readonly AgentRow[]): Co2Model {
  const d = input.daily;
  if (!d) return { state: "counting", view: null };
  return co2Model(d, usedToday(rows, d, input), input.config.co2.grid, input.now);
}

export function buildModel(input: ModelInput): Model {
  const { config, now, readings } = input;
  const privacy = config.display.privacy;
  const byUse = paidByUse(input.connected, input.limits, input.daily?.days ?? {});

  const rows: AgentRow[] = input.agents.map((a, i) => {
    const r = latestFor(readings, a.address);
    const ctxPct = r?.context.usedPct ?? null;
    return {
      address: a.address,
      pane: a.pane,
      name: privacy ? `Agent ${i + 1}` : a.name,
      space: privacy ? "" : a.space,
      status: a.status,
      focused: a.focused || a.address === input.focusedTerminal,
      ctxPct,
      ctxLevel: contextLevel(ctxPct, config),
      ...cacheOf(r, input, byUse),
      model: r?.modelName ?? null,
      reported: r !== null,
      silent: isSilent(a, r, input),
      speedPerMin: a.activity?.perMin ?? null,
      costUsd: r?.costUsd ?? null,
      linesAdded: r?.linesAdded ?? null,
      linesRemoved: r?.linesRemoved ?? null,
      apiMs: r?.apiMs ?? null,
      workingSec: a.activity?.workingSec ?? 0,
      waitingSec: a.activity?.waitingSec ?? 0,
      ratePerMin: a.activity?.ratePerMin ?? null,
      ...shareOf(a.activity?.windowTokens ?? null, input, privacy ? `Agent ${i + 1}` : a.name),
      shareTop: false,
      ask: a.status === "blocked" ? askOf(a, config) : null,
      hold: holdOf(a, config, now),
      landing: isLanding(a),
      doing: null,
      pr: r?.pr && config.agents.pr ? pullOf(r.pr, r.at, now) : null,
    };
  });
  const biggest = rows.reduce<AgentRow | null>(
    (best, r) => ((r.share ?? 0) > (best?.share ?? 0) ? r : best),
    null,
  );
  if (biggest && (biggest.share ?? 0) >= 0.01) biggest.shareTop = true;
  if (config.agents.doing) {
    for (const [i, row] of rows.entries())
      row.doing = doingOf(input.agents[i], row.hold, config, now);
  }
  sortRows(rows, config);

  let context: ContextModel | null = null;
  const withCtx = rows.filter((r): r is AgentRow & { ctxPct: number } => r.ctxPct !== null);
  if (config.context.source === "highest") {
    const top = withCtx.reduce<(AgentRow & { ctxPct: number }) | null>(
      (best, r) => (!best || r.ctxPct > best.ctxPct ? r : best),
      null,
    );
    if (top) context = { pct: top.ctxPct, level: contextLevel(top.ctxPct, config), of: top.name };
  } else {
    const focused = withCtx.find((r) => r.focused);
    const pick =
      focused ??
      withCtx.reduce<(AgentRow & { ctxPct: number }) | null>((best, r) => {
        const at = latestFor(readings, r.address)?.at ?? 0;
        const bestAt = best ? (latestFor(readings, best.address)?.at ?? 0) : -1;
        return at > bestAt ? r : best;
      }, null);
    if (pick)
      context = { pct: pick.ctxPct, level: contextLevel(pick.ctxPct, config), of: pick.name };
  }

  const fiveHour = byUse ? null : fuel("fiveHour", input);
  const sevenDay = byUse ? null : fuel("sevenDay", input);
  const { clock } = config.display;
  const spent = byUse && input.daily ? spentOf(input.daily, input.limits.spend, now, clock) : null;
  const tapeModel = tape(
    input,
    [fiveHour, sevenDay].some((f) => f?.usedUp),
  );

  const focusedRow = rows.find((r) => r.focused);
  const headerReading =
    (focusedRow ? latestFor(readings, focusedRow.address) : null) ??
    readings.reduce<TapReading | null>((best, r) => (!best || r.at > best.at ? r : best), null);
  const latestAt = readings.reduce((m, r) => Math.max(m, r.at), 0);
  const targetTerminal = headerReading?.terminal ?? null;
  const targetRow =
    targetTerminal === null ? undefined : rows.find((r) => r.address === targetTerminal);
  const target: HeaderTarget | null =
    targetTerminal !== null && targetRow
      ? {
          terminal: targetTerminal,
          name: targetRow.name,
          status: targetRow.status,
          effort: headerReading?.effort ?? null,
        }
      : null;

  return {
    tape: tapeModel,
    outlook:
      spent?.outlook ??
      outlookOf(fiveHour, sevenDay, now, clock, {
        held: rows.flatMap((r) => r.hold ?? []),
        extra: costsExtra(input),
        resume: config.resume.auto,
      }),
    spent,
    fiveHour,
    sevenDay,
    glide: glideChart(fiveHour, input),
    weekGlide: weekChart(sevenDay, input),
    spare: spareModel(fiveHour, sevenDay),
    saver: saverModel(input, rows, fiveHour, sevenDay),
    daily: dailyChart(input),
    co2: co2(input, rows),
    context,
    agents: rows,
    lights: lights(input, tapeModel, fiveHour, sevenDay, context, rows),
    header: {
      model: headerReading?.modelName ?? null,
      effort: headerReading?.effort ?? null,
      updated: latestAt > 0 ? formatAgo(now - latestAt) : null,
      target,
      models: modelFamilies(input.catalog ?? null, headerReading?.modelId ?? null),
    },
    smart: smartPick(config, tapeModel, fiveHour, sevenDay, context),
    quiet: config.strip.quiet && !input.agents.some((a) => a.status === "working"),
    connected: input.connected,
    hasReadings: readings.length > 0,
  };
}
