// The speed bar's looks: their names, how hard each one goes, and what their
// pictures are made of. Herdr moves a picture by itself between two redraws
// (text frames, loops and glides), so what moves is worked out here ahead, as
// lists to play. src/ui/scenes.ts draws them.

import type { CountMode } from "./config.ts";
import { dice } from "./dice.ts";
import { clamp } from "./format.ts";
import type { Level } from "./model.ts";
import { NEAR_LIMIT } from "./pace.ts";

export type SpeedStyle =
  | "bar"
  | "tide"
  | "flight"
  | "fire"
  | "equalizer"
  | "stars"
  | "waves"
  | "heartbeat"
  | "snake"
  | "hamster"
  | "race"
  | "city"
  | "train"
  | "aquarium"
  | "popcorn"
  | "storm";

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
  {
    id: "stars",
    name: "Stars",
    about:
      "You fly through space. The faster you go, the longer the stars stretch. A finished request sends a comet past.",
  },
  {
    id: "waves",
    name: "Waves",
    about:
      "A smooth, calm sea in soft layers that rises with your speed. A finished request sends a swell through.",
  },
  {
    id: "heartbeat",
    name: "Heartbeat",
    about:
      "A beat for every finished request of the last minute; a bigger one beats higher. It shows time instead of your speed's scale.",
  },
  {
    id: "snake",
    name: "Snake",
    about:
      "As long as your speed. A finished request is an apple, and you can watch it go down. Past the speed limit it turns into a dragon.",
  },
  {
    id: "hamster",
    name: "Hamster",
    about:
      "Its wheel powers a string of lights, up to your speed. A finished request sends a flash along it. Past the speed limit the wheel takes the hamster for a ride.",
  },
  {
    id: "race",
    name: "Race",
    about:
      "Snail, turtle, rabbit or cheetah: the faster you work, the faster the animal. It jumps for every finished request. Past the speed limit the snail is back, on a rocket.",
  },
  {
    id: "city",
    name: "City",
    about:
      "The lights go on up to your speed, and every finished request is a firework. Past the speed limit a monster walks through the streets.",
  },
  {
    id: "train",
    name: "Train",
    about:
      "More speed, more wagons. A finished request makes them hop, one after the other. Past the speed limit the engine does a wheelie.",
  },
  {
    id: "aquarium",
    name: "Aquarium",
    about:
      "More speed, more fish. A finished request drops food, and they all dash for it. Near the speed limit you see a shadow. Past it comes the shark.",
  },
  {
    id: "popcorn",
    name: "Popcorn",
    about:
      "The heap grows with your speed, and every finished request is a big pop. Near the speed limit it is caramel. Past it hot chili, and it jumps out of the pan.",
  },
  {
    id: "storm",
    name: "Storm",
    about:
      "It rains up to your speed, and a finished request is a flash of lightning. Past the speed limit a tornado comes, and the cow flies.",
  },
];

/** Not a look of its own: with it picked, the speed bar has another one every day. */
export const SURPRISE = {
  id: "surprise",
  name: "Surprise me",
  about:
    "Another moving look every day, and they all get a turn before one comes again. Can't wait? A click on the bar goes to the next one.",
} as const;

/** What can be picked: one look, or another one every day. */
export type SpeedChoice = SpeedStyle | typeof SURPRISE.id;

export function styleInfo(style: SpeedStyle): StyleInfo {
  return SPEED_STYLES.find((s) => s.id === style) ?? BAR;
}

/** The look a click goes to: the next one in the list, and after the last the first. */
export function nextStyle(style: SpeedStyle): SpeedStyle {
  const at = SPEED_STYLES.findIndex((s) => s.id === style);
  return (SPEED_STYLES[(at + 1) % SPEED_STYLES.length] ?? BAR).id;
}

/** What a surprise can be: every look that moves. */
const MOVING = SPEED_STYLES.filter((s) => s !== BAR);

/**
 * How far on in the list the next surprise is. It has no divisor in common with
 * how many there are, so all of them come before one comes again.
 */
const STRIDE = 7;

/** The surprise of a day, by its number (see `localDay` in dates.ts). */
export function surpriseOf(day: number): SpeedStyle {
  return (MOVING[(day * STRIDE) % MOVING.length] ?? BAR).id;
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

/** Who runs in the Race look: from the slowest to the fastest, and past the speed limit. */
const RUNNERS = ["snail", "turtle", "rabbit", "cheetah"] as const;
export type Runner = (typeof RUNNERS)[number] | "rocket";
/** From how much of the limit on each but the first one runs. */
const RUNS_FROM = [0.25, 0.55, NEAR_LIMIT] as const;

/** Who runs at this energy, when `was` did until now. */
export function runnerOf(energy: number, level: Level, was: Runner | null): Runner {
  if (level === "crit") return "rocket";
  const now = RUNNERS.findIndex((r) => r === was);
  const steps = RUNS_FROM.filter((from, i) => energy >= from - (now > i ? SLACK : 0)).length;
  return RUNNERS[steps] ?? "cheetah";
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
  /** Who runs; null in the looks without runners. */
  runner: Runner | null;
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
  /** How far along the scale the speed was then, so that what it shows stays where it is. */
  fraction: number;
  /** Its number among those on their way, 0 to 3. */
  slot: number;
}

/** Looks an accent gives a kick, which needs a moment to get to its strongest. In the others it travels. */
const KICKED: ReadonlySet<SpeedStyle> = new Set<SpeedStyle>(["flight", "fire", "equalizer"]);

/**
 * How long an accent's first moment lasts, ms. Herdr glides from what was drawn
 * before: something that travels is drawn where it starts, and then goes; a
 * kick glides to its strongest, and then back.
 */
export function holdMs(style: SpeedStyle): number {
  return KICKED.has(style) ? 170 : 90;
}

/** A finished request of the last minute. */
export interface Beat {
  /** How long ago it finished, ms. */
  ago: number;
  size: number;
}

export interface SceneState {
  /** A change of pace or color fades from one layer to the other. */
  layers: readonly [SceneLook | null, SceneLook | null];
  front: 0 | 1;
  /** How far along the scale the picture reaches, 0–1: to the speed, or to the one it still glides back from. */
  reach: number;
  /** Where the speed was before it last changed, as far along the scale. */
  from: number;
  /** Oldest first, like the beats. */
  accents: readonly Accent[];
  beats: readonly Beat[];
}

/** How long one layer takes to fade into the other. */
export const FADE_MS = 450;
/** A glide back from a higher speed is over after this long. */
const BACK_MS = 2600;
/** An accent is over after this long. */
const ACCENT_MS = 2600;
/** This many at a time are enough to look at, and to draw. */
const ACCENTS = 4;
/** A request that finished longer ago than this gets no accent: it was only read late. */
const LATE_MS = 30_000;

/** Between two redraws: which layer is in front, and the accents on their way. One per open panel. */
export class SceneMemory {
  private readonly layers: [SceneLook | null, SceneLook | null] = [null, null];
  private front: 0 | 1 = 0;
  private turnedAt = 0;
  private fraction = 0;
  private from = 0;
  /** Speeds the picture may still be gliding back from, and when each one ended. */
  private past: { fraction: number; at: number }[] = [];
  private accents: Accent[] = [];

  /** The requests of the last minute at the last look, and what counts of them; null before the first. */
  private seen: { recent: readonly FinishedRequest[]; count: CountMode } | null = null;

  /** Looks for requests that finished since the last look: together they start one accent. */
  see(recent: readonly FinishedRequest[], count: CountMode, now: number): boolean {
    const known = this.seen && new Set(this.seen.recent.map((r) => r.t));
    this.seen = { recent, count };
    if (known === null) return false;
    const fresh = recent.filter((r) => !known.has(r.t) && now - r.t < LATE_MS);
    if (fresh.length === 0) return false;
    // With as many on their way as there can be, the oldest gives its number to this one.
    if (this.accents.length === ACCENTS) this.accents.shift();
    const taken = new Set(this.accents.map((a) => a.slot));
    let slot = 0;
    while (taken.has(slot)) slot += 1;
    this.accents.push({
      id: Math.max(...fresh.map((r) => r.t)),
      size: requestSize(
        fresh.reduce((sum, r) => sum + r.tokens, 0),
        count,
      ),
      since: now,
      first: true,
      fraction: this.fraction,
      slot,
    });
    return true;
  }

  /** The new accents' first moment is over. */
  start(): void {
    this.accents = this.accents.map((a) => ({ ...a, first: false }));
  }

  /** What to draw now in this look, at this energy, this far along the scale. */
  show(
    speed: { energy: number; fraction: number; level: Level },
    moves: boolean,
    now: number,
    style: SpeedStyle = "tide",
  ): SceneState {
    const { energy, fraction, level } = speed;
    if (fraction < this.fraction) this.past.push({ fraction: this.fraction, at: now });
    this.past = this.past.filter((s) => now - s.at <= BACK_MS);
    if (fraction !== this.fraction) this.from = this.fraction;
    this.fraction = fraction;
    const reach = Math.max(fraction, ...this.past.map((s) => s.fraction));
    const was = this.layers[this.front];
    const runner = style === "race" ? runnerOf(energy, level, was?.runner ?? null) : null;
    const next: SceneLook = { pace: paceOf(energy, was?.pace ?? null), level, moves, runner };
    if (was === null || (was.runner === null) !== (runner === null)) {
      // There's nothing to fade from: it's the first one, or another look.
      this.layers[this.front] = next;
      this.layers[this.front === 0 ? 1 : 0] = null;
    } else if (
      was.pace !== next.pace ||
      was.level !== level ||
      was.moves !== moves ||
      was.runner !== runner
    ) {
      this.front = this.front === 0 ? 1 : 0;
      this.layers[this.front] = next;
      this.turnedAt = now;
    } else if (now - this.turnedAt > FADE_MS) {
      this.layers[this.front === 0 ? 1 : 0] = null;
    }
    this.accents = moves ? this.accents.filter((a) => now - a.since < ACCENT_MS) : [];
    for (const a of this.accents) if (a.first) a.fraction = fraction;
    const { front, from, accents, seen } = this;
    const beats = seen === null ? [] : beatsOf(seen.recent, seen.count, now);
    return { layers: [...this.layers], front, reach, from, accents, beats };
  }
}

/** One layer and no accents: for a picture that only shows what a look is like. */
export function sampleState(moves: boolean): SceneState {
  const beats = [51, 40, 28, 17, 7].map((s, i) => ({ ago: s * 1000, size: 0.4 + 0.15 * (i % 4) }));
  return {
    layers: [{ pace: 1, level: "ok", moves, runner: "rabbit" }, null],
    front: 0,
    reach: 0,
    from: 0,
    accents: [],
    beats,
  };
}

/** A part of a glide: when it begins, and how long it takes, ms. */
export interface Span {
  delay: number;
  duration: number;
}

/**
 * The part of a glide that's spent between two places; null when it doesn't get
 * there. It's the spring of `follow` in src/ui/parts.ts, that never swings over:
 * after a time of `a · response / 2π`, `(1 + a) · e^-a` of the way is left.
 */
export function passing(
  places: readonly [number, number],
  { from, to, response }: { from: number; to: number; response: number },
): Span | null {
  if (from === to) return null;
  const parts = places.map((at) => (at - from) / (to - from));
  const [first, last] = [Math.min(...parts), Math.max(...parts)];
  if (last <= 0 || first >= 1) return null;
  const after = (part: number): number => {
    // The last bit of a spring takes forever.
    const left = 1 - clamp(part, 0, 0.98);
    let [low, high] = [0, 6];
    for (let i = 0; i < 12; i++) {
      const a = (low + high) / 2;
      if ((1 + a) * Math.exp(-a) > left) low = a;
      else high = a;
    }
    return Math.round((low * response) / (2 * Math.PI));
  };
  return { delay: after(first), duration: after(last) - after(first) };
}

// ---- where water ends -------------------------------------------------------

/** Water ends in a last wave, that rises out of it and runs out to nothing: so its end isn't a wall. */
export interface LastWave {
  /** Where its back begins, its crest is, and nothing's left of it. */
  from: number;
  crest: number;
  to: number;
}

/** Where on the last wave its crest is, 0 at its back to 1 at its end. */
const CREST = 0.4;

/**
 * Where the last wave of water that reaches `fraction` of `length` is, `long`
 * at most. It ends a little past the speed, where next to nothing is left of
 * it. At no speed it's gone, and at the scale's end the water fills the bar.
 */
export function lastWave(fraction: number, length: number, long: number): LastWave {
  const over = Math.min(long, 0.35 * length);
  const to = fraction <= 0 ? 0 : fraction >= 1 ? length + over : fraction * length + over / 6;
  return { from: to - over, crest: to - (1 - CREST) * over, to };
}

/** How high the last wave is, 0 to 1, `u` of the way from its back to its end. */
export function lastWaveAt(u: number): number {
  const x = clamp(u < CREST ? 1 - u / CREST : (u - CREST) / (1 - CREST), 0, 1);
  return 1 - x * x * (3 - 2 * x);
}

// ---- pictures made of blocks ------------------------------------------------

// Herdr stops a drawing that takes more than about 50 ms, so lists of frames are
// made with as little work as possible, and only once.

/** Nothing, then an eighth of a line to a whole one, from Geist Mono, which Herdr brings along. */
const BLOCKS = " ▁▂▃▄▅▆▇█";
/** The same for two lines on top of each other, 0 to 16: the lower one, the upper one, and its foam. */
const LOW = `${BLOCKS}████████`;
const HIGH = `        ${BLOCKS}`;
const FOAM = `          ${BLOCKS.slice(2)}`;

const text = (levels: readonly number[], blocks: string): string =>
  levels.map((l) => blocks.charAt(l)).join("");

/** Two lines of blocks on top of each other, 16 steps high: a string a frame for each. */
export interface BlockFrames {
  low: string[];
  high: string[];
  /** The upper line again, only where it's white with foam. */
  foam: string[];
}

const TAU = Math.PI * 2;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** A ring of levels that rolls to the left, `by` columns every `every` frames, seen `columns` wide. */
function roll(ring: readonly number[], by: number, every: number, columns: number): string[] {
  const once = text(ring, BLOCKS);
  const line = once.repeat(Math.ceil(columns / ring.length) + 1);
  const round = ring.length * every;
  return Array.from({ length: round / gcd(round, by) }, (_, k) => {
    const from = Math.floor((k * by) / every) % ring.length;
    return line.slice(from, from + columns);
  });
}

/** A ring of levels, 0 to 8, by how far round it they are. */
function ringOf(length: number, height: (angle: number) => number): number[] {
  return Array.from({ length }, (_, i) => clamp(Math.round(height((TAU * i) / length)), 0, 8));
}

/** Makes a list of frames once for each width and pace, and keeps it. */
function kept<T>(make: (columns: number, pace: Pace) => T): (columns: number, pace?: Pace) => T {
  const made = new Map<string, T>();
  return (columns, pace = 0) => {
    const key = `${columns} ${pace}`;
    let frames = made.get(key);
    if (frames === undefined) {
      frames = make(columns, pace);
      made.set(key, frames);
    }
    return frames;
  };
}

// ---- Tide -------------------------------------------------------------------

/** How long each of the sea's frames shows. */
export const SEA_MS = 66;
/** How many frames a swell takes to come round again, at each pace. */
const SEA_ROUND = [60, 40, 24] as const;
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

/**
 * Three swells on top of each other: a long one and a short, twice as fast one
 * that go right, and a low one that comes back. Each is split into what depends
 * on the column and what depends on the time, sin(a − b) = sin a · cos b − cos a · sin b,
 * so that a column of a frame takes four products and no sine.
 */
function rollingSea(columns: number, round: number, middle: number, height: number): BlockFrames {
  const [a, b, c, d]: [number[], number[], number[], number[]] = [[], [], [], []];
  for (let x = 0; x < columns; x++) {
    const u = (TAU * x) / 51;
    const [long, short, back] = [u * 1.4, u * 3.2 + 1.3, u * 0.9 + 0.4];
    a.push(height * (0.95 * Math.sin(long) + 0.35 * Math.sin(back)));
    b.push(height * (0.35 * Math.cos(back) - 0.95 * Math.cos(long)));
    c.push(height * 0.5 * Math.sin(short));
    d.push(height * -0.5 * Math.cos(short));
  }
  const out: BlockFrames = { low: [], high: [], foam: [] };
  for (let k = 0; k < round; k++) {
    const t = (TAU * k) / round;
    const [c1, s1, c2, s2] = [Math.cos(t), Math.sin(t), Math.cos(2 * t), Math.sin(2 * t)];
    let [low, high, foam] = ["", "", ""];
    for (let x = 0; x < columns; x++) {
      const at = middle + (a[x] ?? 0) * c1 + (b[x] ?? 0) * s1 + (c[x] ?? 0) * c2 + (d[x] ?? 0) * s2;
      const level = at < 1 ? 1 : at > 16 ? 16 : Math.round(at);
      low += LOW.charAt(level);
      high += HIGH.charAt(level);
      foam += FOAM.charAt(level);
    }
    out.low.push(low);
    out.high.push(high);
    out.foam.push(foam);
  }
  return out;
}

/** The sea at a pace, `columns` wide. */
export const seaFrames = kept((columns, pace) => {
  const energy = SEA_ENERGY[pace];
  return rollingSea(columns, SEA_ROUND[pace], seaMiddle(energy), 1 + 2 * energy);
});

/** Frames of columns, 0 to 16 steps high, in blocks. */
const inBlocks = (frames: readonly (readonly number[])[]): BlockFrames => ({
  low: frames.map((f) => text(f, LOW)),
  high: frames.map((f) => text(f, HIGH)),
  foam: frames.map((f) => text(f, FOAM)),
});

/** How many columns the sea's last wave takes at most. */
export const LAST_COLUMNS = 11;

/** The sea's last wave at a pace: as high as its highest waves, and it swells a little by itself. */
export const seaEnd = kept((columns, pace) => {
  const round = SEA_ROUND[pace];
  const top = seaMiddle(SEA_ENERGY[pace]) + 1.6 * (1 + 2 * SEA_ENERGY[pace]);
  const frames: number[][] = [];
  for (let k = 0; k < round; k++) {
    const t = (TAU * k) / round;
    const high = top * (1 + 0.05 * Math.cos(t));
    const at = (x: number) => high * lastWaveAt((x + 0.5 - 0.5 * Math.sin(t)) / columns);
    frames.push(Array.from({ length: columns }, (_, x) => clamp(Math.round(at(x)), 0, 16)));
  }
  return inBlocks(frames);
});

const LOW_SEA = ringOf(60, (a) => 2.4 + 0.6 * Math.sin(2 * a) + 0.4 * Math.sin(5 * a + 1.3));

/** The low sea beyond the speed, that rolls to the right like the rest of it. */
export const lowSea = kept((columns) => roll(LOW_SEA, 1, 2, columns).toReversed());

/** How many columns the big wave takes. */
export const CREST_COLUMNS = 17;

/**
 * The big wave a finished request sends through: one still picture that travels
 * over the sea. Its sides go down under the surface, so no edge shows.
 */
export function seaCrest(size: number, pace: Pace): BlockFrames {
  const foot = seaMiddle(SEA_ENERGY[pace]) - 5;
  const rise = 5 + 9 * size;
  const mid = (CREST_COLUMNS - 1) / 2;
  const levels = Array.from({ length: CREST_COLUMNS }, (_, x) =>
    clamp(Math.round(foot + rise * Math.exp(-(((x - mid) / 4.2) ** 2))), 0, 16),
  );
  return inBlocks([levels]);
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

const NEAR = ringOf(LAND, (a) => 2.4 + 1.5 * Math.sin(3 * a) + Math.sin(7 * a + 1));
const FAR = ringOf(LAND, (a) => 4.8 + 1.8 * Math.sin(2 * a + 1) + 1.2 * Math.sin(5 * a));
const CLOUD = [0, 0, 2, 3, 4, 3, 2] as const;
const CLOUDS = Array.from({ length: LAND }, (_, i) => CLOUD[i % 23] ?? 0);

/** What the plane flies over, `columns` wide. */
export const landscape = kept((columns): Landscape => ({
  near: roll(NEAR, 1, 1, columns),
  far: roll(FAR, 1, 2, columns),
  clouds: roll(CLOUDS, 1, 3, columns),
}));

// ---- Fire -------------------------------------------------------------------

/** How each flame (and each bar) dances: its period in ms, and how high it gets, 0–1. The same ones each time. */
const DANCE: readonly { period: number; reach: number }[] = (() => {
  const random = dice(11);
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
  /** Where it flickers between, parts of the picture's height, and how much of it is in the burner. */
  low: number;
  high: number;
  sunk: number;
  period: number;
}

/** A row of flames: 0 at the back, 2 in front. */
export type FlameRow = 0 | 1 | 2;

/** The `i`th flame of a row, its middle at `x`. */
function flameOf(row: FlameRow, i: number, x: number, pace: Pace): Flame {
  const { size, width } = FLAME_ROWS[row];
  const { period, reach } = DANCE[(i + row * 37) % DANCE.length] ?? { period: 900, reach: 0.7 };
  const high = size * FLAMES_TO[pace] * (0.5 + 0.5 * reach);
  return { x, width, low: 0.45 * high, high, sunk: 0, period: Math.round(1.1 * period) };
}

/** A fire's last flames in each row: they travel with its end, and get lower towards it. */
const LAST_FLAMES = 3;

/**
 * Where a fire that reaches to `width` px ends: on a flame, so that the ones
 * that travel with the end stand in line with the others.
 */
export function fireEnd(width: number): number {
  // At nothing its last flames are out of sight too.
  return width <= 0 ? -FLAME_STEP : FLAME_STEP * Math.max(1, Math.round(width / FLAME_STEP));
}

/** The flames of a row that stay where they are, in a fire that ends at `end` px. */
export function flames(row: FlameRow, end: number, pace: Pace): Flame[] {
  const { offset } = FLAME_ROWS[row];
  const count = Math.max(0, Math.round(end / FLAME_STEP) - LAST_FLAMES);
  return Array.from({ length: count }, (_, i) => flameOf(row, i, i * FLAME_STEP + offset, pace));
}

/** The flames of a row that travel with the end of the fire; `x` is from there. */
export function lastFlames(row: FlameRow, pace: Pace): Flame[] {
  const { offset, size } = FLAME_ROWS[row];
  return Array.from({ length: LAST_FLAMES }, (_, i) => {
    const x = (i - LAST_FLAMES) * FLAME_STEP + offset;
    // Dances of their own: from here on the list has tall ones for every row.
    const flame = flameOf(row, 115 + i, x, pace);
    flame.sunk = 0.42 * clamp(1 + x / 32, 0, 1) * flame.high;
    // On its way the first one passes in front of those that stay, and hides where they're cut.
    if (i === 0) {
      flame.high = size * FLAMES_TO[pace];
      flame.low = 0.7 * flame.high;
    }
    return flame;
  });
}

/** How far a whole row is sunk into the burner, parts of the picture's height: with less speed than its pace has at most. */
export function rowSink(row: FlameRow, energy: number, pace: Pace): number {
  const less = Math.max(0, FLAMES_TO[pace] - (0.4 + 0.6 * Math.min(1, energy)));
  return 0.6 * less * FLAME_ROWS[row].size;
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

// ---- Stars ------------------------------------------------------------------

/** How long each frame of the stars shows, at each pace. */
export const STAR_MS = [50, 45, 36] as const;

/** Near, in between, or far: the nearer, the brighter, faster and longer. */
export type Depth = 0 | 1 | 2;

/**
 * The rows of stars from the top down: how deep in space each is, and after how
 * many columns it comes round again. All of those divide by 12, so that few
 * frames are enough.
 */
const STAR_ROWS: readonly { depth: Depth; ring: number }[] = [
  { depth: 2, ring: 60 },
  { depth: 0, ring: 108 },
  { depth: 1, ring: 84 },
  { depth: 2, ring: 72 },
  { depth: 1, ring: 96 },
  { depth: 0, ring: 132 },
  { depth: 2, ring: 48 },
  { depth: 1, ring: 72 },
  { depth: 0, ring: 96 },
  { depth: 2, ring: 84 },
];
/** Stars in a round of a row at each depth, and how thick they are, in eighths of a line. */
const STAR_COUNT = [1, 2, 3] as const;
const STAR_THICK = [4, 2, 2] as const;
/** How long a star stretches, in columns, and how many quarters of a column it moves a frame: by pace, then depth. */
const STAR_LENGTH = [
  [4, 2, 1],
  [8, 4, 2],
  [12, 7, 3],
] as const;
const STAR_SPEED = [
  [4, 2, 1],
  [8, 4, 2],
  [12, 6, 3],
] as const;

export interface StarRow {
  depth: Depth;
  /** The row's frames: stars that fly to the left. */
  list: string[];
}

/** The rows of stars, `columns` wide. */
export const starRows = kept((columns, pace): StarRow[] => {
  const random = dice(5);
  return STAR_ROWS.map(({ depth, ring }) => {
    const cells = Array.from({ length: ring }, () => 0);
    const count = STAR_COUNT[depth];
    const share = ring / count;
    for (let i = 0; i < count; i++) {
      // Each in its own part of the ring, with room for its longest.
      const from = Math.floor(share * i + random() * (share - STAR_LENGTH[2][depth] - 2));
      for (let k = 0; k < STAR_LENGTH[pace][depth]; k++) cells[from + k] = STAR_THICK[depth];
    }
    return { depth, list: roll(cells, STAR_SPEED[pace][depth], 4, columns) };
  });
});

// ---- Waves ------------------------------------------------------------------

/** The layers from the back to the front: how far each is under the sea's middle, and its waves; px in a picture 36 px high. */
const WAVES = [
  { under: -4, height: 2.6, length: 130, sway: 46, period: 8400 },
  { under: 1, height: 2.9, length: 104, sway: 52, period: 6600 },
  { under: 6, height: 2.4, length: 82, sway: 40, period: 5200 },
] as const;

export type WaveLayer = 0 | 1 | 2;

/** How far a layer sways to each side, in px of a picture 36 px high, and how long there and back takes. */
export function waveSway(layer: WaveLayer): { sway: number; period: number } {
  return WAVES[layer];
}

/** How much higher the waves get with the pace. */
const WAVES_BY = [1.24, 1.74, 2.2] as const;

/** How high the sea stands at an energy, parts of the picture's height. */
export function seaStand(energy: number): number {
  return 0.3 + 0.3 * Math.min(1, energy);
}

/** How far above the sea's middle a layer's highest waves get, in the same px. */
export function waveTop(layer: WaveLayer, pace: Pace): number {
  const { under, height } = WAVES[layer];
  return 1.3 * height * WAVES_BY[pace] - under;
}

/**
 * A layer's surface, px under the sea's middle, at `x` px of a picture 36 px
 * high. `calm` waves are the low ones beyond the speed.
 */
export function waveAt(layer: WaveLayer, x: number, pace: Pace | "calm"): number {
  const { under, height, length } = WAVES[layer];
  const by = pace === "calm" ? 0.6 : WAVES_BY[pace];
  const a = (TAU * x) / length;
  return (
    under * (pace === "calm" ? 0.6 : 1) + height * by * (Math.sin(a) + 0.35 * Math.sin(a / 0.43))
  );
}

/** Half as wide as a swell is, in the same px. */
export const SWELL = 80;

/**
 * The surface of the swell a finished request sends through, `x` px from its
 * middle. Its sides go down under the layer's lowest trough, so no edge shows.
 */
export function swellAt(layer: WaveLayer, x: number, pace: Pace, size: number): number {
  const { under, height } = WAVES[layer];
  const foot = under + height * WAVES_BY[pace] * 1.35 + 1;
  const top = under - 4 - 10 * size;
  return foot + (top - foot) * Math.exp(-((x / 34) ** 2));
}

// ---- Heartbeat --------------------------------------------------------------

/** The line's own scale: the last minute. */
export const HEART_TICKS = ["60 s ago", "45", "30", "15", "now"] as const;

/** Requests that finish this close together, ms, are one beat. */
const ONE_BEAT_MS = 700;

function beatsOf(recent: readonly FinishedRequest[], count: CountMode, now: number): Beat[] {
  const joined: FinishedRequest[] = [];
  for (const r of recent) {
    const last = joined.at(-1);
    if (last !== undefined && r.t - last.t < ONE_BEAT_MS) last.tokens += r.tokens;
    else if (now - r.t < RECENT_MS) joined.push({ ...r });
  }
  return joined.map((r) => ({
    ago: Math.max(0, now - r.t),
    size: requestSize(r.tokens, count),
  }));
}

/** Room right of "now", for its dot; px in a picture 36 px high. */
export const HEART_EDGE = 8;

/** A beat: a small bump, the peak, a dip and a bump. How far from its middle, px, and how high. */
const BEAT = [
  [-9, 0],
  [-7, 1.6],
  [-5, 0],
  [-3, -1.5],
  [-0.6, "peak"],
  [2, "dip"],
  [3.6, 0],
  [6, 2.4],
  [8.6, 0],
] as const;

/** The heartbeat's line in a picture of this size, from left to right: 60 seconds ago to now. */
export function heartLine(
  beats: readonly Beat[],
  width: number,
  height: number,
): { line: [number, number][]; now: [number, number] } {
  const z = height / 36;
  const base = 0.7 * height;
  const end = width - HEART_EDGE * z;
  const line: [number, number][] = [[0, base]];
  const middles = beats.map((b) => end * (1 - b.ago / RECENT_MS));
  for (const [i, { size }] of beats.entries()) {
    const x = middles[i] ?? 0;
    // Two beats that would overlap share the room between them.
    const from = Math.max(0, i > 0 ? ((middles[i - 1] ?? 0) + x) / 2 : 0);
    const to = Math.min(end, (x + (middles[i + 1] ?? Infinity)) / 2);
    const peak = 0.66 * height * size;
    for (const [dx, up] of BEAT) {
      const at = x + dx * z;
      if (at <= from || at > to) continue;
      const high = up === "peak" ? peak : up === "dip" ? -0.3 * peak : up * z;
      line.push([at, base - high]);
    }
  }
  line.push([end, base]);
  return { line, now: [end, base] };
}
