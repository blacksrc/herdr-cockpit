// Sample data for `herdr-app do cockpit.demo`: made-up agents and usage with
// the default settings, for screenshots (preview.png) that show nobody's real
// sessions. Halfway through a 5-hour window and a little too fast: the speed
// is over its limit, the 5-hour gauge is above its glide path, and one agent
// is waiting for you.

import { cloneConfig, DEFAULT_CONFIG, type CockpitConfig } from "./config.ts";
import { civil, ownCalendar, type Calendar } from "./dates.ts";
import { pad2 } from "./format.ts";
import type { UsualWindow, WindowRecord } from "./ghost.ts";
import {
  dayKey,
  KEEP_DAYS,
  lastDays,
  noUse,
  type Counted,
  type DayTotals,
  type Use,
} from "./history.ts";
import type { Phrase } from "./doing.ts";
import type { AccountLimits } from "./limits.ts";
import type { AgentLite, AgentStatus, ModelInput } from "./model.ts";
import type { Review, TapReading } from "./tap.ts";
import type { Connection, OnlineCheck } from "./net.ts";
import { PING_KEEP, type PingSample } from "./ping.ts";
import { RECENT_MS, type FinishedRequest } from "./scenes.ts";
import { STEPS, type SpeedRun } from "./speedtest.ts";

/** A made-up "Mine" lane for demo mode: a birthday soon enough for the list, and a day off. */
export function demoOwnDates(today: number): Calendar {
  const on = (days: number) => {
    const [, m, d] = civil(today + days);
    return `${pad2(m)}-${pad2(d)}`;
  };
  return ownCalendar([
    { name: "Alex's birthday", when: on(2), kind: "people" },
    { name: "Day off", about: "booked", when: on(17), kind: "dayOff" },
  ]);
}

/** The calendars the sample has picked: with days off, birthdays and culture days. */
const PICKED = ["french", "japanese", "persian", "swedish", "uk", "world"];

/** The settings the sample shows: the defaults, with calendars, reset times and today's CO₂ in the status bar. */
export function demoConfig(): CockpitConfig {
  const c = cloneConfig(DEFAULT_CONFIG);
  c.strip.resetTimes = true;
  c.co2.strip = true;
  for (const id of PICKED) c.calendars[id] = true;
  return c;
}

/** The sample's usual window: a calmer day than this one, about 70% used by the reset. */
function sampleUsual(): UsualWindow {
  const points: Array<[number, number]> = [];
  for (let m = 0; m <= 300; m += 5) {
    const x = m / 300;
    points.push([m, Math.round(700 * (3 * x * x - 2 * x * x * x)) / 10]);
  }
  return { points, count: 12 };
}

interface SampleAgent {
  name: string;
  status: AgentStatus;
  ctx: number;
  cacheMin: number | null;
  perMin: number;
  workingMin: number;
  waitingMin: number;
  /** Its share of the 5-hour window's tokens, percent. */
  sharePct: number;
  /** What it last started doing, and how many minutes ago. */
  doing: { text: string; plain: string; min: number };
  /** What it wants from you. */
  ask?: Phrase;
  /** The pull request of its branch. */
  pr?: { number: number; review: Review };
}

const AGENTS: readonly SampleAgent[] = [
  {
    name: "api-refactor",
    status: "working",
    ctx: 64,
    cacheMin: 59,
    perMin: 9800,
    workingMin: 12,
    waitingMin: 0,
    sharePct: 38,
    doing: { text: "editing routes.ts", plain: "editing a file", min: 0.4 },
    pr: { number: 42, review: "changes_requested" },
  },
  {
    name: "landing-page",
    status: "working",
    ctx: 38,
    cacheMin: 58,
    perMin: 5300,
    workingMin: 6,
    waitingMin: 0,
    sharePct: 24,
    doing: { text: "running npm run build", plain: "running a command", min: 2.2 },
  },
  {
    name: "test-runner",
    status: "blocked",
    ctx: 22,
    cacheMin: 56,
    perMin: 0,
    workingMin: 0,
    waitingMin: 3.4,
    sharePct: 14,
    doing: { text: "run the flaky e2e tests", plain: "running a command", min: 3.4 },
    ask: { text: "wants to run the flaky e2e tests", plain: "wants to run a command" },
  },
  {
    name: "docs-site",
    status: "idle",
    ctx: 9,
    cacheMin: null,
    perMin: 0,
    workingMin: 0,
    waitingMin: 0,
    sharePct: 3,
    doing: { text: "writing a reply", plain: "writing a reply", min: 25 },
  },
  {
    name: "db-migrations",
    status: "done",
    ctx: 81,
    cacheMin: 41,
    perMin: 0,
    workingMin: 0,
    waitingMin: 0,
    sharePct: 9,
    doing: { text: "writing a reply", plain: "writing a reply", min: 19 },
    pr: { number: 39, review: "approved" },
  },
];

/** The pane each sample session is open in. */
export const DEMO_OPEN: ReadonlyMap<string, string> = new Map(
  AGENTS.map((_, i) => [`demo-${i + 1}`, `demo-p${i + 1}`]),
);

const FIVE_HOURS = 5 * 3600;
/** What one point of the 5-hour limit costs in the sample: in tokens, and in thousandths of a dollar. */
const TOKENS_PER_PCT = 29_000;
const PRICE_PER_PCT = 240;
const USED_5H = 50;
const USED_7D = 41;
const SEVEN_DAYS = 7 * 86_400;

function reading(i: number, a: SampleAgent, now: number, limits: boolean): TapReading {
  return {
    sessionId: `demo-${i}`,
    terminal: `demo-t${i}`,
    at: now - 3 - i,
    transcriptPath: null,
    cwd: null,
    sessionName: a.name,
    modelId: "claude-opus-5-5",
    modelName: "Opus 5.5",
    effort: "high",
    fast: false,
    costUsd: 4.2 + i * 3.1,
    linesAdded: 320 + i * 140,
    linesRemoved: 90 + i * 35,
    apiMs: (25 + i * 11) * 60_000,
    context: { usedPct: a.ctx, size: 1_000_000, tokens: a.ctx * 10_000 },
    cache: {
      warm: a.cacheMin !== null,
      expiresAt: a.cacheMin === null ? null : now + a.cacheMin * 60,
      ttl: "1h",
      hitRatio: 0.95,
      again: a.ctx * 10_000,
    },
    fiveHour: limits ? { usedPct: USED_5H, resetsAt: now + 2 * 3600 + 50 * 60 } : null,
    sevenDay: limits ? { usedPct: USED_7D, resetsAt: weekReset(now) } : null,
    spend: null,
    pr: a.pr ? { ...a.pr, kind: "PR", url: `https://example.com/pull/${a.pr.number}` } : null,
  };
}

/** The sample week resets in 3.6 days. */
function weekReset(now: number): number {
  return now + 3.6 * 86_400;
}

/**
 * The sample week as Cockpit would have recorded it, every 30 minutes: busy
 * working hours, quiet evenings and nights, a lighter weekend, ending at what
 * the 7-day percentage says was used.
 */
function sampleWeek(now: number): WindowRecord {
  const resetsAt = weekReset(now);
  const opened = resetsAt - SEVEN_DAYS;
  const step = 30;
  const weights: number[] = [];
  for (let m = step; opened + m * 60 <= now; m += step) {
    const d = new Date((opened + m * 60) * 1000);
    const h = d.getHours();
    const weekend = d.getDay() === 0 || d.getDay() === 6;
    const hours = h >= 9 && h < 19 ? 1 : h >= 19 && h < 23 ? 0.3 : 0.01;
    const day = Math.floor(m / 1440);
    weights.push(hours * (weekend ? 0.25 : 1) * (0.6 + 0.8 * (((day * 37) % 10) / 10)));
  }
  const sum = weights.reduce((a, w) => a + w, 0) || 1;
  const samples: Array<[number, number]> = [];
  let acc = 0;
  weights.forEach((w, i) => {
    acc += (w / sum) * USED_7D;
    samples.push([(i + 1) * step, Math.round(acc * 10) / 10]);
  });
  return { resetsAt, samples };
}

/**
 * Tokens added up over the window so far, in bursts and lulls, ending at what
 * the 5-hour percentage says was used.
 */
function sampleCurve(opened: number, now: number): Array<{ t: number; tokens: number }> {
  const steps = 120;
  const weights: number[] = [];
  for (let k = 0; k < steps; k++) {
    const x = k / steps;
    const lull = x > 0.32 && x < 0.41 ? 0.15 : 1;
    weights.push(lull * (0.55 + 0.45 * Math.sin(k / 3.7) ** 2 + 0.6 * x));
  }
  const total = USED_5H * TOKENS_PER_PCT;
  const sum = weights.reduce((s, w) => s + w, 0);
  const out = [{ t: opened, tokens: 0 }];
  let acc = 0;
  for (let k = 0; k < steps; k++) {
    acc += ((weights[k] ?? 0) / sum) * total;
    out.push({ t: opened + ((now - opened) * (k + 1)) / steps, tokens: acc });
  }
  return out;
}

/** New tokens (millions) a day over two weeks, oldest first: quieter weekends, today half done. */
const DAILY_M = [1.4, 1.9, 0.3, 0.2, 1.6, 2.3, 1.8, 2.6, 1.2, 0.4, 0, 1.7, 2.1, 1.1] as const;
/** Cost counted for the last three days (from 09:00 on the first of them). */
const DAILY_USD = [11.2, 16.85, 9.4] as const;

/** `m` million new tokens, with the cache reads that go with them. */
function sampleUse(m: number): Use {
  return {
    input: Math.round(m * 0.04e6),
    cacheCreate: Math.round(m * 0.86e6),
    cacheRead: Math.round(m * 9e6),
    output: Math.round(m * 0.1e6),
  };
}

/** A month of daily use, the last two weeks over and over, with cost for its last three days. */
function sampleDaily(now: number): Counted {
  const midnights = lastDays(now, KEEP_DAYS);
  const days: Record<string, DayTotals> = {};
  midnights.forEach((from, i) => {
    const back = midnights.length - 1 - i;
    const m = DAILY_M[DAILY_M.length - 1 - (back % DAILY_M.length)] ?? 0;
    if (m === 0) return;
    days[dayKey(from)] = {
      ...sampleUse(m),
      costUsd: DAILY_USD[DAILY_USD.length - 1 - back] ?? null,
    };
  });
  // Each agent's share of today is its share of the 5-hour window.
  const today = DAILY_M[DAILY_M.length - 1] ?? 0;
  const use = Object.fromEntries(
    AGENTS.map((a, i) => [`demo-${i + 1}`, sampleUse((a.sharePct / 100) * today)]),
  );
  const firstCost = midnights[midnights.length - DAILY_USD.length] ?? now;
  return {
    days,
    older: noUse(),
    first: Object.keys(days)[0] ?? null,
    sessions: { day: dayKey(now), use },
    since: firstCost + 9 * 3600,
    scanned: true,
  };
}

/** The sample's finished requests of the last minute (ms): about one in four seconds, most of them small. */
export function demoRequests(now: number): FinishedRequest[] {
  const out: FinishedRequest[] = [];
  const last = Math.floor(now / 1000);
  for (let s = last - RECENT_MS / 1000 + 1; s <= last; s++) {
    // The same second always gives the same request.
    const roll = (s * 7919) % 101;
    if (roll < 25) out.push({ t: s * 1000, tokens: 150 + roll ** 3 });
  }
  return out;
}

/** Everything the views need, made up, as of `now` (unix seconds). */
export function demoInput(now: number): ModelInput {
  const readings = AGENTS.map((a, i) => reading(i + 1, a, now, i === 0));
  const first = readings[0];
  const limits: AccountLimits = {
    fiveHour: first?.fiveHour ? { window: first.fiveHour, firstSeen: now - 600 } : null,
    sevenDay: first?.sevenDay ? { window: first.sevenDay, firstSeen: now - 600 } : null,
    spend: null,
  };
  const agents: AgentLite[] = AGENTS.map((a, i) => ({
    address: `demo-t${i + 1}`,
    pane: `demo-p${i + 1}`,
    status: a.status,
    name: a.name,
    space: "work",
    focused: i === 0,
    activity: {
      perMin: a.perMin,
      ratePerMin: a.perMin,
      workingSec: a.workingMin * 60,
      waitingSec: a.waitingMin * 60,
      windowTokens: (a.sharePct / 100) * USED_5H * TOKENS_PER_PCT,
    },
    action: { t: now - a.doing.min * 60, text: a.doing.text, plain: a.doing.plain },
    ask: a.ask ?? null,
  }));
  const resetsAt = first?.fiveHour?.resetsAt ?? now + 3 * 3600;
  return {
    now,
    config: demoConfig(),
    readings,
    limits,
    speed: {
      perMin: 15_100,
      tokensPerPct: TOKENS_PER_PCT,
      scaleMax: 25_000,
      recentPerMin: 12_400,
      pricePerPct: PRICE_PER_PCT,
      moves: true,
    },
    agents,
    focusedTerminal: "demo-t1",
    connected: true,
    curve: { points: sampleCurve(resetsAt - FIVE_HOURS, now), fromStart: true },
    // The agents' shares add up to 88%: the rest ran outside Herdr.
    windowTokens: USED_5H * TOKENS_PER_PCT,
    service: null,
    usual: sampleUsual(),
    weeks: [sampleWeek(now)],
    daily: sampleDaily(now),
  };
}

/**
 * The Network page's sample: a Wi-Fi connection with made-up addresses (a
 * private range, and ranges set aside for documentation), a finished speed
 * test and three minutes of pings.
 */
export function demoNetwork(nowMs: number): {
  connection: Connection;
  check: OnlineCheck;
  run: SpeedRun;
  samples: PingSample[];
} {
  const samples: PingSample[] = [];
  for (let i = 0; i < PING_KEEP; i++) {
    // A steady router, the internet a little wobbly, one spike and one loss.
    const wobble = Math.round(3 * Math.sin(i / 7) + 2 * Math.sin(i / 3)) / 2;
    samples.push({
      t: nowMs - (PING_KEEP - i) * 1000,
      router: i === 121 ? null : 3 + (i % 5) * 0.4,
      internet: i === 121 ? null : i === 64 ? 96 : 18 + wobble,
    });
  }
  return {
    connection: {
      device: "wlan0",
      kind: "wifi",
      ssid: "HomeNet",
      signal: 72,
      band: "5 GHz",
      rateMbps: 866,
      ipv4: "192.168.1.24",
      ipv6: "2001:db8::24",
      gateway: "192.168.1.1",
      dns: ["192.168.1.1"],
      vpn: null,
      metered: false,
    },
    check: {
      at: nowMs - 12_000,
      link: true,
      routerMs: 3.2,
      routerOk: true,
      dns: true,
      internet: true,
      internetMs: 18.4,
      portal: false,
      trace: { ip: "203.0.113.42", loc: "DE", warp: false },
      trace6: null,
    },
    run: {
      phase: "done",
      step: STEPS,
      steps: STEPS,
      error: null,
      result: {
        at: nowMs - 4 * 60_000,
        pingMs: 17.6,
        jitterMs: 2.1,
        busyMs: 46,
        downMbps: 312.4,
        upMbps: 48.2,
        bytes: 57e6,
      },
    },
    samples,
  };
}
