// The engine behind every copy of the view: the strip in the status bar and
// any open panel share one Hub. One copy at a time (the owner) does the work:
// it watches the tap folder and config.json, and reads new transcript lines.
// When the owner closes, the next copy's tick takes over. Every copy waits on
// changed() and redraws itself when the Hub publishes.

import * as fs from "fs/promises";
import type { AsyncContext, Context } from "gpui-kit";
import {
  agents,
  checking,
  exec,
  focused,
  readTextFile,
  watchFolder,
  window as herdrWindow,
  writeTextFile,
  type AgentInfo,
} from "herdr";
import { isCatalogFile, parseCatalog, type Catalog } from "../core/catalog.ts";
import {
  DEFAULT_CONFIG,
  cloneConfig,
  parseConfigText,
  scaleSetting,
  serializeConfig,
  withValue,
  type CockpitConfig,
  type CountMode,
} from "../core/config.ts";
import {
  expandHome,
  planConnect,
  planDisconnect,
  statusLineOf,
  tapPathExpr,
} from "../core/connect.ts";
import { pad2 } from "../core/format.ts";
import {
  afterReply,
  latestLimits,
  limitsAt,
  mergeKnown,
  NO_LIMITS,
  parseKnownLimits,
  serializeKnownLimits,
  type AccountLimits,
} from "../core/limits.ts";
import {
  buildModel,
  type AgentActivity,
  type AgentLite,
  type AgentStatus,
  type Model,
} from "../core/model.ts";
import { demoConfig, demoInput, demoRequests } from "../core/demo.ts";
import { OWN_DATES_EXAMPLE, parseOwnDates, type OwnDates } from "../core/dates.ts";
import { askedFor, withCall, withResults, type LatestCalls } from "../core/asking.ts";
import type { Action } from "../core/doing.ts";
import type { ForecastInput, LimitId } from "../core/forecast.ts";
import {
  FIVE_HOUR_SHAPE,
  priceOfUsed,
  usualCost,
  usualWindow,
  WEEK_SHAPE,
  type Used,
  type UsualWindow,
} from "../core/ghost.ts";
import { emptyHistory } from "../core/history.ts";
import type { Logbook } from "../core/logbook.ts";
import {
  heldAt,
  limitName,
  menuShowing,
  RESUME_TEXT,
  RESUME_WITHIN_SEC,
  resumeDue,
  type LastTurn,
  type LimitHit,
} from "../core/hold.ts";
import {
  askDue,
  claimAsk,
  claimGoOn,
  endLanding,
  followLandings,
  goOnDue,
  goOnText,
  landBefore,
  landingOf,
  landText,
  noteAsked,
  sharesLimit,
  type Look,
  type LowLimit,
} from "../core/landing.ts";
import { justStopped, refusalOf, type Refusal } from "../core/hc.ts";
import { agentName } from "../core/names.ts";
import {
  FIVE_HOURS,
  LimitHistory,
  movedInWindow,
  movedLately,
  pointCost,
  speedLimit,
} from "../core/pace.ts";
import { RECENT_MS, type FinishedRequest } from "../core/scenes.ts";
import { BoundedSet, SpeedMeter, tapeScale } from "../core/speed.ts";
import { parseStatusSummary, STATUS_SUMMARY } from "../core/status.ts";
import { usePrice } from "../core/prices.ts";
import { parseTapFile, type TapReading } from "../core/tap.ts";
import { trackTurn, turnAction, type TurnTrack } from "../core/turn.ts";
import {
  countTokens,
  doneCalls,
  nextOffset,
  parseAssistantLine,
  parseTailOutput,
  isTranscriptPath,
  readOrder,
  sessionOfTranscript,
  TAIL_SCRIPT,
  type TailChunk,
} from "../core/transcript.ts";
import { DailyUse } from "./daily.ts";
import { paths } from "./env.ts";
import { Jobs } from "./jobs.ts";
import { Landings } from "./landings.ts";
import { readSure } from "./read.ts";
import { WindowFile } from "./window-file.ts";

/** Bytes read from one transcript per pass; exec's output limit is 8 MiB. */
const READ_CAP = 4 * 1024 * 1024;
/** Where the settings go that Reset, or a change of a file with mistakes, would lose. */
const OLD_CONFIG = "config.old.json";
/**
 * A transcript seen for the first time: its newest READ_CAP bytes are read at
 * once, so the speed is right on the first pass; the rest, back to LOOK_BACK
 * before the end, fills in over the next passes for the speed limit.
 */
const LOOK_BACK = 12 * 1024 * 1024;
/** The backfill reads this far past where the first read began, so the line split there isn't lost. */
const OVERLAP = 64 * 1024;
const MAX_BACKFILLS = 4;
/** Long enough to cover a whole 5-hour window. */
const KEEP_EVENTS_MS = 5.5 * 3600_000;
const DISCOVER_MS = 30_000;
const IDLE_POLL_MS = 30_000;
const ACTIVE_FOR_MS = 120_000;
const PRUNE_MS = 3600_000;
const CONNECT_CHECK_MS = 60_000;
/** Claude Code fetches its list of models about once an hour. */
const CATALOG_MS = 10 * 60_000;
/** One file per account. */
const MAX_CATALOGS = 8;
const CALIBRATION_TTL_MS = 6 * 3600_000;
/** Each session's own events are kept this long: a whole 5-hour window, for each agent's share of it. */
const KEEP_SESSION_MS = KEEP_EVENTS_MS;
/** A working agent may pause this long (between tools, say) and still count as working non-stop. */
const WORK_GAP_MS = 20_000;
/** The speed bar's picture stands still this long after the last agent stopped and the speed fell to nothing. */
const STILL_AFTER_MS = 8000;
const STATUS_EVERY_MS = 5 * 60_000;
const STATUS_TIMEOUT_MS = 15_000;
/** Points on the glide chart's curve. */
const CURVE_STEPS = 120;
/** Transcripts read per pass; with more, the rest take turns. */
const MAX_TRANSCRIPTS = 16;
/** A session's last turn is forgotten this long after it, unless a limit stopped it. */
const KEEP_TURN_MS = 6 * 3600_000;
/** What an agent asked stays longer: it may wait for you over a weekend. */
const KEEP_CALLS_MS = 72 * 3600_000;
/** A limit this nearly used up keeps Cockpit reading while Herdr is hidden: an agent may stop at it. */
const NEAR_LIMIT_PCT = 95;

export type Role = "strip" | "panel";

export interface HubView {
  readonly role: Role;
  /** Which copy this is, for diagnostics. */
  readonly serial: number;
}

export interface ConnectState {
  busy: boolean;
  /** A change waiting for the person to confirm it. */
  pending: {
    action: "connect" | "disconnect";
    path: string;
    before: string | null;
    after: string | null;
  } | null;
  /** The exact change is on show; if not, it's about to be made. */
  shown: boolean;
  message: string | null;
  error: boolean;
}

const QUIET: ConnectState = {
  busy: false,
  pending: null,
  shown: false,
  message: null,
  error: false,
};

/** What Herdr tells about Claude Code's agents; `key` is the same as long as that is. */
interface Live {
  agents: Pick<AgentLite, "address" | "pane" | "status" | "name" | "space" | "focused">[];
  terminal: string | null;
  key: string;
}

function isClaude(a: AgentInfo): boolean {
  return a.app === "claude-code" || a.program.key === "claude";
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function stamp(d = new Date()): string {
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
}

class Hub {
  config: CockpitConfig = cloneConfig(DEFAULT_CONFIG);
  warnings: string[] = [];
  connected: boolean | null = null;
  /** Since when this knows that it is, unix seconds. */
  private connectedAt = 0;
  /** Claude Code has a status line of the person's own. */
  ownLine = false;
  connect: ConnectState = QUIET;

  private configText: string | null = null;
  /** The person's own dates (dates.json): the "Mine" lane, what's wrong, whether the file is there. */
  ownDates: OwnDates & { exists: boolean; version: number } = {
    calendar: null,
    problems: [],
    exists: false,
    version: 0,
  };
  /** dates.json as last read; undefined before the first read. */
  private ownDatesText: string | null | undefined = undefined;
  private configLoaded = false;
  /** config.json had mistakes when it was read: saving a change would lose what they were. */
  private configFlawed = false;
  private readonly readings = new Map<string, TapReading>();
  /** The newest of each limit window, kept past its reset and across restarts (limits.json). */
  private known: AccountLimits = NO_LIMITS;
  /** limits.json's text when last read or written, for writing it safely. */
  private knownText: string | null = null;
  /** The 5-hour windows seen, for your usual window (windows.json). */
  private readonly fives = new WindowFile("windows.json", FIVE_HOUR_SHAPE);
  private usual: UsualWindow | null = null;
  /** The weekly windows seen, for the weekly chart's line (weeks.json). */
  private readonly weeks = new WindowFile("weeks.json", WEEK_SHAPE);
  /** Tokens and cost per day (days.json), for the daily use chart and the CO₂ page; and the logbook. */
  private readonly daily = new DailyUse();
  /** Where the transcripts beyond one pass's share take turns from. */
  private readTurn = 0;
  private readonly history = new LimitHistory();
  private readonly meter = new SpeedMeter(KEEP_EVENTS_MS);
  /** Each session's own events (subagents' included), for per-agent speed and 5-hour share. */
  private readonly sessionMeters = new Map<string, SpeedMeter>();
  /** Per terminal: since when an agent has worked without stopping for you, and when it last did. */
  private readonly working = new Map<string, { since: number; last: number }>();
  /** Per terminal: since when an agent has waited for you. */
  private readonly waiting = new Map<string, number>();
  /** Per terminal: when its current turn began, so the last turn's steps don't show as now. */
  private readonly turns = new Map<string, TurnTrack>();
  /** Per session: its latest turn on the main thread, to tell when a usage limit stopped it. */
  private readonly lastTurns = new Map<string, LastTurn>();
  /** Per session: what it last started doing on its main thread (a tool, a reply, thinking). */
  private readonly lastActions = new Map<string, Action>();
  /** Each session's latest message's tool calls, for what its agent asks when it waits for you. */
  private readonly lastCalls = new Map<string, LatestCalls>();
  /** Per session and reset: how often Cockpit typed "continue" into it, and when last. */
  private readonly resumeTries = new Map<string, { count: number; at: number }>();
  private resuming = false;
  /** The agents asked to land before a limit (landings.json). */
  private readonly landings = new Landings();
  private landing = false;
  /** The status page's last summary, and whether the last read failed. */
  private serviceRaw: unknown = null;
  private serviceError = false;
  private lastStatusCheck = 0;
  private statusChecking = false;
  /** Tokens added up over the 5-hour window, for the glide chart. */
  private curve: { points: Array<{ t: number; tokens: number }>; fromStart: boolean } | null = null;
  private recentPerMin: number | null = null;
  /** When each limit runs out, as it showed last, so the time doesn't flicker. */
  private shownOut: Partial<Record<LimitId, number | null>> = {};
  /** What the views show: see `model`. Once there's news it's stale. */
  private made: { model: Model; live: Live; at: number } | null = null;
  private stale = false;
  /** Showing sample data (`cockpit.demo`), for screenshots. */
  demo = false;
  /** The strips showing now: without one, the panel answers commands itself. */
  readonly strips = new Set<HubView>();
  /** When adding to or removing from the status bar started; 0 when nothing runs. */
  private setupAt = 0;
  /** What the last Add or Remove did, or why it couldn't. */
  setupNote: { text: string; ok: boolean; at: number } | null = null;
  /** A note above the panel's menu: what was typed into an agent or why not, or where Cockpit opens now. */
  note: { text: string; error: boolean; at: number } | null = null;
  private readonly seen = new BoundedSet<string>(50_000);
  private readonly offsets = new Map<string, number>();
  /** Per transcript: from when its usage is fully known (unix seconds); -Infinity when read from its start. */
  private readonly reach = new Map<string, number>();
  /** Transcripts whose older bytes are still being read, newest first already done. */
  private readonly backfill = new Map<
    string,
    { from: number; next: number; end: number; earliest: number | null }
  >();
  /** Transcripts whose newest bytes haven't all been read yet (they grew by more than a read). */
  private readonly behind = new Set<string>();
  private speedPerMin: number | null = null;
  private scaleMax = 1000;
  private tokensPerPct: number | null = null;
  /** The same in money (see prices.ts). */
  private pricePerPct: number | null = null;
  private calibration: { at: number; mode: CountMode } | null = null;
  /** Token counts are complete from here on (unix seconds): calibration uses nothing older. */
  private coverageFrom: number | null = null;
  private sawTranscripts = false;

  private owner: HubView | null = null;
  private readonly jobs = new Jobs();
  private watching = false;
  private polling = false;
  private lastPoll = 0;
  private lastDiscover = 0;
  private lastPrune = 0;
  private lastConnectCheck = 0;
  /** Claude Code's list of the models the account can use; null without one. */
  private catalog: Catalog | null = null;
  private lastCatalog = 0;
  private lastActivity = 0;
  /** When an agent last worked, or tokens still counted. */
  private lastStir = 0;
  private waiters: Array<() => void> = [];

  /** Resolves the next time anything changes. */
  changed(): Promise<void> {
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  /** Shows a note above the panel's menu for a moment. */
  say(text: string, error = false): void {
    this.note = { text, error, at: Date.now() };
    this.publish();
  }

  /** Draws every copy again: something they all show has changed. */
  publish(): void {
    this.stale = true;
    const waiting = this.waiters;
    this.waiters = [];
    for (const wake of waiting) wake();
  }

  detach(view: HubView): void {
    // A poll cut short has read half of it at most: the next owner starts over at once.
    if (this.owner === view && this.polling) this.lookAgain();
    this.jobs.release(view);
    if (this.owner === view) {
      this.owner = null;
      this.watching = false;
    }
  }

  /** Runs work for a copy, safely cut short if that copy closes (see Jobs). */
  job(
    view: HubView,
    cx: Context,
    body: (cx: AsyncContext) => Promise<void>,
    end?: () => void,
  ): void {
    this.jobs.run(view, cx, body, end);
  }

  /** The panes whose agents wait for you, the longest wait first, as on Claude's page. */
  waitingPanes(): string[] {
    const now = Date.now();
    const since = (a: AgentInfo): number => this.waiting.get(a.address) ?? now;
    return agents()
      .filter((a) => isClaude(a) && a.status === "blocked")
      .toSorted((a, b) => since(a) - since(b))
      .map((a) => a.pane);
  }

  /** A page that shows the counts is open: keep them fresh. */
  watchingUse(): void {
    this.daily.looking();
  }

  /** The logbook as last counted; null before it was read. */
  get logbook(): Logbook | null {
    return this.daily.logbook;
  }

  /** The pane of each session open in Herdr. */
  openSessions(): Map<string, string> {
    const latest = this.latestByTerminal();
    const open = new Map<string, string>();
    for (const a of agents().filter(isClaude)) {
      const session = latest.get(a.address)?.sessionId;
      if (session) open.set(session, a.pane);
    }
    return open;
  }

  /** Called by every copy every few seconds; only the owner works. */
  tick(view: HubView, cx: AsyncContext): void {
    if (checking()) return;
    if (this.owner !== null && this.owner !== view) return;
    if (this.owner === null) {
      this.owner = view;
      this.watching = false;
    }
    if (!this.watching) {
      this.watching = true;
      this.watch(view, cx);
    }
    // config.json says where Claude Code keeps its files, and what's switched off.
    if (!this.configLoaded) return;
    const now = Date.now();
    this.trackAgents(now);
    if (this.anyWorking() || (this.speedPerMin ?? 0) > 0) this.lastStir = now;
    this.resumeHeld(view, cx);
    this.land(view, cx);
    // Hidden, Cockpit reads only while an agent may be stopping at a limit
    // (to land it before, or type "continue" into it when it resets).
    const hidden = herdrWindow()?.visible === false;
    if (hidden && !this.mayHold(now / 1000)) return;
    // Daily use reads only what's new since its last look, so it can wait while hidden.
    if (!hidden && this.daily.due(now)) {
      this.daily.busy = true;
      this.job(
        view,
        cx,
        () => this.daily.pass(this.claudeDir()),
        () => {
          this.daily.busy = false;
          this.publish();
        },
      );
    }
    const active = !hidden && (this.anyWorking() || now - this.lastActivity < ACTIVE_FOR_MS);
    const every = active
      ? this.config.pollSec * 1000
      : Math.max(IDLE_POLL_MS, this.config.pollSec * 1000);
    if (this.polling || now - this.lastPoll < every) return;
    this.polling = true;
    this.lastPoll = now;
    this.job(
      view,
      cx,
      (cx) => this.poll(cx),
      () => {
        this.polling = false;
        this.statusChecking = false;
      },
    );
  }

  private anyWorking(): boolean {
    return agents().some((a) => isClaude(a) && a.status === "working");
  }

  /**
   * Notes since when each agent has worked without a stop, or waited for you.
   * Waiting, or finishing its turn, ends a stretch of work at once; any other
   * pause only after WORK_GAP_MS, so a flicker between tools doesn't.
   */
  private trackAgents(now: number): void {
    const present = new Set<string>();
    for (const a of agents()) {
      if (!isClaude(a)) continue;
      present.add(a.address);
      const w = this.working.get(a.address);
      if (a.status === "working") {
        if (!w || now - w.last > WORK_GAP_MS)
          this.working.set(a.address, { since: now, last: now });
        else w.last = now;
      } else if (a.status === "blocked" || a.status === "done") {
        this.working.delete(a.address);
      }
      if (a.status === "blocked") {
        if (!this.waiting.has(a.address)) this.waiting.set(a.address, now);
      } else {
        this.waiting.delete(a.address);
      }
      this.turns.set(a.address, trackTurn(this.turns.get(a.address), a.status, now));
    }
    for (const k of this.working.keys()) if (!present.has(k)) this.working.delete(k);
    for (const k of this.waiting.keys()) if (!present.has(k)) this.waiting.delete(k);
    for (const k of this.turns.keys()) if (!present.has(k)) this.turns.delete(k);
  }

  /**
   * Tokens used in the 5-hour window so far: in all, and per terminal (every
   * session that ran there, subagents included); null with no window known.
   */
  private windowShare(
    now: number,
    nowMs: number,
  ): { total: number; of: (terminal: string) => number } | null {
    const resetsAt = limitsAt(this.known, now).fiveHour?.window.resetsAt ?? null;
    if (resetsAt === null) return null;
    const fromMs = (resetsAt - FIVE_HOURS) * 1000;
    const mode = this.config.speed.count;
    const byTerminal = new Map<string, number>();
    for (const r of this.readings.values()) {
      if (r.terminal === null) continue;
      const used = this.sessionMeters.get(r.sessionId)?.sum(fromMs, nowMs, mode) ?? 0;
      byTerminal.set(r.terminal, (byTerminal.get(r.terminal) ?? 0) + used);
    }
    return {
      total: this.meter.sum(fromMs, nowMs, mode),
      of: (terminal) => byTerminal.get(terminal) ?? 0,
    };
  }

  private activityFor(
    address: string,
    status: AgentStatus,
    reading: TapReading | null,
    now: number,
  ): AgentActivity {
    const cfg = this.config;
    const mode = cfg.speed.count;
    const meter = reading ? this.sessionMeters.get(reading.sessionId) : undefined;
    const w = this.working.get(address);
    const since = this.waiting.get(address);
    return {
      perMin: meter ? meter.perMinute(now, cfg.speed.windowSec * 1000, mode) : null,
      ratePerMin: meter ? meter.perMinute(now, cfg.runaway.minutes * 60_000, mode) : null,
      workingSec:
        status === "working" && w && now - w.last <= WORK_GAP_MS ? (now - w.since) / 1000 : 0,
      waitingSec: status === "blocked" && since !== undefined ? (now - since) / 1000 : 0,
    };
  }

  // ---- watching files ----------------------------------------------------

  private watch(view: HubView, cx: AsyncContext): void {
    const p = paths();
    cx.spawn(async (cx) => {
      await this.loadConfig(cx);
      cx.spawn((cx) => this.checkConnected(cx));
      // The first tick waited for the settings: here's the rest of it.
      this.tick(view, cx);
      await this.loadOwnDates(cx);
      await this.landings.load();
      for (;;) {
        try {
          await fs.mkdir(p.configDir, { recursive: true });
          await watchFolder(p.configDir);
        } catch {
          await cx.sleep(30_000);
        }
        await this.loadConfig(cx);
        await this.loadOwnDates(cx);
        await this.landings.load();
      }
    });
    cx.spawn(async (cx) => {
      // Private, like the readings in it: they name your sessions and folders.
      await exec("sh", [
        "-c",
        'umask 077 && mkdir -p "$1" && chmod 700 "$1" "$(dirname "$1")"',
        "sh",
        p.tapDir,
      ]).catch(() => null);
      await this.loadKnown();
      await this.fives.load(cx);
      this.usual = usualWindow(this.fives.windows, Date.now() / 1000);
      await this.weeks.load(cx);
      await this.daily.load();
      await this.loadAllTaps();
      for (;;) {
        try {
          const changed = await watchFolder(p.tapDir);
          // The folder itself means "reload everything"; nothing means the
          // watch was let go (Herdr reclaims idle ones), so changes since are
          // unknown: reload then too.
          await (changed.length === 0 || changed.includes(p.tapDir)
            ? this.loadAllTaps()
            : this.loadTaps(changed));
        } catch {
          await cx.sleep(15_000);
          await this.loadAllTaps();
        }
      }
    });
  }

  /**
   * Takes new settings. A different Claude Code folder means other
   * transcripts and another settings.json: look again at once, not at the
   * next round of checks a minute later.
   */
  private useConfig(next: CockpitConfig): void {
    const moved = next.claude.configDir !== this.config.claude.configDir;
    this.config = next;
    if (!moved) return;
    this.lookAgain();
    this.daily.soon();
  }

  /** The next poll comes at once, and looks for everything again. */
  private lookAgain(): void {
    this.lastDiscover = 0;
    this.lastConnectCheck = 0;
    this.lastCatalog = 0;
    this.lastStatusCheck = 0;
    this.lastPoll = 0;
  }

  private async loadConfig(cx: AsyncContext): Promise<void> {
    const text = await readSure(paths().configFile, cx);
    if (this.configLoaded && text === this.configText) return;
    this.configLoaded = true;
    this.configText = text;
    const { config, warnings } = parseConfigText(text);
    this.useConfig(config);
    this.warnings = warnings;
    this.configFlawed = warnings.length > 0;
    this.publish();
  }

  /** Reads dates.json again, when it has changed. */
  private async loadOwnDates(cx: AsyncContext): Promise<void> {
    const text = await readSure(paths().datesFile, cx);
    if (text === this.ownDatesText) return;
    this.ownDatesText = text;
    this.ownDates = {
      ...parseOwnDates(text),
      exists: text !== null,
      version: this.ownDates.version + 1,
    };
    this.publish();
  }

  /** Writes dates.json with one example date to change; never over a file that's there. */
  async createOwnDates(cx: AsyncContext): Promise<void> {
    const p = paths();
    let failed: string | null = null;
    try {
      await fs.mkdir(p.configDir, { recursive: true });
      await writeTextFile(p.datesFile, OWN_DATES_EXAMPLE, null);
    } catch (e) {
      failed = errorText(e);
    }
    await this.loadOwnDates(cx);
    // A file that was there already isn't a problem: it has just been read.
    if (failed !== null && !this.ownDates.exists) {
      this.ownDates = { ...this.ownDates, problems: [`Couldn't create it: ${failed}`] };
      this.publish();
    }
  }

  private async loadAllTaps(): Promise<void> {
    const dir = paths().tapDir;
    const names = await fs.readdir(dir).catch(() => null);
    if (names === null) return;
    const removed = this.dropGone(names);
    await this.loadTaps(
      names.map((n) => `${dir}/${n}`),
      removed,
    );
  }

  /** Forgets sessions whose files are gone (pruned after a week); true if any were. */
  private dropGone(names: readonly string[]): boolean {
    const present = new Set(names.filter((n) => n.endsWith(".json")).map((n) => n.slice(0, -5)));
    let removed = false;
    // Deleting from a Map while iterating it is safe.
    for (const id of this.readings.keys()) {
      if (present.has(id)) continue;
      this.readings.delete(id);
      removed = true;
    }
    return removed;
  }

  private async loadTaps(files: readonly string[], changedAlready = false): Promise<void> {
    let changed = changedAlready;
    let missing = false;
    for (const file of files) {
      const name = file.slice(file.lastIndexOf("/") + 1);
      if (!name.endsWith(".json") || name.startsWith(".")) continue;
      const text = await readTextFile(file).catch(() => null);
      if (text === null) missing = true;
      const reading = text === null ? null : parseTapFile(text);
      if (!reading) continue;
      const before = this.readings.get(reading.sessionId);
      if (before && before.at > reading.at) continue;
      this.readings.set(reading.sessionId, reading);
      this.known = afterReply(this.known, before, reading, this.readings.values());
      this.daily.noteCost(reading.sessionId, reading.costUsd, reading.at);
      this.lastActivity = Math.max(this.lastActivity, reading.at * 1000);
      changed = true;
    }
    if (missing && !changedAlready) {
      const names = await fs.readdir(paths().tapDir).catch(() => null);
      if (names !== null && this.dropGone(names)) changed = true;
    }
    if (!changed) return;
    await this.updateKnown();
    this.publish();
  }

  /** Folds the readings into the known limits, saves them if they moved, and notes the 5-hour level. */
  private async updateKnown(): Promise<void> {
    this.known = latestLimits(this.readings.values(), this.known);
    const nowSec = Date.now() / 1000;
    const { fiveHour: five, sevenDay: week } = limitsAt(this.known, nowSec);
    let rolled = false;
    if (five && five.window.resetsAt !== null) {
      const { usedPct, resetsAt } = five.window;
      this.history.add({ t: five.firstSeen, usedPct, resetsAt });
      // A new window: the last one is done, so the usual one may change.
      const used = this.usedSince(resetsAt - FIVE_HOURS);
      rolled = this.fives.record(resetsAt, nowSec, usedPct, used) === true;
      if (rolled) this.usual = usualWindow(this.fives.windows, nowSec);
    }
    const weekRolled =
      week !== null &&
      week.window.resetsAt !== null &&
      this.weeks.record(week.window.resetsAt, nowSec, week.window.usedPct) === true;
    await this.saveKnown();
    await this.fives.save(rolled);
    await this.weeks.save(weekRolled);
  }

  private knownFile(): string {
    return `${paths().configDir}/limits.json`;
  }

  private async loadKnown(): Promise<void> {
    const text = await readTextFile(this.knownFile()).catch(() => null);
    this.knownText = text;
    this.known = mergeKnown(this.known, parseKnownLimits(text));
  }

  private async saveKnown(): Promise<void> {
    const file = this.knownFile();
    const text = serializeKnownLimits(this.known);
    if (text === this.knownText) return;
    try {
      await fs.mkdir(paths().configDir, { recursive: true });
      await writeTextFile(file, text, this.knownText);
      this.knownText = text;
    } catch {
      // Changed underneath (another Herdr window): what this one knows is merged
      // with that, so write over it.
      try {
        const current = await readTextFile(file).catch(() => null);
        this.known = mergeKnown(this.known, parseKnownLimits(current));
        const merged = serializeKnownLimits(this.known);
        await writeTextFile(file, merged, current);
        this.knownText = merged;
      } catch {
        // Not saved: it's kept in memory and saved with the next change.
      }
    }
  }

  // ---- reading transcripts -------------------------------------------------

  private async poll(cx: AsyncContext): Promise<void> {
    const now = Date.now();
    if (this.coverageFrom === null) this.coverageFrom = now / 1000;
    if (now - this.lastDiscover >= DISCOVER_MS) {
      this.lastDiscover = now;
      await this.discover();
    }
    const pass = readOrder(
      [...this.offsets.keys()],
      this.hotTranscripts(),
      this.readTurn,
      MAX_TRANSCRIPTS,
    );
    this.readTurn = pass.next;
    for (const file of pass.files) await this.readTranscript(file);
    for (const file of [...this.backfill.keys()].slice(0, MAX_BACKFILLS)) {
      await this.backfillTranscript(file);
    }
    this.meter.prune(now);
    for (const [sid, m] of this.sessionMeters) {
      m.prune(now);
      if (m.size === 0) this.sessionMeters.delete(sid);
    }
    this.history.prune(now / 1000);
    this.pruneTurns(now / 1000);
    this.updateSpeed(now);
    await this.checkStatus(cx);
    if (now - this.lastPrune >= PRUNE_MS) {
      this.lastPrune = now;
      // Readings of sessions untouched for a week, and what the tap left when it was stopped midway.
      const old = ["(", "-name", "*.json", "-o", "-name", ".*.tmp", ")", "-mtime", "+7"];
      await exec("find", [paths().tapDir, ...old, "-delete"]).catch(() => null);
    }
    if (now - this.lastConnectCheck >= CONNECT_CHECK_MS) await this.checkConnected(cx);
    if (now - this.lastCatalog >= CATALOG_MS) {
      this.lastCatalog = now;
      await this.readCatalog();
    }
    this.publish();
  }

  /** Claude Code keeps a catalog for each account it was used with: the last one fetched counts. */
  private async readCatalog(): Promise<void> {
    const dir = `${this.claudeDir()}/cache/model-catalog`;
    const names = ((await fs.readdir(dir).catch(() => null)) ?? []).filter(isCatalogFile);
    let last: Catalog | null = null;
    for (const name of names.slice(0, MAX_CATALOGS)) {
      const catalog = parseCatalog(await readTextFile(`${dir}/${name}`).catch(() => null));
      if (catalog !== null && (last === null || catalog.at > last.at)) last = catalog;
    }
    this.catalog = last;
  }

  private claudeDir(): string {
    return expandHome(this.config.claude.configDir, paths().home);
  }

  /** Transcripts written to within a 5-hour window, plus any a fresh reading names. */
  private async discover(): Promise<void> {
    const minutes = String(Math.max(this.config.pace.windowMin, FIVE_HOURS / 60) + 5);
    const r = await exec(
      "find",
      // -H: the folder may be a link to where they really are.
      [
        "-H",
        `${this.claudeDir()}/projects`,
        "-type",
        "f",
        "-name",
        "*.jsonl",
        "-mmin",
        `-${minutes}`,
      ],
      { timeout: 20_000 },
    ).catch(() => null);
    const found = new Set((r?.stdout ?? "").split("\n").filter((l) => l.startsWith("/")));
    const nowSec = Date.now() / 1000;
    const dir = this.claudeDir();
    for (const reading of this.readings.values()) {
      const t = reading.transcriptPath;
      if (t && nowSec - reading.at < 3600 && isTranscriptPath(t, dir)) found.add(t);
    }
    if (found.size > 0) this.sawTranscripts = true;
    for (const file of found) if (!this.offsets.has(file)) this.offsets.set(file, -READ_CAP);
    for (const file of this.offsets.keys()) {
      if (!found.has(file)) this.forget(file);
    }
  }

  /** Transcripts to read on every pass: new ones, ones behind, and busy agents' (with their subagents'). */
  private hotTranscripts(): Set<string> {
    const hot = new Set<string>();
    for (const file of this.offsets.keys()) {
      if ((!this.reach.has(file) && !this.backfill.has(file)) || this.behind.has(file))
        hot.add(file);
    }
    const busy = new Set(
      agents()
        // One that waits for you was just about to: what it asks may not be read yet.
        .filter((a) => isClaude(a) && (a.status === "working" || a.status === "blocked"))
        .map((a) => a.address),
    );
    const sessions: string[] = [];
    for (const r of this.readings.values()) {
      if (r.transcriptPath && r.terminal !== null && busy.has(r.terminal)) {
        hot.add(r.transcriptPath);
        // Subagents write next to it: <session>/subagents/*.jsonl.
        if (r.transcriptPath.endsWith(".jsonl")) sessions.push(`${r.transcriptPath.slice(0, -6)}/`);
      }
    }
    if (sessions.length > 0) {
      for (const file of this.offsets.keys()) {
        if (sessions.some((dir) => file.startsWith(dir))) hot.add(file);
      }
    }
    return hot;
  }

  private forget(file: string): void {
    this.offsets.delete(file);
    this.reach.delete(file);
    this.backfill.delete(file);
    this.behind.delete(file);
  }

  /** From when every transcript in play is fully read (unix seconds), or null while one isn't. */
  private coveredFrom(): number | null {
    if (this.offsets.size === 0 || this.backfill.size > 0 || this.behind.size > 0) return null;
    let latest = Number.NEGATIVE_INFINITY;
    for (const file of this.offsets.keys()) {
      const r = this.reach.get(file);
      if (r === undefined) return null;
      latest = Math.max(latest, r);
    }
    return latest;
  }

  /** What was used here since `from` (unix seconds); null while the transcripts aren't read back to it. */
  private usedSince(from: number): Used | null {
    const covered = this.coveredFrom();
    if (covered === null || covered > from) return null;
    const [since, now] = [from * 1000, Date.now()];
    return { ...this.meter.counts(since, now), price: this.meter.price(since, now) };
  }

  /** Reads a transcript's slice; counts each new message once. Returns the earliest message's time. */
  private async readSlice(
    file: string,
    offset: number,
    end: number,
  ): Promise<{ chunk: TailChunk; earliest: number | null } | null> {
    const r = await exec(
      "sh",
      ["-c", TAIL_SCRIPT, "sh", file, String(offset), String(READ_CAP), String(end)],
      { timeout: 20_000 },
    ).catch(() => null);
    if (!r || r.code !== 0) return null;
    const chunk = parseTailOutput(r.stdout);
    if (!chunk) return null;
    let earliest: number | null = null;
    const sid = sessionOfTranscript(file);
    // The session's own transcript tells how its turns end; its subagents' don't.
    const own = sid !== null && !file.includes("/subagents/");
    const keepFrom = Date.now() - KEEP_SESSION_MS;
    for (const line of chunk.lines) {
      const done = doneCalls(line);
      if (done) {
        const calls = own ? this.lastCalls.get(sid) : undefined;
        if (own && calls) this.lastCalls.set(sid, withResults(calls, done));
        continue;
      }
      const parsed = parseAssistantLine(line);
      if (own && parsed?.turn) {
        const last = this.lastTurns.get(sid);
        if (!last || parsed.turn.t >= last.t) this.lastTurns.set(sid, parsed.turn);
      }
      if (own && parsed?.action) {
        const last = this.lastActions.get(sid);
        if (!last || parsed.action.t >= last.t) this.lastActions.set(sid, parsed.action);
      }
      if (own && parsed?.part)
        this.lastCalls.set(sid, withCall(this.lastCalls.get(sid), parsed.part));
      const e = parsed?.usage;
      if (!e) continue;
      earliest = Math.min(earliest ?? e.t / 1000, e.t / 1000);
      if (!this.seen.add(e.id)) continue;
      const event = {
        t: e.t,
        input: e.input,
        cacheCreate: e.cacheCreate,
        cacheRead: e.cacheRead,
        output: e.output,
        price: usePrice(e.model, e, e.cacheHour ?? 0),
      };
      this.meter.add(event);
      if (sid !== null && e.t > keepFrom) {
        let m = this.sessionMeters.get(sid);
        if (!m) {
          m = new SpeedMeter(KEEP_SESSION_MS);
          this.sessionMeters.set(sid, m);
        }
        m.add(event);
      }
      this.lastActivity = Math.max(this.lastActivity, e.t);
    }
    return { chunk, earliest };
  }

  /** New lines since the last read; the first read takes the newest bytes and queues the older ones. */
  private async readTranscript(file: string): Promise<void> {
    const first = !this.reach.has(file) && !this.backfill.has(file);
    const read = await this.readSlice(file, this.offsets.get(file) ?? -READ_CAP, 0);
    if (!read) {
      this.forget(file);
      return;
    }
    const { chunk, earliest } = read;
    this.offsets.set(file, nextOffset(chunk, READ_CAP));
    if (chunk.start + chunk.length < chunk.size) this.behind.add(file);
    else this.behind.delete(file);
    if (!first) return;
    if (chunk.start === 0) {
      this.reach.set(file, Number.NEGATIVE_INFINITY);
    } else {
      const from = Math.max(0, chunk.start - (LOOK_BACK - READ_CAP));
      this.backfill.set(file, { from, next: from, end: chunk.start + OVERLAP, earliest });
    }
  }

  /** One step of reading a transcript's older bytes, for the speed limit over the whole window. */
  private async backfillTranscript(file: string): Promise<void> {
    const b = this.backfill.get(file);
    if (!b) return;
    const read = await this.readSlice(file, b.next, b.end);
    if (!read) {
      this.forget(file);
      return;
    }
    const { chunk, earliest } = read;
    if (earliest !== null) b.earliest = Math.min(b.earliest ?? earliest, earliest);
    const next = nextOffset(chunk, READ_CAP);
    const done =
      chunk.length === 0 || next >= b.end || (next === chunk.start && chunk.length < READ_CAP);
    if (!done) {
      b.next = next;
      return;
    }
    this.backfill.delete(file);
    // Read from its start: everything is known. Otherwise from the first message read on.
    this.reach.set(
      file,
      b.from === 0 ? Number.NEGATIVE_INFINITY : (b.earliest ?? Date.now() / 1000),
    );
  }

  private updateSpeed(now: number): void {
    const cfg = this.config;
    const mode = cfg.speed.count;
    const windowMs = cfg.speed.windowSec * 1000;
    const nowSec = now / 1000;
    this.speedPerMin = this.sawTranscripts ? this.meter.perMinute(now, windowMs, mode) : null;

    // What a point of the 5-hour limit takes, in tokens and in money: from the
    // last hour while Cockpit watched, from the whole window once the transcripts
    // reach back to its start (which is right after Herdr starts), and from the
    // windows before.
    const from = this.coverageFrom ?? nowSec;
    const samples = this.history.recent(nowSec, cfg.pace.windowMin * 60).filter((s) => s.t >= from);
    const limits = limitsAt(this.known, nowSec);
    const fiveNow = limits.fiveHour?.window;
    const learn = (between: (a: number, b: number) => number, of: (used: Used) => number) =>
      pointCost(
        movedLately(samples, between, cfg.pace.minDeltaPct),
        fiveNow
          ? movedInWindow(
              fiveNow.usedPct,
              fiveNow.resetsAt,
              FIVE_HOURS,
              this.coveredFrom(),
              between,
              nowSec,
            )
          : null,
        usualCost(this.fives.windows, nowSec, of),
      );
    this.pricePerPct =
      learn((a, b) => this.meter.price(a * 1000, b * 1000), priceOfUsed) ?? this.pricePerPct;
    const learned = learn(
      (a, b) => this.meter.sum(a * 1000, b * 1000, mode),
      (used) => countTokens(used, mode),
    );
    if (learned !== null) {
      this.tokensPerPct = learned;
      this.calibration = { at: now, mode };
    } else if (
      this.calibration &&
      (this.calibration.mode !== mode || now - this.calibration.at > CALIBRATION_TTL_MS)
    ) {
      this.tokensPerPct = null;
      this.calibration = null;
    }

    const limit =
      cfg.speed.limitLine && fiveNow
        ? speedLimit(this.tokensPerPct, fiveNow.usedPct, fiveNow.resetsAt, nowSec)
        : null;
    const scale = scaleSetting(cfg.speed.scale);
    if ("fixed" in scale) {
      this.scaleMax = scale.fixed;
    } else {
      const peak = this.meter.peak(now, windowMs, scale.spanMs, mode);
      this.scaleMax = tapeScale(Math.max(peak, this.speedPerMin ?? 0), limit, null);
    }
    this.recentPerMin = this.sawTranscripts ? this.meter.perMinute(now, 30 * 60_000, mode) : null;

    // The glide chart's curve: tokens added up from the window's opening (or
    // from as far back as the transcripts are read, if later) until now.
    const covered = this.coveredFrom();
    if (fiveNow?.resetsAt != null && covered !== null) {
      const opened = fiveNow.resetsAt - FIVE_HOURS;
      const start = Math.max(opened, covered);
      this.curve =
        start < nowSec
          ? {
              points: this.meter.cumulative(start * 1000, now, CURVE_STEPS, mode),
              fromStart: covered <= opened,
            }
          : null;
    } else {
      this.curve = null;
    }
  }

  // ---- the status page (only when its warning is on) -------------------------

  /** Reads status.claude.com every few minutes while the warning about it is on. */
  private async checkStatus(cx: AsyncContext): Promise<void> {
    if (!this.config.lights.status) {
      this.serviceRaw = null;
      this.serviceError = false;
      this.lastStatusCheck = 0;
      return;
    }
    const now = Date.now();
    if (this.statusChecking || now - this.lastStatusCheck < STATUS_EVERY_MS) return;
    this.statusChecking = true;
    this.lastStatusCheck = now;
    try {
      const answer: unknown = await Promise.race([
        fetch(STATUS_SUMMARY).then((r) => (r.ok ? r.json() : null)),
        cx.sleep(STATUS_TIMEOUT_MS).then(() => null),
      ]);
      const readable = answer !== null && parseStatusSummary(answer, "all") !== null;
      if (readable) this.serviceRaw = answer;
      this.serviceError = !readable;
    } catch {
      this.serviceError = true;
    } finally {
      this.statusChecking = false;
    }
  }

  // ---- acting on agents ----------------------------------------------------

  /**
   * Types a command into an agent's prompt and presses Enter, through Herdr's
   * own `hc send`, which holds it while you're typing there yourself.
   */
  async typeInto(terminal: string, text: string, who: string): Promise<void> {
    // Checked again now, not when the menu opened: Enter on a question answers it.
    const agent = agents().find((a) => isClaude(a) && a.address === terminal);
    const refused = !/^\/(model|effort) [a-z0-9][a-z0-9.-]*$/.test(text)
      ? `${text} isn't a model or effort command.`
      : !agent
        ? `${who} isn't running any more.`
        : agent.status === "blocked"
          ? `${who} is waiting for you. Answer it first: Enter there would answer its question.`
          : null;
    if (refused !== null) {
      this.say(`Didn't type into ${who}: ${refused}`, true);
      return;
    }
    // hc waits some seconds for a turn to begin, and these commands begin none.
    this.say(`Typing ${text} into ${who}…`);
    const failed = await this.send(terminal, text);
    // Claude Code asks first while the conversation is still in the old model's prompt cache.
    const then = text.startsWith("/model ") ? " If it asks to confirm, answer there." : "";
    if (failed === null) this.say(`Typed ${text} into ${who}.${then}`);
    else this.say(`Couldn't type into ${who}: ${failed.why}`, true);
  }

  /** Types into a terminal with `hc send`; null when that worked, or why it didn't. */
  private async send(terminal: string, text: string, onlyIf?: "working"): Promise<Refusal | null> {
    const args = ["send", ...(onlyIf ? ["--if", onlyIf] : []), terminal, text];
    const ran = await exec("hc", args, { timeout: 20_000 }).catch((e: unknown) => ({
      code: -1,
      stdout: "",
      stderr: errorText(e),
    }));
    return refusalOf(ran);
  }

  /** An agent's name as its row shows it. */
  private nameOf(address: string): string {
    return this.model().agents.find((r) => r.address === address)?.name ?? "an agent";
  }

  /** The latest reading of each terminal's session. */
  private latestByTerminal(): Map<string, TapReading> {
    const latest = new Map<string, TapReading>();
    for (const r of this.readings.values()) {
      if (r.terminal === null) continue;
      const known = latest.get(r.terminal);
      if (!known || r.at > known.at) latest.set(r.terminal, r);
    }
    return latest;
  }

  /** The usage limit that stopped the agent in a terminal, while it waits for the reset. */
  private holdOf(
    address: string,
    status: AgentStatus,
    latest: ReadonlyMap<string, TapReading>,
    now: number,
  ): LimitHit | null {
    const session = latest.get(address)?.sessionId;
    return session ? heldAt(this.lastTurns.get(session), status === "working", now) : null;
  }

  /**
   * What the agent in a terminal last started doing, from its session's
   * transcript; nothing yet while it works on a new turn whose first step
   * isn't written.
   */
  private actionOf(
    address: string,
    status: AgentStatus,
    latest: ReadonlyMap<string, TapReading>,
  ): Action | null {
    const session = latest.get(address)?.sessionId;
    const action = session ? (this.lastActions.get(session) ?? null) : null;
    return turnAction(action, status, this.turns.get(address));
  }

  /** The landing the agent in a terminal was asked for, until its limit resets (or it's told to go on). */
  private landingAt(
    address: string,
    latest: ReadonlyMap<string, TapReading>,
    now: number,
  ): AgentLite["landing"] {
    const session = latest.get(address)?.sessionId;
    const asked = session ? landingOf(this.landings.list, session) : null;
    if (!asked || (now > asked.resetsAt && !this.config.resume.auto)) return null;
    return { kind: asked.kind, resetsAt: asked.resetsAt, landed: asked.landed !== null };
  }

  /** Whether an agent waits at a limit, or one is nearly used up: one may stop at it, or be asked to land. */
  private mayHold(now: number): boolean {
    const { resume, landing } = this.config;
    if (!resume.auto && !landing.auto) return false;
    const from = landing.auto ? Math.min(NEAR_LIMIT_PCT, 100 - landing.left) : NEAR_LIMIT_PCT;
    const limits = limitsAt(this.known, now);
    const near = [limits.fiveHour, limits.sevenDay].some(
      (l) => l !== null && l.window.usedPct >= from,
    );
    return near || [...this.lastTurns.values()].some((t) => heldAt(t, false, now) !== null);
  }

  /** Forgets old turns: a limit's once its reset is long past, others after a few hours. */
  private pruneTurns(now: number): void {
    for (const [sid, turn] of this.lastTurns) {
      const gone = turn.limit
        ? now > turn.limit.resetsAt + RESUME_WITHIN_SEC
        : now * 1000 - turn.t * 1000 > KEEP_TURN_MS;
      if (gone) this.lastTurns.delete(sid);
    }
    for (const [sid, action] of this.lastActions) {
      if (now * 1000 - action.t * 1000 > KEEP_TURN_MS) this.lastActions.delete(sid);
    }
    for (const [sid, calls] of this.lastCalls) {
      if (now * 1000 - calls.t * 1000 > KEEP_CALLS_MS) this.lastCalls.delete(sid);
    }
    for (const [key, tries] of this.resumeTries) {
      if (now - tries.at > 2 * RESUME_WITHIN_SEC) this.resumeTries.delete(key);
    }
  }

  /**
   * Resume at reset: a few minutes after a usage limit resets, types
   * "continue" into each agent it stopped that hasn't carried on by itself
   * (one per tick), unless the agent asks you something or works already.
   */
  private resumeHeld(view: HubView, cx: AsyncContext): void {
    if (!this.config.resume.auto || this.resuming || this.demo) return;
    const now = Date.now() / 1000;
    const latest = this.latestByTerminal();
    for (const a of agents()) {
      if (!isClaude(a) || a.status === "blocked") continue;
      const hit = this.holdOf(a.address, a.status, latest, now);
      const session = latest.get(a.address)?.sessionId;
      if (!hit || !session) continue;
      const key = `${session}:${hit.resetsAt}`;
      const tries = this.resumeTries.get(key);
      if (!resumeDue(hit, now, tries)) continue;
      this.resumeTries.set(key, { count: (tries?.count ?? 0) + 1, at: now });
      this.resuming = true;
      const who = this.nameOf(a.address);
      this.job(
        view,
        cx,
        async () => {
          // One the limit stopped while it was landing still has that message to go by.
          const asked = landingOf(this.landings.list, session) !== null;
          const text = asked ? goOnText(hit.kind) : RESUME_TEXT;
          if ((await this.resume(a.address, who, hit.kind, text)) && asked)
            await this.landings.change((l) => endLanding(l, session));
        },
        () => {
          this.resuming = false;
        },
      );
      return;
    }
  }

  /**
   * Types "continue" (or `text`) into an agent whose limit has reset, checking
   * first that it still waits at its prompt: not working, not asking you
   * something, and no menu on its screen, where Enter would pick an option.
   * Whether it did.
   */
  private async resume(
    terminal: string,
    who: string,
    kind: string | null,
    text: string,
  ): Promise<boolean> {
    const waits = () => {
      const agent = agents().find((a) => isClaude(a) && a.address === terminal);
      return agent !== undefined && agent.status !== "working" && agent.status !== "blocked";
    };
    if (!waits()) return false;
    const screen = await exec("hc", ["read", terminal], { timeout: 10_000 }).catch(() => null);
    if (!screen || screen.code !== 0 || menuShowing(screen.stdout)) {
      const why =
        screen?.code === 0
          ? "it shows a menu. Pick an option there yourself."
          : "couldn't read its screen.";
      this.say(`Didn't resume ${who}: ${why}`, true);
      return false;
    }
    // It may have carried on while the screen was read.
    if (!waits()) return false;
    const refused = await this.send(terminal, text);
    const did = text === RESUME_TEXT ? `Typed ${RESUME_TEXT} into ${who}` : `Told ${who} to go on`;
    if (refused === null) this.say(`${did}: its ${limitName(kind)} limit reset.`);
    else this.say(`Couldn't resume ${who}: ${refused.why}`, true);
    return refused === null;
  }

  /** What the forecast of both limits goes by. */
  private forecastInput(now: number): ForecastInput {
    return {
      now,
      limits: limitsAt(this.known, now),
      speed: { tokensPerPct: this.tokensPerPct, recentPerMin: this.recentPerMin },
      weeks: this.weeks.windows,
      shown: this.shownOut,
    };
  }

  /** For how many seconds Cockpit has seen an agent at work, or else done or idle. */
  private seenFor(a: AgentInfo, nowMs: number): number {
    const from =
      a.status === "working"
        ? this.working.get(a.address)?.since
        : this.turns.get(a.address)?.quietFrom;
    return (nowMs - (from ?? nowMs)) / 1000;
  }

  /**
   * Soft landing (see core/landing.ts), one step per tick: follows the agents
   * it asked, tells them to go on after the reset, and asks the next one at
   * work to land while a limit is about to run out.
   */
  private land(view: HubView, cx: AsyncContext): void {
    if (this.landing || this.demo) return;
    if (!this.config.landing.auto && this.landings.list.length === 0) return;
    const nowMs = Date.now();
    const now = nowMs / 1000;
    const latest = this.latestByTerminal();
    const seats = agents()
      .filter(isClaude)
      .map((agent) => ({ agent, reading: latest.get(agent.address) }));
    const look = (session: string): Look | null => {
      const agent = seats.find((s) => s.reading?.sessionId === session)?.agent;
      if (!agent) return null;
      return {
        quiet: agent.status === "done" || agent.status === "idle",
        sec: this.seenFor(agent, nowMs),
        held: this.holdOf(agent.address, agent.status, latest, now) !== null,
      };
    };
    const step = (body: () => Promise<void>) => {
      this.landing = true;
      this.job(view, cx, body, () => {
        this.landing = false;
        this.publish();
      });
    };
    if (followLandings(this.landings.list, look, now) !== null) {
      step(async () => {
        await this.landings.change((l) => followLandings(l, look, now));
      });
      return;
    }
    const low = this.config.landing.auto
      ? landBefore(this.forecastInput(now), this.config.landing.left)
      : null;
    for (const { agent, reading } of seats) {
      if (!reading || agent.status === "blocked") continue;
      const { address, status } = agent;
      const session = reading.sessionId;
      const asked = landingOf(this.landings.list, session);
      if (this.config.resume.auto && goOnDue(asked, now)) {
        // One the limit stopped is left to Resume at reset, which gives Claude Code time to carry on.
        if (this.holdOf(address, status, latest, now) !== null) continue;
        step(() => this.tellToGoOn(address, session, asked?.kind ?? null, status === "working"));
        return;
      }
      if (low === null || status !== "working" || !sharesLimit(reading, low)) continue;
      if (!askDue(this.landings.list, session, low, this.seenFor(agent, nowMs), now)) continue;
      step(() => this.askToLand(address, session, low));
      return;
    }
  }

  /** Asks an agent at work to finish its step and stop. */
  private async askToLand(terminal: string, session: string, low: LowLimit): Promise<void> {
    const now = Date.now() / 1000;
    if (!(await this.landings.change((l) => claimAsk(l, session, low, now)))) return;
    const who = this.nameOf(terminal);
    const text = landText(low, now, this.config.display.clock);
    // Only while it works: at its prompt the message would start a turn of its own.
    const refused = await this.send(terminal, text, "working");
    if (refused !== null) {
      // One that ended its turn at that moment has nothing to land.
      if (!justStopped(refused)) this.say(`Couldn't ask ${who} to land: ${refused.why}`, true);
      return;
    }
    await this.landings.change((l) => noteAsked(l, session, low, Date.now() / 1000));
    this.say(
      `Asked ${who} to finish its step: the ${limitName(low.kind)} limit is nearly used up.`,
    );
  }

  /** Tells an agent that landed, or still works by that message, that its limit has reset. */
  private async tellToGoOn(
    terminal: string,
    session: string,
    kind: string | null,
    working: boolean,
  ): Promise<void> {
    if (!(await this.landings.change((l) => claimGoOn(l, session, Date.now() / 1000)))) return;
    const who = this.nameOf(terminal);
    const text = goOnText(kind);
    const told = working
      ? (await this.send(terminal, text, "working")) === null
      : await this.resume(terminal, who, kind, text);
    if (told) await this.landings.change((l) => endLanding(l, session));
  }

  /** Opens a web page in the default browser, without waiting for it. */
  async openUrl(url: string): Promise<void> {
    if (!/^https:\/\/[^\s"'`]+$/.test(url)) return;
    const script =
      '(if command -v xdg-open >/dev/null 2>&1; then xdg-open "$1"; else open "$1"; fi) >/dev/null 2>&1 &';
    await exec("sh", ["-c", script, "sh", url], { timeout: 10_000 }).catch(() => null);
  }

  // ---- settings ------------------------------------------------------------

  setConfig(path: string, value: unknown): Promise<void> {
    return this.setConfigs({ [path]: value });
  }

  /** Changes several settings in one go, by their paths. */
  async setConfigs(values: Readonly<Record<string, unknown>>): Promise<void> {
    try {
      let next = this.config;
      for (const [path, value] of Object.entries(values)) next = withValue(next, path, value);
      this.useConfig(next);
      if ("lights.status" in values) this.lastStatusCheck = 0;
    } catch (e) {
      this.warnings = [errorText(e)];
      this.publish();
      return;
    }
    this.updateSpeed(Date.now());
    this.publish();
    await this.saveConfig();
  }

  async resetConfig(): Promise<void> {
    // A second click must not put the defaults over what the first one kept.
    if (serializeConfig(this.config) !== serializeConfig(DEFAULT_CONFIG)) await this.keepConfig();
    this.useConfig(cloneConfig(DEFAULT_CONFIG));
    this.updateSpeed(Date.now());
    this.publish();
    await this.saveConfig();
  }

  /** Copies config.json, as last read, to config.old.json; false when it couldn't. */
  private async keepConfig(): Promise<boolean> {
    const file = `${paths().configDir}/${OLD_CONFIG}`;
    const text = this.configText;
    if (text === null) return false;
    try {
      const old = await readTextFile(file).catch(() => null);
      if (old !== text) await writeTextFile(file, text, old);
      return true;
    } catch {
      return false;
    }
  }

  private async saveConfig(): Promise<void> {
    const p = paths();
    const flawed = this.configFlawed;
    this.configFlawed = false;
    this.warnings = [];
    if (flawed && (await this.keepConfig()))
      this.warnings = [
        `Written anew with your change. The file with the mistakes is ${OLD_CONFIG}.`,
      ];
    try {
      await fs.mkdir(p.configDir, { recursive: true });
      await this.writeConfig(this.configText);
    } catch {
      // The file changed underneath (edited by hand, another window): the
      // click is the newer intent, so write it over what's there now.
      try {
        await this.writeConfig(await readTextFile(p.configFile));
      } catch (e) {
        this.warnings = [`Couldn't save ${p.configFile}: ${errorText(e)}`];
      }
    }
    this.publish();
  }

  /** Writes the settings as they are now, clicks since the save began too; rejects when the file isn't `expected`. */
  private async writeConfig(expected: string | null): Promise<void> {
    const text = serializeConfig(this.config);
    await writeTextFile(paths().configFile, text, expected);
    this.configText = text;
  }

  // ---- connecting Claude Code ----------------------------------------------

  settingsFile(): string {
    return `${this.claudeDir()}/settings.json`;
  }

  /** settings.json, or the file it links to: a dotfiles symlink must stay a symlink. */
  private async realSettingsFile(): Promise<string> {
    const file = this.settingsFile();
    const script =
      'if [ -L "$1" ]; then t=$(readlink "$1"); case $t in /*) ;; *) t=$(dirname "$1")/$t ;; esac; printf %s "$t"; else printf %s "$1"; fi';
    const r = await exec("sh", ["-c", script, "sh", file]).catch(() => null);
    return r && r.code === 0 && r.stdout.startsWith("/") ? r.stdout : file;
  }

  private async checkConnected(cx: AsyncContext): Promise<void> {
    this.lastConnectCheck = Date.now();
    const text = await readSure(this.settingsFile(), cx);
    const { connected, own } = statusLineOf(text);
    if (connected === this.connected && own === this.ownLine) return;
    this.ownLine = own;
    this.noteConnected(connected);
    this.publish();
  }
  private noteConnected(now: boolean): void {
    if (now && !this.connected) this.connectedAt = Date.now() / 1000;
    this.connected = now;
  }

  private tapExpr(): string {
    const p = paths();
    return tapPathExpr(p.home, p.tapScript);
  }

  /** Works out the change, and shows it unless it's about to be made. */
  async prepare(action: "connect" | "disconnect", shown = true): Promise<void> {
    this.connect = { ...QUIET, busy: true };
    this.publish();
    const path = await this.realSettingsFile();
    const text = await readTextFile(path).catch(() => null);
    const plan = action === "connect" ? planConnect(text, this.tapExpr()) : planDisconnect(text);
    if (!plan.ok) {
      if (plan.reason === "already") this.noteConnected(true);
      if (plan.reason === "not-connected") this.noteConnected(false);
      const quiet = plan.reason === "already" || plan.reason === "not-connected";
      this.connect = { ...QUIET, message: plan.message, error: !quiet };
    } else {
      const { before, after } = plan;
      this.connect = { ...QUIET, pending: { action, path, before, after }, shown };
    }
    this.publish();
  }

  /** After a Connect or Disconnect job, even one cut short: not busy any more, and look again. */
  connectEnded(): void {
    if (!this.connect.busy) return;
    this.connect = { ...this.connect, busy: false };
    this.lastConnectCheck = 0;
    this.publish();
  }

  /** Forgets the last Connect/Disconnect message, e.g. when Settings closes. */
  clearMessage(): void {
    if (this.connect.message === null || this.connect.busy) return;
    this.connect = { ...this.connect, message: null, error: false };
  }

  cancel(): void {
    this.connect = QUIET;
    this.publish();
  }

  /** Applies the confirmed change: a backup first, then settings.json, only if it hasn't changed since. */
  async apply(): Promise<void> {
    const pending = this.connect.pending;
    if (!pending) return;
    this.connect = { ...this.connect, busy: true };
    this.publish();
    try {
      // No settings.json yet is fine: Connect then creates it (and only if it's still missing).
      const text = await readTextFile(pending.path).catch(() => null);
      const plan =
        pending.action === "connect" ? planConnect(text, this.tapExpr()) : planDisconnect(text);
      if (!plan.ok) throw new Error(plan.message);
      if (text !== null) await this.backUp(pending.path, text);
      await writeTextFile(pending.path, plan.text, text);
      this.noteConnected(pending.action === "connect");
      const message = this.connected
        ? "Connected. Each Claude Code session reports at its next reply."
        : "Disconnected. Your status line is back as it was.";
      this.connect = { ...QUIET, message };
    } catch (e) {
      this.connect = { ...QUIET, message: `Nothing changed: ${errorText(e)}`, error: true };
    }
    this.publish();
  }

  /**
   * Keeps a copy of settings.json next to it before changing it. The copy is
   * private from the start (600), since settings.json can hold API keys: it's
   * created empty with a strict umask, then filled, which keeps its mode.
   */
  private async backUp(path: string, text: string): Promise<void> {
    const file = `${path}.cockpit-backup-${stamp()}`;
    const made = await exec("sh", ["-c", 'umask 077 && : > "$1"', "sh", file]).catch(() => null);
    await writeTextFile(file, text, made?.code === 0 ? "" : null);
  }

  /** Connect or disconnect without asking: for `herdr-app do cockpit.connect`, run on the person's behalf. */
  async now(action: "connect" | "disconnect"): Promise<void> {
    if (this.connect.pending?.action !== action) await this.prepare(action, false);
    if (this.connect.pending) await this.apply();
  }

  // ---- diagnostics -------------------------------------------------------

  /** What the engine knows, for `herdr-app do cockpit.debug`: numbers only, no transcript text. */
  diagnostics(): Record<string, unknown> {
    const nowSec = Date.now() / 1000;
    const cfg = this.config;
    return {
      at: new Date().toISOString(),
      paths: paths(),
      connected: this.connected,
      readings: [...this.readings.values()].map((r) => ({
        session: r.sessionId.slice(0, 8),
        terminal: r.terminal,
        ageSec: Math.round(nowSec - r.at),
        fiveHour: r.fiveHour,
        sevenDay: r.sevenDay,
        context: r.context.usedPct,
      })),
      limits: limitsAt(this.known, nowSec),
      known: this.known,
      history: this.history.recent(nowSec, cfg.pace.windowMin * 60),
      coverageFrom: this.coverageFrom,
      transcriptsReadFrom: this.coveredFrom(),
      backfilling: this.backfill.size,
      behind: this.behind.size,
      transcripts: this.offsets.size,
      events: this.meter.size,
      speedPerMin: this.speedPerMin,
      recentPerMin: this.recentPerMin,
      tokensPerPct: this.tokensPerPct,
      usualTokensPerPct: usualCost(this.fives.windows, nowSec, (used) =>
        countTokens(used, cfg.speed.count),
      ),
      pricePerPct: this.pricePerPct,
      scaleMax: this.scaleMax,
      sessions: this.sessionMeters.size,
      curvePoints: this.curve?.points.length ?? 0,
      curveFromStart: this.curve?.fromStart ?? null,
      working: Object.fromEntries(
        [...this.working].map(([k, w]) => [k, Math.round((Date.now() - w.since) / 1000)]),
      ),
      waiting: Object.fromEntries(
        [...this.waiting].map(([k, at]) => [k, Math.round((Date.now() - at) / 1000)]),
      ),
      held: [...this.lastTurns]
        .filter(([, t]) => t.limit !== null)
        .map(([sid, t]) => ({
          session: sid.slice(0, 8),
          resetsAt: t.limit?.resetsAt,
          kind: t.limit?.kind,
        })),
      resumeTries: this.resumeTries.size,
      landings: this.landings.list.map((l) =>
        Object.assign({}, l, { session: l.session.slice(0, 8) }),
      ),
      lastPollAgoSec: Math.round((Date.now() - this.lastPoll) / 1000),
      busy: {
        polling: this.polling,
        resuming: this.resuming,
        landing: this.landing,
        statusChecking: this.statusChecking,
        connect: this.connect.busy,
      },
      status: this.config.lights.status
        ? { error: this.serviceError, level: this.service()?.status?.level ?? null }
        : "off",
      owner: this.owner ? `${this.owner.role} #${this.owner.serial}` : null,
      jobs: this.jobs.size,
      warnings: this.warnings,
    };
  }

  async writeDiagnostics(): Promise<string> {
    const file = `${paths().configDir}/debug.json`;
    const current = await readTextFile(file).catch(() => null);
    await fs.mkdir(paths().configDir, { recursive: true });
    await writeTextFile(file, `${JSON.stringify(this.diagnostics(), null, 2)}\n`, current);
    return file;
  }

  // ---- what the views draw -------------------------------------------------

  private service(): { status: ReturnType<typeof parseStatusSummary>; error: boolean } | null {
    if (!this.config.lights.status) return null;
    return {
      status:
        this.serviceRaw === null
          ? null
          : parseStatusSummary(this.serviceRaw, this.config.status.watch),
      error: this.serviceError,
    };
  }

  /** Marks a change of the layout as running; false when one runs already. */
  beginSetup(): boolean {
    if (Date.now() - this.setupAt < 15_000) return false;
    this.setupAt = Date.now();
    this.setupNote = null;
    this.publish();
    return true;
  }

  /** It's done, with this outcome; null when the change closed the copy that made it. */
  endSetup(result: { ok: boolean; text: string } | null): void {
    this.setupAt = 0;
    if (result !== null) this.setupNote = { ...result, at: Date.now() };
    this.publish();
  }

  get setupBusy(): boolean {
    return Date.now() - this.setupAt < 15_000;
  }

  /** Shows made-up agents and usage, or the real ones again. */
  toggleDemo(): void {
    this.demo = !this.demo;
    this.publish();
  }

  /** The settings the views follow: the sample's while it shows, but it looks and moves as you like it. */
  shownConfig(): CockpitConfig {
    if (!this.demo) return this.config;
    const c = demoConfig();
    c.speed.style = this.config.speed.style;
    c.animation = this.config.animation;
    c.display.colorBlind = this.config.display.colorBlind;
    return c;
  }

  /** The requests of the last minute, for the speed bar's moving looks. */
  requests(): FinishedRequest[] {
    const now = Date.now();
    return this.demo
      ? demoRequests(now)
      : this.meter.recent(now, RECENT_MS, this.config.speed.count);
  }

  /**
   * What the views show. Working it out takes a while, and a drawing has little
   * time: so this is as it was when `freshen` last did that.
   */
  model(): Model {
    this.made ??= this.make(this.live());
    return this.made.model;
  }

  /** Works out what to show now, unless that was just done: for any copy that's about to be drawn. */
  freshen(): void {
    const live = this.live();
    const { made } = this;
    if (made !== null && !this.stale && made.live.key === live.key && Date.now() - made.at < 1000)
      return;
    // Should that fail, the drawing does it again, and there Herdr shows the error.
    this.made = null;
    this.made = this.make(live);
  }

  /** Has Herdr told something else since then: has an agent come, gone, or begun to work? */
  get outdated(): boolean {
    return this.made !== null && this.made.live.key !== this.live().key;
  }

  private make(live: Live): { model: Model; live: Live; at: number } {
    this.stale = false;
    const now = Date.now() / 1000;
    const model = this.demo ? buildModel(demoInput(now)) : this.modelAt(now, live);
    return { model, live, at: Date.now() };
  }

  /** What Herdr tells about Claude Code's agents, as far as the views show it. */
  private live(): Live {
    const list = this.demo
      ? []
      : agents()
          .filter(isClaude)
          .map((a) => ({
            address: a.address,
            pane: a.pane,
            status: a.status,
            // Its title alone changes all the time: a sign in front of it turns while it works.
            name: agentName({
              address: a.address,
              paneName: a.pane_name,
              tabName: a.tab_name,
              tabIndex: a.tab_index,
              title: a.title,
              programName: a.program.name,
              programKey: a.program.key,
            }),
            space: a.space_name,
            focused: a.focused,
          }));
    const terminal = focused()?.terminal ?? null;
    return { agents: list, terminal, key: JSON.stringify([this.demo, list, terminal]) };
  }

  private modelAt(now: number, live: Live): Model {
    const nowMs = Date.now();
    const latest = this.latestByTerminal();
    const share = this.windowShare(now, nowMs);
    const list: AgentLite[] = live.agents.map((a) => ({
      ...a,
      activity: {
        ...this.activityFor(a.address, a.status, latest.get(a.address) ?? null, nowMs),
        windowTokens: share?.of(a.address) ?? null,
      },
      hold: this.holdOf(a.address, a.status, latest, now),
      landing: this.landingAt(a.address, latest, now),
      action: this.actionOf(a.address, a.status, latest),
      ask: askedFor(this.lastCalls.get(latest.get(a.address)?.sessionId ?? "")),
    }));
    const known = this.forecastInput(now);
    const model = buildModel({
      ...known,
      config: this.config,
      readings: [...this.readings.values()],
      speed: {
        ...known.speed,
        pricePerPct: this.pricePerPct,
        perMin: this.speedPerMin,
        scaleMax: this.scaleMax,
        moves: nowMs - this.lastStir < STILL_AFTER_MS,
      },
      curve: this.curve,
      windowTokens: share?.total ?? null,
      service: this.service(),
      usual: this.usual,
      daily: this.daily.history ?? emptyHistory(now),
      agents: list,
      focusedTerminal: live.terminal,
      connected: this.connected,
      connectedAt: this.connectedAt,
      catalog: this.catalog,
    });
    for (const f of [model.fiveHour, model.sevenDay])
      if (f) this.shownOut[f.id] = f.forecast?.dryAt ?? null;
    return model;
  }
}

export const hub = new Hub();
