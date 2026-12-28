// The speed bar's looks: their names, how hard each one goes, and what their
// pictures are made of. Herdr moves a picture by itself between two redraws
// (text frames, loops and glides), so what moves is worked out here ahead, as
// lists to play. src/ui/scenes.ts draws them.

import type { CountMode } from "./config.ts";
import { clamp } from "./format.ts";
import type { Level } from "./model.ts";
import { NEAR_LIMIT } from "./pace.ts";

export type SpeedStyle = "bar" | "tide" | "flight" | "fire" | "equalizer";

export interface StyleInfo {
  id: SpeedStyle;
  name: string;
  about: string;
}

const BAR: StyleInfo = {
  id: "bar",
  name: "Bar",
  about: "A plain bar. Nothing moves but its length.",
};

/** The looks, in the order Settings shows them and a click on the bar goes through them. */
export const SPEED_STYLES: readonly StyleInfo[] = [
  BAR,
  {
    id: "tide",
    name: "Tide",
    about:
      "A sea in small blocks. It rises and rolls faster with your speed. A finished request sends one big wave through.",
  },
  {
    id: "flight",
    name: "Flight",
    about: "A small plane flies to your speed over the hills. A finished request gives it a push.",
  },
  {
    id: "fire",
    name: "Fire",
    about:
      "A gas flame: blue while all is well, amber near the speed limit, red past it. A finished request makes it flare up.",
  },
  {
    id: "equalizer",
    name: "Equalizer",
    about:
      "Slim bars that dance as on a music player: green, then amber, then red. A finished request makes them all jump.",
  },
];

export function styleInfo(style: SpeedStyle): StyleInfo {
  return SPEED_STYLES.find((s) => s.id === style) ?? BAR;
}

/** The look a click goes to: the next one in the list, and after the last the first. */
export function nextStyle(style: SpeedStyle): SpeedStyle {
  const at = SPEED_STYLES.findIndex((s) => s.id === style);
  return (SPEED_STYLES[(at + 1) % SPEED_STYLES.length] ?? BAR).id;
}

// ---- how hard a picture goes ------------------------------------------------

/** At the speed limit a picture is at 1; past it, it goes a little further. */
const MOST = 1.25;

/** 0 to 1.25: the speed against the speed limit, or against the scale while there's no limit. */
export function energyOf(t: {
  perMin: number | null;
  limitPerMin: number | null;
  fraction: number;
}): number {
  if (t.perMin === null || t.perMin <= 0) return 0;
  if (t.limitPerMin === null) return clamp(t.fraction, 0, MOST);
  return t.limitPerMin > 0 ? Math.min(MOST, t.perMin / t.limitPerMin) : MOST;
}

/** Calm, brisk or fast: a list of frames plays at one speed, so motion has three. */
export type Pace = 0 | 1 | 2;

const BRISK = 0.4;
/** Fast and amber come together. */
const FAST = NEAR_LIMIT;
/** How far under its step the speed has to fall, so one that hovers there doesn't go back and forth. */
const SLACK = 0.04;

export function paceOf(energy: number, was: Pace | null): Pace {
  if (energy >= (was === 2 ? FAST - SLACK : FAST)) return 2;
  if (energy >= (was !== null && was > 0 ? BRISK - SLACK : BRISK)) return 1;
  return 0;
}

// ---- finished requests ------------------------------------------------------

/** A request to Claude that finished. Cockpit reads its tokens then, all at once. */
export interface FinishedRequest {
  /** Milliseconds since the epoch. */
  t: number;
  tokens: number;
}

/** How long a finished request counts as recent: what the Heartbeat look shows, and a scene remembers. */
export const RECENT_MS = 60_000;

/** The powers of ten that make the smallest and the biggest accent, by what counts as speed. */
const SIZES: Record<CountMode, readonly [number, number]> = {
  new: [0.8, 5],
  all: [3.3, 6],
  output: [0.8, 4.2],
};

/** How big a request shows, 0.25 to 1: each ten times the tokens is a step up. */
export function requestSize(tokens: number, count: CountMode): number {
  const [least, most] = SIZES[count];
  return clamp((Math.log10(Math.max(1, tokens)) - least) / (most - least), 0.25, 1);
}

// ---- what a picture remembers -----------------------------------------------

/** What a layer of a picture shows. */
export interface SceneLook {
  pace: Pace;
  level: Level;
  /** Off, the picture stands still. */
  moves: boolean;
}

/** A finished request, as a picture shows it: one big wave, a flare, a jump. */
export interface Accent {
  /** When its request finished, which tells it from the others. */
  id: number;
  /** 0.25 to 1. */
  size: number;
  /** When it began, ms. */
  since: number;
  /** In its first moment (see `holdMs`): where it starts, or at its strongest. */
  first: boolean;
}

/** Looks an accent travels through. In the others it's a kick, which needs a moment to get there. */
const PASSING: ReadonlySet<SpeedStyle> = new Set<SpeedStyle>(["tide"]);

/**
 * How long an accent's first moment lasts, ms. Herdr glides from what was drawn
 * before: something that travels is drawn where it starts, and then goes; a
 * kick glides to its strongest, and then back.
 */
export function holdMs(style: SpeedStyle): number {
  return PASSING.has(style) ? 40 : 170;
}

export interface SceneState {
  /** A change of pace or color fades from one layer to the other. */
  layers: readonly [SceneLook | null, SceneLook | null];
  front: 0 | 1;
  /** Oldest first. */
  accents: readonly Accent[];
}

/** How long one layer takes to fade into the other. */
export const FADE_MS = 450;
/** An accent is over after this long. */
const ACCENT_MS = 2600;
/** A request that finished longer ago than this gets no accent: it was only read late. */
const LATE_MS = 30_000;

/** Between two redraws: which layer is in front, and the accents on their way. One per open panel. */
export class SceneMemory {
  private readonly layers: [SceneLook | null, SceneLook | null] = [null, null];
  private front: 0 | 1 = 0;
  private turnedAt = 0;
  private accents: Accent[] = [];
  /** The recent requests at the last look; null before the first. */
  private known: ReadonlySet<number> | null = null;

  /** Looks for requests that finished since the last look: together they start one accent. */
  see(recent: readonly FinishedRequest[], count: CountMode, now: number): boolean {
    const known = this.known;
    this.known = new Set(recent.map((r) => r.t));
    if (known === null) return false;
    const fresh = recent.filter((r) => !known.has(r.t) && now - r.t < LATE_MS);
    if (fresh.length === 0) return false;
    this.accents.push({
      id: Math.max(...fresh.map((r) => r.t)),
      size: requestSize(
        fresh.reduce((sum, r) => sum + r.tokens, 0),
        count,
      ),
      since: now,
      first: true,
    });
    return true;
  }

  /** The new accents' first moment is over. */
  start(): void {
    this.accents = this.accents.map((a) => ({ ...a, first: false }));
  }

  /** What to draw now. */
  show(energy: number, level: Level, moves: boolean, now: number): SceneState {
    const was = this.layers[this.front];
    const next: SceneLook = { pace: paceOf(energy, was?.pace ?? null), level, moves };
    if (was === null) {
      this.layers[this.front] = next;
    } else if (was.pace !== next.pace || was.level !== level || was.moves !== moves) {
      this.front = this.front === 0 ? 1 : 0;
      this.layers[this.front] = next;
      this.turnedAt = now;
    } else if (now - this.turnedAt > FADE_MS) {
      this.layers[this.front === 0 ? 1 : 0] = null;
    }
    this.accents = moves ? this.accents.filter((a) => now - a.since < ACCENT_MS) : [];
    return { layers: [...this.layers], front: this.front, accents: this.accents };
  }
}

/** One layer and no accents: for a picture that only shows what a look is like. */
export function sampleState(moves: boolean): SceneState {
  return { layers: [{ pace: 1, level: "ok", moves }, null], front: 0, accents: [] };
}

// ---- pictures made of blocks ------------------------------------------------

/** An eighth of a line to a whole one, from Geist Mono, which Herdr brings along. */
const BLOCKS = "▁▂▃▄▅▆▇█";

function block(level: number): string {
  return level <= 0 ? " " : (BLOCKS[Math.min(8, level) - 1] ?? " ");
}

/** Two lines of blocks on top of each other, 16 steps high: a string a frame for each. */
export interface BlockFrames {
  low: string[];
  high: string[];
  /** The upper line again, only where it's white with foam. */
  foam: string[];
}

function pushLevels(out: BlockFrames, levels: readonly number[]): void {
  out.low.push(levels.map(block).join(""));
  out.high.push(levels.map((l) => block(l - 8)).join(""));
  out.foam.push(levels.map((l) => (l >= 10 ? block(l - 8) : " ")).join(""));
}

const TAU = Math.PI * 2;

/** A ring of levels that rolls to the left, a column every `every` frames, seen `columns` wide. */
function roll(ring: readonly number[], every: number, columns: number): string[] {
  return Array.from({ length: ring.length * every }, (_, k) => {
    const from = Math.floor(k / every);
    return Array.from({ length: columns }, (__, x) =>
      block(ring[(x + from) % ring.length] ?? 0),
    ).join("");
  });
}

// ---- Tide -------------------------------------------------------------------

/** How long each of the sea's frames shows, and how many make a round. */
export const SEA_MS = 66;
const SEA_FRAMES = 120;
/** How many swells pass in a round at each pace. */
const SEA_LAPS = [2, 3, 5] as const;
/** The energy each pace's sea is made for; the picture glides up and down for what's between. */
const SEA_ENERGY = [0.2, 0.62, 1] as const;

/** The sea's middle, in steps of a block. */
function seaMiddle(energy: number): number {
  return 4.4 + 4.6 * energy;
}

/** How far to raise a pace's sea for `energy`, in steps of a block. */
export function seaLift(energy: number, pace: Pace): number {
  return seaMiddle(energy) - seaMiddle(SEA_ENERGY[pace]);
}

/** The sea's surface above its middle at a column, `t` of the way through a round. */
function swell(column: number, t: number, laps: number): number {
  const u = column / 51;
  return (
    0.95 * Math.sin(TAU * (u * 1.4 - t * laps)) +
    0.5 * Math.sin(TAU * (u * 3.2 - t * laps * 2) + 1.3) +
    0.35 * Math.sin(TAU * (u * 0.9 + t * laps) + 0.4)
  );
}

function rollingSea(columns: number, laps: number, middle: number, height: number): BlockFrames {
  const out: BlockFrames = { low: [], high: [], foam: [] };
  for (let k = 0; k < SEA_FRAMES; k++) {
    const levels = Array.from({ length: columns }, (_, x) =>
      clamp(Math.round(middle + height * swell(x, k / SEA_FRAMES, laps)), 1, 16),
    );
    pushLevels(out, levels);
  }
  return out;
}

const seas = new Map<string, BlockFrames>();

/** The sea at a pace, `columns` wide; or "rest", the low one beyond the speed. */
export function seaFrames(columns: number, pace: Pace | "rest"): BlockFrames {
  const key = `${columns} ${pace}`;
  let sea = seas.get(key);
  if (sea === undefined) {
    const energy = pace === "rest" ? 0 : SEA_ENERGY[pace];
    sea =
      pace === "rest"
        ? rollingSea(columns, SEA_LAPS[0], 2.4, 0.6)
        : rollingSea(columns, SEA_LAPS[pace], seaMiddle(energy), 1 + 2 * energy);
    seas.set(key, sea);
  }
  return sea;
}

/** How many columns the big wave takes. */
export const CREST_COLUMNS = 17;

/**
 * The big wave a finished request sends through: one still picture that travels
 * over the sea. Its sides go down under the surface, so no edge shows.
 */
export function seaCrest(size: number, pace: Pace): BlockFrames {
  const out: BlockFrames = { low: [], high: [], foam: [] };
  const foot = seaMiddle(SEA_ENERGY[pace]) - 5;
  const rise = 5 + 9 * size;
  const mid = (CREST_COLUMNS - 1) / 2;
  const levels = Array.from({ length: CREST_COLUMNS }, (_, x) =>
    clamp(Math.round(foot + rise * Math.exp(-(((x - mid) / 4.2) ** 2))), 0, 16),
  );
  pushLevels(out, levels);
  return out;
}

// ---- Flight -----------------------------------------------------------------

/** How long each of the landscape's frames shows, at each pace. */
export const FLIGHT_MS = [185, 93, 55] as const;

/** Columns until the landscape comes round again. */
const LAND = 60;

/** Three lines that roll by, the nearer the faster. */
export interface Landscape {
  near: string[];
  far: string[];
  clouds: string[];
}

const hills = (height: (angle: number) => number): number[] =>
  Array.from({ length: LAND }, (_, i) => clamp(Math.round(height((TAU * i) / LAND)), 0, 8));

const NEAR = hills((a) => 2.4 + 1.5 * Math.sin(3 * a) + Math.sin(7 * a + 1));
const FAR = hills((a) => 4.8 + 1.8 * Math.sin(2 * a + 1) + 1.2 * Math.sin(5 * a));
const CLOUD = [0, 0, 2, 3, 4, 3, 2] as const;
const CLOUDS = Array.from({ length: LAND }, (_, i) => CLOUD[i % 23] ?? 0);

const lands = new Map<number, Landscape>();

/** What the plane flies over, `columns` wide. */
export function landscape(columns: number): Landscape {
  let land = lands.get(columns);
  if (land === undefined) {
    land = {
      near: roll(NEAR, 1, columns),
      far: roll(FAR, 2, columns),
      clouds: roll(CLOUDS, 3, columns),
    };
    lands.set(columns, land);
  }
  return land;
}

// ---- Fire -------------------------------------------------------------------

/** How each flame (and each bar) dances: its period in ms, and how high it gets, 0–1. The same ones each time. */
const DANCE: readonly { period: number; reach: number }[] = (() => {
  let seed = 11;
  const random = () => {
    seed = (seed * 16_807) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
  return Array.from({ length: 120 }, () => ({
    period: Math.round(450 + 900 * random()),
    reach: 0.35 + 0.65 * random(),
  }));
})();

/** The three rows of flames, the tallest at the back; px in a picture of the full height. */
const FLAME_ROWS = [
  { size: 1, offset: 0, width: 24 },
  { size: 0.7, offset: 6.3, width: 19 },
  { size: 0.42, offset: 2.5, width: 14 },
] as const;

/** From one flame to the next in a row, and from one burner hole to the next. */
export const FLAME_STEP = 12.6;

/** How high the flames get at most at each pace, parts of the picture's height. */
const FLAMES_TO = [0.64, 0.91, 1] as const;

export interface Flame {
  /** Its middle. */
  x: number;
  width: number;
  /** Where it flickers between, parts of the picture's height. */
  low: number;
  high: number;
  period: number;
}

/** A row of flames over `width` px: 0 at the back, 2 in front. */
export function flames(row: 0 | 1 | 2, width: number, pace: Pace): Flame[] {
  const { size, offset, width: wide } = FLAME_ROWS[row];
  const out: Flame[] = [];
  for (let i = 0; i * FLAME_STEP + offset < width + wide / 2; i++) {
    const { period, reach } = DANCE[(i + row * 37) % DANCE.length] ?? { period: 900, reach: 0.7 };
    const high = size * FLAMES_TO[pace] * (0.5 + 0.5 * reach);
    out.push({
      x: i * FLAME_STEP + offset,
      width: wide,
      low: 0.45 * high,
      high,
      period: Math.round(1.1 * period),
    });
  }
  return out;
}

/**
 * How far a flame is sunk into the burner, parts of the picture's height: less
 * speed than its pace has at most, the last ones before the speed (`room` px
 * away), and all of it beyond.
 */
export function flameSink(flame: Flame, room: number, energy: number, pace: Pace): number {
  if (room <= 0) return 1;
  const less = Math.max(0, FLAMES_TO[pace] - (0.4 + 0.6 * Math.min(1, energy)));
  const edge = 0.38 * (1 - clamp(room / 30, 0, 1));
  return (0.7 * (less / FLAMES_TO[pace]) + edge) * flame.high;
}

/** Sparks a finished request of this size sends up. */
export function sparksOf(size: number): number {
  return clamp(Math.ceil(9 * (size + 0.3)), 3, 9);
}

// ---- Equalizer --------------------------------------------------------------

/** A dancing bar's width, and from one bar to the next; px in a picture 36 px high. */
const SLIM = { width: 5, step: 8, rest: 3 } as const;

/** How high the bars get at each pace, parts of the room there is. */
const BARS_TO = [0.48, 0.74, 1] as const;

export interface DancingBar {
  /** Its left edge, and its width. */
  x: number;
  width: number;
  /** Where its middle is on the scale, 0–1. */
  at: number;
  /** Its height at rest, where it dances between, and how high it can jump. */
  rest: number;
  low: number;
  high: number;
  jump: number;
  period: number;
}

/** The bars in a picture of this size, in px, as many as fit, in the middle of it. */
export function dancingBars(width: number, height: number, pace: Pace): DancingBar[] {
  const z = height / 36;
  const step = SLIM.step * z;
  const count = Math.floor((width + step - SLIM.width * z) / step);
  const from = (width - (count * step - (step - SLIM.width * z))) / 2;
  const rest = SLIM.rest * z;
  const room = height - 5 * z;
  return Array.from({ length: count }, (_, i) => {
    const { period, reach } = DANCE[i % DANCE.length] ?? { period: 900, reach: 0.7 };
    const x = from + i * step;
    const high = room * BARS_TO[pace] * reach;
    return {
      x,
      width: SLIM.width * z,
      at: (x + (SLIM.width * z) / 2) / width,
      rest,
      low: rest + 0.2 * high,
      high: rest + high,
      jump: room * (0.8 + 0.2 * reach),
      period,
    };
  });
}
