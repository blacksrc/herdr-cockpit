// Cockpit's settings: every item a person can turn on or off, and the other
// options, with their defaults and checks. One list (FIELDS) drives the
// defaults, the validation of config.json and the settings screen, where each
// row explains itself on hover (`help`).

import { CALENDARS } from "./calendars/index.ts";
import { GRIDS } from "./co2.ts";
import { DATE_KINDS, type DateKind } from "./dates.ts";
import { SPEED_STYLES, SURPRISE, type SpeedChoice } from "./scenes.ts";
import { WARNING_NAMES } from "./warnings.ts";

export type CountMode = "new" | "all" | "output";
export type SpeedUnit = "tokens" | "pctPerHour";
export type ScaleMode = "15m" | "1h" | "25k" | "50k" | "100k";
export type FuelShow = "left" | "used";
export type ContextSource = "focused" | "highest";
export type AgentSort = "focus" | "speed" | "share" | "context" | "name";
export type RunawayOver = "limit" | "10k" | "20k" | "50k";
export type StatusWatch = "claude" | "all";
export type ClockStyle = "24h" | "12h";
export type ResetStyle = "relative" | "clock";
export type Animation = "off" | "quick" | "smooth";
/** Where the panel opens: in a column of the layout, or in a window over it. */
export type Place = "side" | "window";

export interface CockpitConfig {
  strip: {
    speed: boolean;
    range: boolean;
    fiveHour: boolean;
    glide: boolean;
    sevenDay: boolean;
    context: boolean;
    lights: boolean;
    resetTimes: boolean;
    smart: boolean;
    quiet: boolean;
  };
  panel: {
    place: Place;
    setup: boolean;
    speed: boolean;
    range: boolean;
    fuel: boolean;
    saver: boolean;
    glide: boolean;
    ghost: boolean;
    days: boolean;
    agents: boolean;
    lights: boolean;
  };
  agents: {
    context: boolean;
    cache: boolean;
    speed: boolean;
    share: boolean;
    cost: boolean;
    lines: boolean;
    time: boolean;
    doing: boolean;
    pr: boolean;
    sort: AgentSort;
  };
  lights: {
    pace: boolean;
    context: boolean;
    cache: boolean;
    fast: boolean;
    stale: boolean;
    runaway: boolean;
    wait: boolean;
    hold: boolean;
    status: boolean;
  };
  runaway: { over: RunawayOver; minutes: number };
  wait: { minutes: number };
  resume: { auto: boolean };
  landing: { auto: boolean; left: number };
  status: { watch: StatusWatch };
  speed: {
    style: SpeedChoice;
    unit: SpeedUnit;
    count: CountMode;
    windowSec: number;
    scale: ScaleMode;
    limitLine: boolean;
  };
  fuel: {
    show: FuelShow;
    warnBelow: number;
    critBelow: number;
    spare: boolean;
    spareLeft: number;
    spareWithin: number;
  };
  context: { source: ContextSource; warnAt: number; critAt: number };
  display: { clock: ClockStyle; resets: ResetStyle; colorBlind: boolean; privacy: boolean };
  pace: { windowMin: number; minDeltaPct: number; glideBand: number };
  claude: { configDir: string };
  pollSec: number;
  animation: Animation;
  net: { ping: boolean; light: boolean; hideIp: boolean };
  /** The kinds of date the Dates page shows, its dot in the status bar, and the one to read while you wait. */
  dates: Record<DateKind, boolean> & { dot: boolean; wait: boolean };
  /** The calendars it shows, by id (see calendars/index.ts). */
  calendars: Record<string, boolean>;
  /** Today's CO₂ in the strip, and the power grid it's counted with, in grams of CO₂ per kWh. */
  co2: { strip: boolean; grid: number };
  updates: { check: boolean; auto: boolean };
}

export interface Choice {
  value: string | number | null;
  label: string;
}

export type Control =
  | { kind: "switch" }
  | { kind: "choice"; choices: readonly Choice[] }
  /** The speed bar's looks, a small picture each, and another one every day. */
  | { kind: "styles"; choices: readonly Choice[] }
  | { kind: "file" };

interface FieldBase {
  path: string;
  label: string;
  /** A few words under the label, for the settings that need them on sight. */
  hint?: string;
  /** What the setting does, shown when the pointer rests on its row. */
  help: string;
  control: Control;
}

export type Field =
  | (FieldBase & { type: "bool"; def: boolean })
  | (FieldBase & { type: "enum"; def: string; values: readonly string[] })
  | (FieldBase & { type: "int"; def: number; min: number; max: number })
  | (FieldBase & { type: "path"; def: string });

const SWITCH: Control = { kind: "switch" };
const FILE: Control = { kind: "file" };

function bool(path: string, def: boolean, label: string, help: string, hint?: string): Field {
  return {
    path,
    type: "bool",
    def,
    label,
    help,
    control: SWITCH,
    ...(hint === undefined ? {} : { hint }),
  };
}

function choice<T extends string>(
  path: string,
  def: T,
  label: string,
  help: string,
  choices: ReadonlyArray<readonly [T, string]>,
  hint?: string,
): Field {
  return {
    path,
    type: "enum",
    def,
    values: choices.map(([v]) => v),
    label,
    help,
    control: { kind: "choice", choices: choices.map(([value, l]) => ({ value, label: l })) },
    ...(hint === undefined ? {} : { hint }),
  };
}

function numbers(
  path: string,
  def: number,
  range: readonly [number, number],
  label: string,
  help: string,
  choices: ReadonlyArray<readonly [number, string]>,
  hint?: string,
): Field {
  return {
    path,
    type: "int",
    def,
    min: range[0],
    max: range[1],
    label,
    help,
    control: { kind: "choice", choices: choices.map(([value, l]) => ({ value, label: l })) },
    ...(hint === undefined ? {} : { hint }),
  };
}

/** Every setting, in the order config.json lists them. */
export const FIELDS: readonly Field[] = [
  bool(
    "strip.speed",
    true,
    "Speed",
    "Your token speed, all agents together: a small bar with a red arrow under it at the speed limit, and the number beside it.",
    "15.1k/min and the small bar",
  ),
  bool(
    "strip.range",
    true,
    "When it runs out",
    'After a limit\'s percentage: "out 15:50" if you go on like this, red in the last 30 minutes, and nothing when it lasts until the reset. Once the limit is used up, when you can go on: "back 16:40".',
    "Only when that's before the reset",
  ),
  bool(
    "strip.fiveHour",
    true,
    "5-hour limit",
    "How much of the 5-hour usage limit is left, or used: Settings → Limits → Show. With an API key there is none: what you spent today stands here then.",
    "A small bar and a percentage",
  ),
  bool(
    "strip.glide",
    false,
    "Pace mark",
    "After the 5-hour percentage: whether you're above, on or below the line that would use up the limit exactly at its reset.",
    "▲ too fast, ◆ on pace, ▼ some to spare",
  ),
  bool(
    "strip.sevenDay",
    true,
    "7-day limit",
    "How much of the weekly usage limit is left, or used. It's the first gauge to go when there's no room.",
    "A small bar and a percentage",
  ),
  bool(
    "strip.context",
    true,
    "Context",
    "How full the agent's context window is: the focused agent's, or the fullest one's (Settings → Agents → Show the context of).",
    "How full the agent's memory is",
  ),
  bool(
    "strip.lights",
    true,
    "Warnings",
    "Each as a colored dot with a word or two. Settings → Warnings says which ones, and when.",
    "Only while there is one",
  ),
  bool(
    "strip.resetTimes",
    false,
    "Time to the reset",
    "After each limit, when it starts again. It goes first when there's no room.",
    "Like ↻3h12m, after each limit",
  ),
  bool(
    "strip.smart",
    false,
    "Only what matters most",
    "The speed normally; the 5-hour limit when it runs low; the context when it's nearly full. Warnings still show.",
    "One of them, instead of all",
  ),
  bool(
    "strip.quiet",
    false,
    "Quiet while idle",
    "While no agent is working, the status bar shows only Cockpit's icon and the warnings that are on.",
    "Only warnings while no agent works",
  ),

  choice(
    "panel.place",
    "side",
    "Cockpit opens",
    "At the side is a column next to your terminals, like Files and Changes: it can stay open while you work, and the terminals are narrower for as long. Drag its edge to make it wider or narrower. A window goes over the terminals, just above the status bar, and you can drag it anywhere.",
    [
      ["side", "At the side"],
      ["window", "In a window"],
    ],
    "Where you see its pages",
  ),
  bool(
    "panel.setup",
    true,
    "First steps",
    "On Claude's page, until Cockpit is in your status bar and Claude Code tells it your limits. Without them you see your speed and your agents.",
  ),
  bool(
    "panel.speed",
    true,
    "Speed tape",
    "The big speed readout and tape, with its scale and a red arrow at the speed limit.",
  ),
  bool(
    "panel.range",
    true,
    "When it runs out",
    "The big line at the top: when your limit runs out if you go on like this, or that it lasts until the reset. It goes by two speeds, half and half: your average since the 5-hour window opened, and your last 30 minutes. The weekly limit goes by your average day. With an API key: what you spent today.",
  ),
  bool(
    "panel.fuel",
    true,
    "Fuel gauges",
    "The 5-hour and 7-day limits side by side, with their reset times.",
  ),
  bool(
    "panel.saver",
    true,
    "Fuel saver",
    "When a limit runs out before its reset, a line under the fuel gauges offers to step the agent using the most down one model (Opus to Sonnet, say) or one effort level. Nothing changes until you click; it types /model or /effort, as the header's menus do.",
  ),
  bool(
    "panel.glide",
    true,
    "Glide path chart",
    "A chart of the 5-hour window, or of the week (the switch beside its title): your real use against the straight line that would empty it exactly at the reset, with where you end up if you go on like this. The week's line is drawn from what Cockpit sees, kept in weeks.json next to config.json (times and percentages only).",
  ),
  bool(
    "panel.ghost",
    true,
    "Usual window",
    "A faint line on the glide path chart: how much of your 5-hour limit you usually use by each point of the window, the median of the last windows Cockpit saw (kept in windows.json next to config.json: times, percentages and token counts only). It shows once Cockpit has seen 3 windows.",
    "A faint line of your usual 5-hour window",
  ),
  bool(
    "panel.days",
    true,
    "Daily use",
    "A chart of the last 14 days, a bar a day, as the third choice beside the glide paths. The first time, Cockpit reads a month of transcripts in the background; then only what's new, every few minutes. It keeps totals per day in days.json next to config.json (dates and numbers only). Cost shows from the day Cockpit first saw a session: Claude Code's own estimate, from its status line.",
    "A bar a day for the last 14 days",
  ),
  bool(
    "panel.agents",
    true,
    "Agents",
    "Every Claude Code agent in Herdr, one row each. Click a row to jump to its pane.",
  ),
  bool(
    "panel.lights",
    true,
    "Warnings",
    "The warnings that are on, in a row at the bottom of Claude's page. Hover over one for what it means; a click on one about an agent goes there.",
  ),

  bool(
    "agents.context",
    true,
    "Context",
    "How full each agent's context window is, as a bar and a percentage.",
  ),
  bool(
    "agents.cache",
    true,
    "Prompt cache",
    "How long each agent's prompt cache stays warm, and what your next message costs once it's cold, as a part of the 5-hour limit (or in dollars, with an API key): Claude reads the whole conversation again then.",
  ),
  bool(
    "agents.speed",
    false,
    "Speed",
    "Each agent's own tokens per minute, so the one burning the most stands out.",
    "Each agent's own, in the agent list",
  ),
  bool(
    "agents.share",
    true,
    "5-hour share",
    "Each agent's share of the tokens used in this 5-hour window so far, so you can see which one is using up your limit. Closed sessions and Claude Code outside Herdr count in the total but have no row. With an API key, what each one cost stands here instead.",
    "Each agent's part of it, in the agent list",
  ),
  bool(
    "agents.cost",
    false,
    "Cost",
    "What each session would cost at API prices, as Claude Code estimates it. On Pro and Max plans you don't pay this; it shows what your plan is worth.",
  ),
  bool(
    "agents.lines",
    false,
    "Lines changed",
    "Lines each session added and removed (+1.2k −340), as Claude Code counts them.",
  ),
  bool(
    "agents.time",
    false,
    "Time",
    "How long Claude has spent generating in each session (its API time), not counting the time it waited for you.",
  ),
  bool(
    "agents.doing",
    true,
    "Now doing",
    'A second line under each agent\'s name: what it\'s doing right now ("editing hub.ts", "running pnpm test"), that it waits for you, or when it finished. Privacy mode leaves out file names and commands ("editing a file").',
  ),
  bool(
    "agents.pr",
    true,
    "Pull request",
    'The pull request of the branch an agent is on, at the end of its "Now doing" line, and how its review goes: "PR 42, changes requested". A click on it opens its page. Claude Code looks it up when GitHub\'s program "gh" is signed in, or GitLab\'s "glab".',
  ),
  choice(
    "agents.sort",
    "focus",
    "Sort by",
    "The agents' order: first who waits for you, then the focused one, those at work and idle ones; or by speed, 5-hour share or context (highest first); or by name.",
    [
      ["focus", "Who needs you"],
      ["speed", "Speed"],
      ["share", "5-hour share"],
      ["context", "Context"],
      ["name", "Name"],
    ],
  ),

  bool(
    "lights.pace",
    true,
    WARNING_NAMES.pace,
    "A limit runs out before its reset, if you go on like this.",
  ),
  bool(
    "lights.context",
    true,
    WARNING_NAMES.context,
    'The agent\'s context is nearly full: over "Context amber at", 80% at first. Claude Code compacts or stops soon after.',
  ),
  bool(
    "lights.cache",
    true,
    WARNING_NAMES.cache,
    "The prompt cache of the agent you're at, or of one that waits for you, goes cold within 5 minutes (within one, if it lasts for 5). A message after that costs much more, because Claude reads the whole conversation again. Cockpit says about how much of your 5-hour limit that takes, and stays quiet when it's less than 1%.",
  ),
  bool(
    "lights.fast",
    true,
    WARNING_NAMES.fast,
    "An agent runs in fast mode, which costs more per token.",
  ),
  bool(
    "lights.stale",
    true,
    WARNING_NAMES.stale,
    "An agent has worked for 10 minutes without reporting to Cockpit. A project's own statusLine setting can bypass Cockpit's tap.",
  ),
  bool(
    "lights.runaway",
    true,
    WARNING_NAMES.runaway,
    "One agent, by itself, has burned faster than the speed limit (or the rate set below) for a stretch of non-stop work, without once stopping to wait for you. Click it to jump to that agent.",
  ),
  bool(
    "lights.wait",
    true,
    WARNING_NAMES.wait,
    "An agent has been waiting for you (a question or a permission) for longer than the time set below. Click it to jump to that agent.",
  ),
  bool(
    "lights.hold",
    true,
    WARNING_NAMES.hold,
    "A usage limit stopped an agent, or it landed before one (Soft landing, below), and it waits for the limit to reset. With Resume at reset on, it goes on by itself after that. Click it to jump to that agent.",
  ),
  bool(
    "lights.status",
    false,
    WARNING_NAMES.status,
    "Claude's status page reports a problem. Cockpit reads status.claude.com every 5 minutes for this, and sends nothing about you. Off until you turn it on. Click the warning to open the page.",
    "Reads status.claude.com every 5 minutes",
  ),

  choice(
    "runaway.over",
    "limit",
    "Runaway above",
    "How fast one agent must burn to count as a runaway: faster than the speed limit (20k tokens per minute until the limit is learned), or a fixed rate.",
    [
      ["limit", "Speed limit"],
      ["10k", "10k/min"],
      ["20k", "20k/min"],
      ["50k", "50k/min"],
    ],
  ),
  numbers(
    "runaway.minutes",
    15,
    [5, 120],
    "Runaway after",
    "For how long an agent must keep that pace, working without a stop, before the warning comes on. Its speed is averaged over this time.",
    [
      [10, "10 min"],
      [15, "15 min"],
      [30, "30 min"],
    ],
  ),
  numbers(
    "wait.minutes",
    2,
    [1, 60],
    "Waiting after",
    "How long an agent may wait for you before the warning comes on.",
    [
      [1, "1 min"],
      [2, "2 min"],
      [5, "5 min"],
    ],
  ),
  bool(
    "resume.auto",
    true,
    "Resume at reset",
    "When a usage limit stops an agent, its work goes on without you after the reset. Newer Claude Code carries on by itself; if an agent hasn't 5 minutes after the reset, Cockpit types \"continue\" into it. Only agents the limit stopped, only within half an hour of the reset, and never one that's asking you something or showing a menu. Type into it yourself any time.",
    'Types "continue" when the limit resets',
  ),
  bool(
    "landing.auto",
    false,
    "Soft landing",
    "Shortly before a limit runs out, Cockpit types a message into each agent at work: finish the step you're on, leave the files working, and stop with a note on what comes next. So the limit stops nothing half-way. Each agent is asked once, never while it's asking you something, and only when the limit won't last until its reset. With Resume at reset on, Cockpit tells it to go on after the reset, unless you talked to it since. For the weekly limit it asks when 1% is left. Off until you turn it on.",
    "Asks agents to finish before a limit",
  ),
  numbers(
    "landing.left",
    5,
    [1, 50],
    "Land with this much left",
    "How much of the 5-hour limit is left when Soft landing asks agents to finish. Several agents at once, or big steps, need more room.",
    [
      [3, "3%"],
      [5, "5%"],
      [10, "10%"],
    ],
  ),
  choice(
    "status.watch",
    "claude",
    "Status watches",
    "Which parts of the status page count: only Claude Code and the Claude API it runs on, or anything on the page (claude.ai, the console, cloud platforms…).",
    [
      ["claude", "Claude Code + API"],
      ["all", "Everything"],
    ],
  ),

  {
    path: "speed.style",
    type: "enum",
    def: "tide",
    values: [...SPEED_STYLES, SURPRISE].map((s) => s.id),
    label: "Speed bar",
    hint: "What your speed looks like on Claude's page. A click on it there goes to the next one.",
    help: "Every look shows your speed on the same scale, with a red arrow at the speed limit; only Heartbeat shows the last minute instead. The moving ones stand still when no agent works, or with Bar animation (General) off. Surprise me shows another of those every day.",
    control: {
      kind: "styles",
      choices: [...SPEED_STYLES, SURPRISE].map((s) => ({ value: s.id, label: s.name })),
    },
  },
  choice(
    "speed.unit",
    "tokens",
    "Speed in",
    "Tokens per minute, or the share of the 5-hour limit you burn per hour (18%/h against a limit of 9%/h says more than raw tokens). The share needs the speed limit learned first; until then the speed shows in tokens.",
    [
      ["tokens", "Tokens/min"],
      ["pctPerHour", "% per hour"],
    ],
  ),
  choice(
    "speed.count",
    "new",
    "Count",
    "Which tokens make up the speed. New leaves out cache reads, which re-send the whole context on every turn and would swamp everything else; All counts them too; Output counts only what Claude writes.",
    [
      ["new", "New tokens"],
      ["all", "All tokens"],
      ["output", "Output only"],
    ],
  ),
  numbers(
    "speed.windowSec",
    120,
    [30, 900],
    "Average over",
    "The speed is the tokens of this last stretch of time, per minute. Shorter reacts faster; longer is steadier.",
    [
      [60, "1 min"],
      [120, "2 min"],
      [300, "5 min"],
    ],
  ),
  choice(
    "speed.scale",
    "15m",
    "Tape scale",
    "What the tape's end fits: your top speed of the last 15 minutes or hour (with the speed limit always in view), or a fixed number of tokens per minute.",
    [
      ["15m", "15 min"],
      ["1h", "1 hour"],
      ["25k", "25k"],
      ["50k", "50k"],
      ["100k", "100k"],
    ],
  ),
  bool(
    "speed.limitLine",
    true,
    "Speed limit",
    "The red arrow under the tape: the speed that would use exactly what's left of the 5-hour limit by its reset. Needs a Pro, Max or Ultra plan, whose limits Claude Code reports.",
  ),

  choice(
    "fuel.show",
    "left",
    "Show",
    "Whether the fuel gauges count down what's left of each limit, or count up what's used.",
    [
      ["left", "What's left"],
      ["used", "What's used"],
    ],
  ),
  numbers(
    "fuel.warnBelow",
    40,
    [1, 99],
    "Amber below",
    "A fuel gauge turns amber when less than this much of its limit is left.",
    [
      [30, "30%"],
      [40, "40%"],
      [50, "50%"],
    ],
  ),
  numbers(
    "fuel.critBelow",
    15,
    [0, 98],
    "Red below",
    "A fuel gauge turns red when less than this much of its limit is left.",
    [
      [5, "5%"],
      [10, "10%"],
      [15, "15%"],
      [20, "20%"],
    ],
  ),
  bool(
    "fuel.spare",
    true,
    "Spare fuel",
    "When much of a limit is left close to its reset and you won't use it up, the page says so and the status bar shows \"spare 58%\": what's left doesn't carry over, so it's a good time to start something big. The 5-hour limit within the time below; the 7-day one within a day of its reset.",
    "Use it or lose it, near a reset",
  ),
  numbers(
    "fuel.spareLeft",
    40,
    [10, 90],
    "Spare at",
    "How much of a limit must be left, close to its reset, for the spare-fuel nudge.",
    [
      [25, "25% left"],
      [40, "40% left"],
      [60, "60% left"],
    ],
  ),
  numbers(
    "fuel.spareWithin",
    30,
    [5, 120],
    "Spare within",
    "How close to the 5-hour limit's reset the spare-fuel nudge may start.",
    [
      [15, "15 min"],
      [30, "30 min"],
      [60, "1 hour"],
    ],
  ),

  choice(
    "context.source",
    "focused",
    "Show the context of",
    "Which agent's context the status bar and the warning follow: the one you're focused on (or the latest to report), or whichever is fullest.",
    [
      ["focused", "Focused agent"],
      ["highest", "Fullest agent"],
    ],
  ),
  numbers(
    "context.warnAt",
    80,
    [1, 100],
    "Context amber at",
    "A context turns amber, and the warning comes on, when it's at least this full.",
    [
      [60, "60%"],
      [70, "70%"],
      [80, "80%"],
    ],
  ),
  numbers(
    "context.critAt",
    90,
    [1, 100],
    "Context red at",
    "A context turns red when it's at least this full.",
    [
      [85, "85%"],
      [90, "90%"],
      [95, "95%"],
    ],
  ),

  choice("display.clock", "24h", "Clock", "How times of day show: 16:40 or 4:40 PM.", [
    ["24h", "24-hour"],
    ["12h", "12-hour"],
  ]),
  choice(
    "display.resets",
    "relative",
    "Reset times",
    "Whether a reset shows as the time left (in 2h 12m) or the time of day it happens (at 07:20).",
    [
      ["relative", "In 2h"],
      ["clock", "At 07:20"],
    ],
  ),
  bool(
    "display.colorBlind",
    false,
    "Color-blind palette",
    "Blue, orange and vermillion instead of green, amber and red, for red-green color blindness.",
  ),
  bool(
    "display.privacy",
    false,
    "Hide names",
    "Shows agents as Agent 1, Agent 2… everywhere in Cockpit, without their spaces, and the Logbook's projects and conversations the same way: for screen sharing and screenshots.",
  ),

  numbers(
    "pollSec",
    5,
    [1, 120],
    "Refresh every",
    "How often the speed and bars update while an agent works (every 30 seconds when none does). Limits update the moment Claude Code reports them.",
    [
      [1, "1 s"],
      [2, "2 s"],
      [5, "5 s"],
      [15, "15 s"],
      [30, "30 s"],
    ],
  ),
  choice(
    "animation",
    "smooth",
    "Bar animation",
    "How bars move to a new value: they jump, or glide quickly or smoothly. Off stops everything that moves by itself, the looks of the speed bar too.",
    [
      ["off", "Off"],
      ["quick", "Quick"],
      ["smooth", "Smooth"],
    ],
  ),

  bool(
    "net.ping",
    true,
    "Ping chart",
    "While the Network page is open, pings your router and Cloudflare (1.1.1.1) once a second and charts the last 3 minutes. Spikes on the router's line are your Wi-Fi or cable; on the internet's alone, something past your router.",
  ),
  bool(
    "net.light",
    false,
    "Internet",
    "A warning when the internet is down or a sign-in page is in the way, and a note when it's back. It checks with a tiny request to Cloudflare (1.1.1.1), only while this is on.",
    "A warning when it's down. Checks once a minute",
  ),
  bool(
    "net.hideIp",
    false,
    "Hide external IP",
    "Shows the address the internet sees as dots until you click it, so it doesn't end up in a screen share or a screenshot.",
  ),

  // One switch per calendar, so adding a calendar needs no setting of its own.
  ...CALENDARS.map((c) => bool(`calendars.${c.id}`, false, c.label, c.about)),
  bool(
    "dates.dayOff",
    true,
    "Days off",
    "Public holidays and the days most people have off: Juldagen, Nowruz, bank holidays.",
  ),
  bool(
    "dates.flag",
    true,
    "Flag and national days",
    "National days and official flag days: Sveriges nationaldag, Persian Gulf Day, St George's Day.",
  ),
  bool(
    "dates.tradition",
    false,
    "Traditions and food days",
    "Festivals, traditions and food days: Yalda Night, Kanelbullens dag, Pancake Day, Halloween.",
  ),
  bool(
    "dates.people",
    true,
    "People's days",
    "Birthdays and days of writers, artists, thinkers, royals and other famous people: Franz Kafka, Frida Kahlo, Hafez Day, the King's birthday.",
  ),
  bool(
    "dates.culture",
    true,
    "Culture days",
    "Days for books, art, music and languages: World Poetry Day, Bloomsday, Kalevalan päivä, Hangeul Day.",
  ),
  bool(
    "dates.dot",
    true,
    "Days",
    'On the day of a date and the day before: "● Juldagen & Rudaki Day today". Hover for every date; click for the Dates page. Settings → Dates picks the calendars.',
    "Today's and tomorrow's from your calendars",
  ),
  bool(
    "dates.wait",
    true,
    "While you wait",
    'While a limit is used up, one of today\'s dates to read, under the time you can go on: "While you wait: the novelist Maria Edgeworth was born on this day in 1768." Another one every half hour, if there are more. A click looks it up on the web.',
  ),

  bool(
    "co2.strip",
    false,
    "CO₂",
    "Today's estimate: \"CO₂ 41 g\". It goes first when there's no room. Click it for the CO₂ page.",
    "Today's estimate",
  ),
  numbers(
    "co2.grid",
    GRIDS[0].grams,
    [0, 2000],
    "Power grid",
    `How clean the electricity is where Claude runs. ${GRIDS.map((g) => `${g.label}: ${g.grams} g of CO₂ per kWh`).join(", ")}. Anthropic doesn't say where its data centres are, so Cockpit starts with the US average. The past days follow your choice too. For another number, set co2.grid in config.json.`,
    GRIDS.map((g) => [g.grams, g.label] as const),
    "Where Claude runs, not your home",
  ),

  bool(
    "updates.check",
    true,
    "Check for updates",
    "Once a day Cockpit asks GitHub (api.github.com) for its newest release: one small request. Off, it only looks when you click Check now.",
  ),
  bool(
    "updates.auto",
    true,
    "Install updates by themselves",
    "A newer release is downloaded, checked against its SHA-256 sum and installed as soon as it's found, and a note says so. Off, Settings shows an Update button instead. A developer's copy (a link or a git checkout) never updates itself.",
  ),

  {
    path: "pace.windowMin",
    type: "int",
    def: 60,
    min: 10,
    max: 300,
    label: "Learn the speed limit over",
    hint: "Minutes",
    help: "How far back Cockpit matches the 5-hour percentage against transcript tokens to learn what one percent costs.",
    control: FILE,
  },
  {
    path: "pace.minDeltaPct",
    type: "int",
    def: 2,
    min: 1,
    max: 50,
    label: "Smallest 5-hour change to learn from",
    hint: "Percentage points",
    help: "The 5-hour percentage must move at least this much before Cockpit learns from it; smaller moves are too coarse.",
    control: FILE,
  },
  {
    path: "pace.glideBand",
    type: "int",
    def: 5,
    min: 1,
    max: 50,
    label: "On the glide path within",
    hint: "Percentage points",
    help: "How far from the glide path still counts as on it (◆) rather than above (▲) or below (▼).",
    control: FILE,
  },
  {
    path: "claude.configDir",
    type: "path",
    def: "~/.claude",
    label: "Claude Code folder",
    hint: "Where settings.json and projects/ live (CLAUDE_CONFIG_DIR)",
    help: "Claude Code's folder, if you moved it with CLAUDE_CONFIG_DIR. Cockpit reads transcripts from its projects/ and connects through its settings.json.",
    control: FILE,
  },
];

export type SettingsGroup =
  | "bar"
  | "speed"
  | "limits"
  | "agents"
  | "lights"
  | "network"
  | "dates"
  | "co2"
  | "general";

const PANEL = "Panel";
const HOW = "How it works";

/**
 * Settings' groups, as its first page lists them: the status bar, then one for
 * each thing Cockpit shows, with what's in the panel and how it works. A
 * setting is in one group; those only config.json has, in none.
 */
export const SETTINGS_GROUPS: ReadonlyArray<{
  id: SettingsGroup;
  label: string;
  /** What's in it, in a few words. */
  about: string;
  parts: ReadonlyArray<{ title: string; settings: readonly string[] }>;
}> = [
  {
    id: "bar",
    label: "Status bar",
    about: "What shows there, and how much",
    parts: [
      {
        title: "Shows",
        settings: [
          "strip.speed",
          "strip.fiveHour",
          "strip.range",
          "strip.glide",
          "strip.sevenDay",
          "strip.resetTimes",
          "strip.context",
          "strip.lights",
          "dates.dot",
          "co2.strip",
          "net.light",
        ],
      },
      { title: HOW, settings: ["strip.smart", "strip.quiet"] },
    ],
  },
  {
    id: "speed",
    label: "Speed",
    about: "How fast you use tokens",
    parts: [
      { title: PANEL, settings: ["panel.speed", "speed.style", "agents.speed"] },
      {
        title: HOW,
        settings: [
          "speed.unit",
          "speed.count",
          "speed.windowSec",
          "speed.scale",
          "speed.limitLine",
        ],
      },
    ],
  },
  {
    id: "limits",
    label: "Limits",
    about: "Your 5-hour and 7-day use",
    parts: [
      {
        title: PANEL,
        settings: [
          "panel.range",
          "panel.fuel",
          "panel.saver",
          "panel.glide",
          "panel.ghost",
          "panel.days",
          "agents.share",
        ],
      },
      {
        title: HOW,
        settings: [
          "fuel.show",
          "fuel.warnBelow",
          "fuel.critBelow",
          "fuel.spare",
          "fuel.spareLeft",
          "fuel.spareWithin",
        ],
      },
    ],
  },
  {
    id: "agents",
    label: "Agents",
    about: "The agent list and context",
    parts: [
      {
        title: PANEL,
        settings: [
          "panel.agents",
          "agents.context",
          "agents.cache",
          "agents.cost",
          "agents.lines",
          "agents.time",
          "agents.doing",
          "agents.pr",
          "agents.sort",
        ],
      },
      {
        title: HOW,
        settings: ["context.source", "context.warnAt", "context.critAt", "display.privacy"],
      },
    ],
  },
  {
    id: "lights",
    label: "Warnings",
    about: "Which ones, and when",
    parts: [
      { title: PANEL, settings: ["panel.lights"] },
      {
        title: "Which ones",
        settings: [
          "lights.pace",
          "lights.context",
          "lights.cache",
          "lights.fast",
          "lights.stale",
          "lights.runaway",
          "lights.wait",
          "lights.hold",
          "lights.status",
        ],
      },
      {
        title: HOW,
        settings: [
          "runaway.over",
          "runaway.minutes",
          "wait.minutes",
          "resume.auto",
          "landing.auto",
          "landing.left",
          "status.watch",
        ],
      },
    ],
  },
  {
    id: "network",
    label: "Network",
    about: "Ping chart and IP address",
    parts: [{ title: PANEL, settings: ["net.ping", "net.hideIp"] }],
  },
  {
    id: "dates",
    label: "Dates",
    about: "Calendars and kinds of date",
    parts: [
      { title: "Calendars", settings: CALENDARS.map((c) => `calendars.${c.id}`) },
      {
        title: "Kinds of date",
        settings: DATE_KINDS.map((k) => `dates.${k}`),
      },
      { title: "On Claude's page", settings: ["dates.wait"] },
    ],
  },
  {
    id: "co2",
    label: "CO₂",
    about: "An estimate of what your use puts out",
    parts: [{ title: HOW, settings: ["co2.grid"] }],
  },
  {
    id: "general",
    label: "General",
    about: "Connection, where it opens, updates, clock",
    parts: [
      { title: PANEL, settings: ["panel.place", "panel.setup"] },
      { title: "Updates", settings: ["updates.check", "updates.auto"] },
      {
        title: "Look",
        settings: ["display.clock", "display.resets", "display.colorBlind", "animation"],
      },
      { title: HOW, settings: ["pollSec"] },
    ],
  },
];

/** Tokens per minute for a runaway threshold; null follows the speed limit. */
export function runawayRate(over: RunawayOver): number | null {
  return over === "limit" ? null : Number.parseInt(over, 10) * 1000;
}

/** How far back the tape's scale looks for the top speed, ms; or its fixed end in tokens per minute. */
export function scaleSetting(scale: ScaleMode): { spanMs: number } | { fixed: number } {
  if (scale === "15m") return { spanMs: 15 * 60_000 };
  if (scale === "1h") return { spanMs: 3600_000 };
  return { fixed: Number.parseInt(scale, 10) * 1000 };
}

/** How long a bar takes to glide to a new value, ms. */
export function glideMs(animation: Animation): number {
  return animation === "off" ? 0 : animation === "quick" ? 200 : 600;
}

const FIELD_BY_PATH = new Map(FIELDS.map((f) => [f.path, f]));

/**
 * Settings an earlier version wrote, read once into today's and otherwise
 * ignored without a warning: speed.scaleMax (a fixed tape end, or null for
 * automatic) became speed.scale; fuel.paceFrom (which speed to judge by) went
 * when one forecast took the place of two.
 */
const RETIRED = new Set(["speed.scaleMax", "fuel.paceFrom"]);

function migrate(raw: Record<string, unknown>, record: Record<string, unknown>): void {
  const old = getAt(raw, "speed.scaleMax");
  if (typeof old === "number" && Number.isFinite(old) && getAt(raw, "speed.scale") === undefined) {
    const ends = [25_000, 50_000, 100_000] as const;
    const nearest = ends.reduce((a, b) => (Math.abs(b - old) < Math.abs(a - old) ? b : a));
    setAt(record, "speed.scale", `${nearest / 1000}k`);
  }
}
const GROUPS = new Set(FIELDS.map((f) => f.path.split(".")[0] ?? ""));

export function fieldFor(path: string): Field | undefined {
  return FIELD_BY_PATH.get(path);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function getAt(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const key of path.split(".")) {
    if (!isRecord(cur)) return undefined;
    cur = cur[key];
  }
  return cur;
}

function setAt(obj: Record<string, unknown>, path: string, value: unknown): void {
  const keys = path.split(".");
  let cur = obj;
  for (const key of keys.slice(0, -1)) {
    const next = cur[key];
    if (isRecord(next)) cur = next;
    else {
      const created: Record<string, unknown> = {};
      cur[key] = created;
      cur = created;
    }
  }
  cur[keys[keys.length - 1] ?? ""] = value;
}

/** Checks one value against its field. Returns the value to keep, or an error. */
export function checkValue(
  field: Field,
  value: unknown,
): { ok: true; value: unknown } | { ok: false; error: string } {
  const bad = (why: string) => ({ ok: false as const, error: `${field.path}: ${why}` });
  switch (field.type) {
    case "bool":
      return typeof value === "boolean" ? { ok: true, value } : bad("expected true or false");
    case "enum":
      return typeof value === "string" && field.values.includes(value)
        ? { ok: true, value }
        : bad(`expected one of ${field.values.map((v) => `"${v}"`).join(", ")}`);
    case "path":
      return typeof value === "string" && value.trim() !== ""
        ? { ok: true, value: value.trim() }
        : bad("expected a folder path");
    case "int": {
      if (typeof value !== "number" || !Number.isFinite(value)) return bad("expected a number");
      const n = Math.round(value);
      if (n < field.min || n > field.max) return bad(`expected ${field.min} to ${field.max}`);
      return { ok: true, value: n };
    }
    default:
      return bad("unknown setting type");
  }
}

/**
 * The one place a record becomes a CockpitConfig: every caller builds it from
 * FIELDS, so it has every setting with a checked value.
 */
function asConfig(record: Record<string, unknown>): CockpitConfig {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- built from FIELDS, see above
  return record as unknown as CockpitConfig;
}

function toRecord(config: CockpitConfig): Record<string, unknown> {
  const copy: unknown = JSON.parse(JSON.stringify(config));
  if (!isRecord(copy)) throw new Error("config is not an object");
  return copy;
}

function defaultRecord(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of FIELDS) setAt(out, f.path, f.def);
  return out;
}

export const DEFAULT_CONFIG: Readonly<CockpitConfig> = asConfig(defaultRecord());

export function cloneConfig(config: CockpitConfig): CockpitConfig {
  return asConfig(toRecord(config));
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export interface Resolved {
  config: CockpitConfig;
  warnings: string[];
}

/**
 * Turns whatever config.json holds into a complete, valid config: missing
 * settings take their defaults, invalid ones fall back with a warning, and
 * unknown keys are reported and ignored.
 */
export function resolveConfig(raw: unknown): Resolved {
  const warnings: string[] = [];
  const record = defaultRecord();
  if (raw === undefined || raw === null) return { config: asConfig(record), warnings };
  if (!isRecord(raw)) {
    return {
      config: asConfig(record),
      warnings: ["config.json: expected an object; using the defaults"],
    };
  }

  if (raw.version !== undefined && raw.version !== 1) {
    warnings.push(`version: expected 1, found ${JSON.stringify(raw.version)}`);
  }
  for (const [key, value] of Object.entries(raw)) {
    if (key === "version" || key === "$schema") continue;
    if (!GROUPS.has(key)) {
      warnings.push(`${key}: not a Cockpit setting (ignored)`);
      continue;
    }
    if (isRecord(value)) {
      for (const sub of Object.keys(value)) {
        const path = `${key}.${sub}`;
        if (!FIELD_BY_PATH.has(path) && !RETIRED.has(path))
          warnings.push(`${path}: not a Cockpit setting (ignored)`);
      }
    } else if (!FIELD_BY_PATH.has(key)) {
      warnings.push(`${key}: expected an object of settings (ignored)`);
    }
  }

  migrate(raw, record);
  for (const f of FIELDS) {
    const value = getAt(raw, f.path);
    if (value === undefined) continue;
    const checked = checkValue(f, value);
    if (checked.ok) setAt(record, f.path, checked.value);
    else warnings.push(`${checked.error}; using ${JSON.stringify(f.def)}`);
  }
  const config = asConfig(record);

  if (config.fuel.critBelow >= config.fuel.warnBelow) {
    warnings.push("fuel.critBelow must be below fuel.warnBelow; using the defaults for both");
    config.fuel.warnBelow = DEFAULT_CONFIG.fuel.warnBelow;
    config.fuel.critBelow = DEFAULT_CONFIG.fuel.critBelow;
  }
  if (config.context.critAt <= config.context.warnAt) {
    warnings.push("context.critAt must be above context.warnAt; using the defaults for both");
    config.context.warnAt = DEFAULT_CONFIG.context.warnAt;
    config.context.critAt = DEFAULT_CONFIG.context.critAt;
  }
  return { config, warnings };
}

/** Reads config.json's text. A missing file is the defaults; broken JSON is reported. */
export function parseConfigText(text: string | null): Resolved {
  if (text === null || text.trim() === "") return resolveConfig(undefined);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    const { config } = resolveConfig(undefined);
    return {
      config,
      warnings: [`config.json is not valid JSON (${errorMessage(e)}); using the defaults`],
    };
  }
  return resolveConfig(raw);
}

/** A copy of `config` with one setting changed. Throws on an unknown path or invalid value. */
export function withValue(config: CockpitConfig, path: string, value: unknown): CockpitConfig {
  const field = FIELD_BY_PATH.get(path);
  if (!field) throw new Error(`Unknown setting: ${path}`);
  const checked = checkValue(field, value);
  if (!checked.ok) throw new Error(checked.error);
  const next = toRecord(config);
  setAt(next, path, checked.value);
  return resolveConfig(next).config;
}

/** config.json's text: every setting, so the file documents what can be changed. */
export function serializeConfig(config: CockpitConfig): string {
  return `${JSON.stringify({ version: 1, ...config }, null, 2)}\n`;
}
