// What the looks made of drawings share between the drawing (art/) and the
// picture (src/ui/looks/): where things are. Lengths are px in a picture 36 px high.

import { dice } from "./dice.ts";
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
