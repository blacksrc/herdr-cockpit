// The sample, alive: demo mode's own made-up numbers, at a speed that goes up
// and down by itself or that the visitor picks, with the visitor's settings.

import { files, layoutFile } from "herdr";
import { DEFAULT_CONFIG, serializeConfig } from "../src/core/config.ts";
import { planConnect, tapPathExpr } from "../src/core/connect.ts";
import { demoConfig, demoInput, demoRequests } from "../src/core/demo.ts";
import { buildModel } from "../src/core/model.ts";
import { sideWidth } from "../src/core/place.ts";
import { RECENT_MS, type FinishedRequest } from "../src/core/scenes.ts";
import { addSide, addStrip } from "../src/core/setup.ts";
import { paths } from "../src/host/env.ts";
import { hub } from "../src/host/hub.ts";
import { net } from "../src/host/net.ts";
import { updater } from "../src/host/update.ts";

type Point = readonly [seconds: number, perMin: number];
/** The speed's round trip: from calm to past the speed limit, and back. */
const FIRST: Point = [0, 3400];
const LAST: Point = [78, 3400];
const ROUND: readonly Point[] = [
  FIRST,
  [9, 4200],
  [20, 7300],
  [31, 11_800],
  [43, 15_100],
  [54, 9600],
  [66, 5200],
  LAST,
];
const born = Date.now();

let picked: number | null = null;
/** The speed the visitor picked, or null to let it go up and down. */
export function pick(perMin: number | null): void {
  picked = perMin;
  hub.publish();
}

/** Tokens per minute, now. */
export function speed(now = Date.now()): number {
  if (picked !== null) return picked;
  const at = ((now - born) / 1000) % LAST[0];
  const next = Math.max(
    1,
    ROUND.findIndex(([t]) => t > at),
  );
  const [t0, v0] = ROUND[next - 1] ?? FIRST;
  const [t1, v1] = ROUND[next] ?? LAST;
  const x = (at - t0) / (t1 - t0);
  return Math.round((v0 + (v1 - v0) * x * x * (3 - 2 * x)) / 100) * 100;
}

/** The last minute's finished requests: more of them, and bigger ones, the faster it goes. */
let requests: FinishedRequest[] = demoRequests(born).filter((_, i) => i % 3 === 0);
function work(): void {
  const now = Date.now();
  const perMin = speed(now);
  requests = requests.filter((r) => r.t > now - RECENT_MS);
  if (Math.random() < Math.min(0.5, perMin / 45_000))
    requests.push({ t: now, tokens: Math.round((0.2 + Math.random() ** 3 * 2.2) * perMin) });
}

/** Demo mode's agents, two of them working at the speed of now. */
function model() {
  const input = demoInput(Date.now() / 1000);
  const perMin = speed();
  for (const [i, share] of [0.65, 0.35].entries()) {
    const agent = input.agents[i];
    if (agent?.activity) agent.activity.perMin = agent.activity.ratePerMin = perMin * share;
    if (agent && perMin === 0) agent.status = "idle";
  }
  // The last 30 minutes don't go up and down with it; a picked speed is taken for theirs too.
  const recentPerMin = picked === null ? input.speed.recentPerMin : picked * 0.82;
  return buildModel({
    ...input,
    config: hub.config,
    speed: { ...input.speed, perMin, recentPerMin, moves: perMin > 0 },
  });
}

/** Puts the sample in Cockpit's place of facts. `width` is the drawn window's. */
export function begin(version: string, width: number): void {
  // The computer it runs on: demo mode's settings, and Claude Code connected.
  const p = paths();
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const start = { ...demoConfig(), animation: still ? "off" : DEFAULT_CONFIG.animation } as const;
  files.set(p.configFile, serializeConfig(start));
  const claude =
    '{\n  "statusLine": { "type": "command", "command": "~/.claude/statusline.sh" }\n}\n';
  const connected = planConnect(claude, tapPathExpr(p.home, p.tapScript));
  if (connected.ok) files.set(`${p.home}/.claude/settings.json`, connected.text);
  // And Cockpit in the layout, put there by its own "Add to status bar".
  const terminals = { id: "main", type: "block", content: { tab: "active" } };
  const status = { id: "status", type: "block", content: { mod: "workspace-status" } };
  const bare = { id: "root", type: "column", children: [terminals, status] };
  const placed = addStrip(bare, "cockpit")?.tree;
  files.set(layoutFile, JSON.stringify(addSide(placed, "cockpit", sideWidth(width))));

  hub.demo = true;
  // Demo mode shows its own settings; here the visitor's changes show too.
  hub.shownConfig = () => hub.config;
  hub.requests = () => requests;
  hub.model = model;
  // Nothing asks the internet: no pings, no look for updates.
  net.tick = () => {};
  updater.tick = () => {};
  updater["info"] = { ...updater["info"], version, status: "current", checkedAt: Date.now() };
  setInterval(() => {
    work();
    hub.publish();
  }, 1000);
}
