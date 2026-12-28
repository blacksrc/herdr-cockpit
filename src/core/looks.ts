// What the looks made of drawings share between the drawing (art/) and the
// picture (src/ui/looks/): where things are. Lengths are px in a picture 36 px high.

import { dice } from "./dice.ts";
import { clamp } from "./format.ts";
import type { Accent } from "./scenes.ts";

// ---- City -------------------------------------------------------------------

export interface House {
  width: number;
  height: number;
  roof: "flat" | "mast" | "tank";
}

/** One street of houses, that comes again until the picture is full. */
export const HOUSES: readonly House[] = [
  { width: 16, height: 12, roof: "flat" },
  { width: 12, height: 18, roof: "mast" },
  { width: 20, height: 9, roof: "tank" },
  { width: 16, height: 22, roof: "mast" },
  { width: 24, height: 14, roof: "flat" },
  { width: 12, height: 10, roof: "tank" },
  { width: 20, height: 19, roof: "flat" },
  { width: 16, height: 13, roof: "mast" },
  { width: 28, height: 8, roof: "tank" },
  { width: 12, height: 16, roof: "flat" },
  { width: 20, height: 23, roof: "mast" },
  { width: 16, height: 11, roof: "tank" },
];

/** A window's size, and how far it is from one to the next. */
export const PANE = { width: 2, height: 2.4, apart: 4 } as const;

/** Where a house's windows are, from its top left corner. */
export function panesOf({ width, height }: House): { x: number; y: number }[] {
  const panes: { x: number; y: number }[] = [];
  for (let y = 0; y < height - PANE.apart; y += PANE.apart)
    for (let x = 0; x < width - PANE.apart; x += PANE.apart) panes.push({ x: x + 3, y: y + 2.4 });
  return panes;
}

/** Which windows are lit: each house has this many evenings, and a few windows differ between two. */
export const EVENINGS = 4;

/** Where the houses of a picture this wide stand; `kind` is their place in HOUSES. */
export function street(wide: number): { x: number; kind: number }[] {
  const list: { x: number; kind: number }[] = [];
  for (let x = -5, i = 0; x < wide; i++) {
    const kind = i % HOUSES.length;
    list.push({ x, kind });
    x += (HOUSES[kind]?.width ?? 0) + 1;
  }
  return list;
}

/** One rocket of a firework: where it bursts, when it goes up, ms, and which color it has. */
export interface Rocket {
  x: number;
  y: number;
  at: number;
  color: number;
}

/** The firework for a finished request, over the lit houses: a bigger one has a rocket more. */
export function firework({ id, size }: Pick<Accent, "id" | "size">, lit: number): Rocket[] {
  const chance = dice((id % 2_147_483_000) + 1);
  chance();
  const over = Math.max(70, lit) - 34;
  const count = size > 0.7 ? 3 : 2;
  const first = chance();
  return Array.from({ length: count }, (_, i) => ({
    // Next to each other rather than on top.
    x: 18 + over * ((first + i / count + 0.12 * chance()) % 1),
    y: 9 + 4 * chance(),
    at: 220 * i,
    color: Math.floor(chance() * 5),
  }));
}

// ---- Aquarium ---------------------------------------------------------------

/** How many kinds of fish there are, and how many ways a tail can be: from one side to the other. */
export const FISH_KINDS = 5;
export const TAILS = 5;
/** The bottom of the sea comes round again after so many px. */
export const REEF = 160;

/** A tail's ways as it wags, starting `late` steps into it. */
export const wag = (late: number): number[] =>
  Array.from({ length: 8 }, (_, i) =>
    Math.round(((TAILS - 1) / 2) * (1 + Math.sin((Math.PI * (i + late)) / 4))),
  );

export interface Fish {
  x: number;
  y: number;
  size: number;
  kind: number;
  /** Tells how it swims about from how the others do. */
  late: number;
}

/** The fish in a picture this wide, from left to right: they show up one by one as the speed grows. */
export function school(wide: number): Fish[] {
  const chance = dice(11);
  return Array.from({ length: Math.max(0, Math.floor((wide - 10) / 17)) }, (_, i) => ({
    x: 12 + 17 * i + 7 * (chance() - 0.5),
    // Neighbors are never on the same line.
    y: 7 + 19 * ((0.3 + i * 0.618) % 1),
    size: 0.7 + 0.42 * chance(),
    kind: (i * 2 + (i % 7 === 3 ? 1 : 0)) % FISH_KINDS,
    late: Math.floor(chance() * 48),
  }));
}

/** What falls into the water for a finished request, and the bubbles that come up. */
export interface Crumb {
  x: number;
  /** When it starts, ms. */
  at: number;
  bubble: boolean;
  size: number;
}

export function feast({ id, size }: Pick<Accent, "id" | "size">, x: number): Crumb[] {
  const chance = dice((id % 2_147_483_000) + 1);
  chance();
  const count = 6 + Math.round(6 * size);
  const over = Math.max(30, x - 16);
  return Array.from({ length: count }, (_, i) => ({
    // One part of the water after the other, so that everyone gets something.
    x: 12 + over * ((i + chance()) / count),
    at: Math.round(420 * chance()),
    bubble: i % 3 === 2,
    size: 0.7 + 0.5 * chance(),
  }));
}

// ---- Popcorn ----------------------------------------------------------------

/** The pan's bottom, px from the top; what's in it is above, and the fire below. */
export const PAN = 29.6;
/** From one column of the heap to the next, and how high a whole one is. */
export const COLUMN = 17;
export const COLUMN_HIGH = 34;
/** So many pictures take the corn in a column through one hop; there are two columns, for neighbors. */
export const HOPS = 10;
/** So many pictures turn a piece in the air once, in each color: plain, caramel and chili. */
export const SPINS = 8;

/** How high the heap is so far behind its end, at this energy: it slopes down to it. */
export function heapAt(behind: number, energy: number): number {
  if (energy <= 0) return 0;
  const high = 5 + 12 * Math.min(1, energy);
  const slope = clamp((behind + 4) / 50, 0, 1);
  return high * slope * (2 - slope) + (slope > 0.4 ? 1.5 * Math.sin(behind / 11) : 0);
}

/** Something that flies up out of the heap: from where and how far aside, how high, for how long and when, ms. */
export interface Pop {
  /** How far behind the heap's end. */
  behind: number;
  aside: number;
  high: number;
  at: number;
  /** Half of its flight. */
  ms: number;
}

/** What a finished request throws up out of a heap this long, more for a bigger one. */
export function pops({ id, size }: Pick<Accent, "id" | "size">, long: number): Pop[] {
  const chance = dice((id % 2_147_483_000) + 1);
  chance();
  const count = 5 + Math.round(8 * size);
  const over = Math.max(20, long - 20);
  return Array.from({ length: count }, (_, i) => ({
    behind: 10 + over * ((i + chance()) / count),
    aside: 34 * (chance() - 0.5),
    high: 19 + 9 * size * chance(),
    at: Math.round(240 * chance()),
    ms: Math.round(300 + 100 * chance()),
  }));
}

// ---- Storm ------------------------------------------------------------------

/** After how many px the clouds come again, the rain, and the grass. */
export const CLOUDS = 160;
export const RAIN = 108;
export const MEADOW = 144;
/** So many different bolts of lightning there are. */
export const BOLTS = 5;
/** The cow's head goes down to the grass in so many steps, and its tail is in one of two places. */
export const NODS = 5;
/** So many pictures turn it once in the air. */
export const TUMBLES = 20;

/** A bolt of lightning: where it comes down, which one it is, and when, ms. */
export interface Bolt {
  x: number;
  kind: number;
  at: number;
}

/** The lightning for a finished request, up to `end`: one bolt after the other, more for a bigger one. */
export function lightning({ id, size }: Pick<Accent, "id" | "size">, end: number): Bolt[] {
  const chance = dice((id % 2_147_483_000) + 1);
  chance();
  const count = 1 + Math.round(2 * size);
  const first = Math.floor(BOLTS * chance());
  const over = Math.max(20, end - 34);
  return Array.from({ length: count }, (_, i) => ({
    x: 14 + over * ((((first + i) % count) + chance()) / count),
    kind: (first + i) % BOLTS,
    at: i === 0 ? 0 : Math.round(210 * i + 120 * chance()),
  }));
}
