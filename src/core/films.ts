// The pictures of the speed bar's looks that are drawn ahead: art/ draws them
// and `pnpm build` writes them to mods/cockpit/looks/, src/ui/films.ts plays them.

import {
  BOLTS,
  CLOUDS,
  COLUMN,
  COLUMN_HIGH,
  EVENINGS,
  FISH_KINDS,
  HOPS,
  HOUSES,
  MEADOW,
  NODS,
  RAIN,
  REEF,
  SPINS,
  TAILS,
  TUMBLES,
} from "./looks.ts";

/** Poses side by side in one drawing. Lengths are px in a picture 36 px high. */
export interface Film {
  /** One pose's size. */
  width: number;
  height: number;
  /** Where the drawing's own 0, 0 is in it. */
  x: number;
  y: number;
  poses: number;
  /**
   * Its files, from the back to the front: "own" ones have their own colors, and
   * a "tint" one has the color that the look gives it.
   */
  parts: Readonly<Record<string, "own" | "tint">>;
}

/** The snake's waves: how long one is, and how many poses it takes to move on by as much. */
export const SNAKE_WAVE = { length: 64, poses: 16 } as const;

/** A piece of the snake as long as a wave, and 1 px more at both ends, so that no line shows between two. */
const SNAKE = { width: 66, height: 36, x: 1, y: 0, poses: SNAKE_WAVE.poses } as const;
/** The last of them, that ends at its head. */
const NECK = { ...SNAKE, x: 65 } as const;

/** The hamster's wheel, with 0, 0 at its hub. */
const WHEEL = {
  width: 34,
  height: 36,
  x: 17,
  y: 18,
  parts: { spokes: "tint", body: "own", rim: "tint" },
} as const;

/** A column of the popcorn, a little wider than the way to the next one, with 0, 0 at its top left. */
const HEAP = {
  width: COLUMN + 11,
  height: COLUMN_HIGH + 8,
  x: 3,
  y: 8,
  poses: HOPS * 2,
  parts: { corn: "own" },
} as const;

export const FILMS = {
  "snake-body": { ...SNAKE, parts: { skin: "tint", marks: "own" } },
  "snake-neck": { ...NECK, parts: { skin: "tint", marks: "own" } },
  // Plain, two poses with its tongue out, with an open mouth, and asleep.
  "snake-head": {
    width: 34,
    height: 24,
    x: 13,
    y: 12,
    poses: 5,
    parts: { skin: "tint", face: "own" },
  },
  "snake-lump": { width: 32, height: 20, x: 16, y: 10, poses: 1, parts: { skin: "tint" } },
  "snake-asleep": {
    width: 58,
    height: 36,
    x: 0,
    y: 0,
    poses: 1,
    parts: { under: "own", skin: "tint", marks: "own" },
  },
  "dragon-back": { ...SNAKE, parts: { spikes: "tint" } },
  "dragon-neck": { ...NECK, parts: { spikes: "tint" } },
  "dragon-horns": { width: 16, height: 10, x: 9, y: 14, poses: 1, parts: { horns: "tint" } },
  "dragon-wing": {
    width: 30,
    height: 30,
    x: 21,
    y: 20,
    poses: 10,
    parts: { skin: "tint", ribs: "own" },
  },
  flame: { width: 58, height: 18, x: 3, y: 9, poses: 12, parts: { fire: "own" } },
  apple: { width: 12, height: 14, x: 6, y: 8, poses: 1, parts: { fruit: "own" } },
  "hamster-runs": { ...WHEEL, poses: 8 },
  "hamster-rides": { ...WHEEL, poses: 20 },
  "hamster-asleep": { ...WHEEL, poses: 1 },
  // From bright to almost out.
  bulb: { width: 24, height: 24, x: 12, y: 5, poses: 6, parts: { light: "tint" } },
  "bulb-flash": { width: 36, height: 36, x: 18, y: 11, poses: 1, parts: { light: "tint" } },
  // The runners, with 0, 0 on the ground at their noses.
  snail: {
    width: 36,
    height: 22,
    x: 32,
    y: 20,
    poses: 8,
    parts: { body: "own", shell: "tint", marks: "own" },
  },
  turtle: {
    width: 38,
    height: 20,
    x: 36,
    y: 18,
    poses: 10,
    parts: { body: "own", shell: "tint", marks: "own" },
  },
  rabbit: { width: 34, height: 31, x: 32, y: 29, poses: 10, parts: { body: "own" } },
  cheetah: { width: 57, height: 27, x: 55, y: 25, poses: 10, parts: { body: "own" } },
  rocket: {
    width: 84,
    height: 36,
    x: 82,
    y: 32,
    poses: 8,
    parts: { back: "own", fins: "tint", body: "own", stripes: "tint", window: "own" },
  },
  // The snail at home.
  shell: { width: 20, height: 20, x: 10, y: 18, poses: 1, parts: { shell: "tint", marks: "own" } },
  // Behind their feet, and around them when another one takes over.
  dust: { width: 44, height: 16, x: 44, y: 14, poses: 4, parts: { dust: "tint" } },
  puff: { width: 60, height: 36, x: 30, y: 18, poses: 1, parts: { smoke: "tint" } },
  stone: { width: 12, height: 8, x: 6, y: 7, poses: 1, parts: { stone: "own" } },
  // The lit windows of every house of the City look, each on some evenings.
  windows: {
    width: 29,
    height: 24,
    x: 0,
    y: 0,
    poses: HOUSES.length * EVENINGS,
    parts: { light: "tint" },
  },
  moon: { width: 14, height: 14, x: 7, y: 7, poses: 1, parts: { moon: "tint" } },
  burst: { width: 50, height: 40, x: 25, y: 20, poses: 1, parts: { sparks: "tint" } },
  monster: {
    width: 54,
    height: 38,
    x: 32,
    y: 35,
    poses: 10,
    parts: { skin: "tint", face: "own" },
  },
  // The Train look's engine with its nose at 0, 0, on the rail and up on its back wheels.
  engine: {
    width: 52,
    height: 30,
    x: 51,
    y: 28,
    poses: 8,
    parts: { skin: "tint", iron: "tint", brass: "own" },
  },
  "engine-up": {
    width: 56,
    height: 37,
    x: 55,
    y: 33,
    poses: 16,
    parts: { skin: "tint", iron: "tint", brass: "own" },
  },
  // Coal, a coach, a tank, crates and a giraffe, with 0, 0 between the wheels.
  wagon: {
    width: 38,
    height: 34,
    x: 17,
    y: 33,
    poses: 5,
    parts: { skin: "tint", iron: "tint", load: "own" },
  },
  wheels: { width: 26, height: 8, x: 13, y: 7, poses: 8, parts: { iron: "own" } },
  // From the chimney back, over the wagons.
  smoke: { width: 190, height: 26, x: 184, y: 15, poses: 4, parts: { clouds: "tint" } },
  sparks: { width: 54, height: 18, x: 52, y: 17, poses: 8, parts: { fire: "own" } },
  station: { width: 44, height: 26, x: 22, y: 24, poses: 1, parts: { house: "own" } },
  // The Aquarium look's fish: every kind with its tail's ways, and all of them again when scared.
  fish: {
    width: 20,
    height: 14,
    x: 12,
    y: 7,
    poses: FISH_KINDS * TAILS * 2,
    parts: { fish: "own" },
  },
  leader: {
    width: 26,
    height: 18,
    x: 16,
    y: 9,
    poses: TAILS * 2 + 1,
    parts: { fins: "tint", skin: "tint", marks: "own" },
  },
  shark: { width: 76, height: 34, x: 43, y: 18, poses: 8, parts: { skin: "tint", marks: "own" } },
  shadow: { width: 86, height: 34, x: 43, y: 18, poses: 8, parts: { shark: "tint" } },
  reef: { width: REEF + 2, height: 24, x: 1, y: -12, poses: 12, parts: { bottom: "own" } },
  bubbles: { width: 10, height: 36, x: 5, y: 34, poses: 8, parts: { bubbles: "tint" } },
  bubble: { width: 8, height: 8, x: 4, y: 4, poses: 1, parts: { bubble: "tint" } },
  // The Popcorn look's heap, from its top down, and what flies out of it.
  heap: HEAP,
  "heap-caramel": HEAP,
  "heap-chili": HEAP,
  corn: { width: 12, height: 12, x: 6, y: 6, poses: SPINS * 3, parts: { corn: "own" } },
  "corn-asleep": { width: 18, height: 17, x: 9, y: 9, poses: 1, parts: { corn: "own" } },
  kernels: { width: 46, height: 11, x: 2, y: 10, poses: 7, parts: { corn: "own" } },
  burner: { width: 48, height: 6, x: 0, y: 6, poses: 8, parts: { fire: "tint" } },
  // The Storm look's sky, a round of the clouds and of the rain, and what's on the ground.
  clouds: {
    width: CLOUDS + 2,
    height: 24,
    x: 1,
    y: 2,
    poses: 1,
    parts: { shade: "tint", cloud: "tint", light: "own" },
  },
  rain: { width: RAIN, height: 30, x: 0, y: -5, poses: 10, parts: { drops: "tint" } },
  bolt: { width: 44, height: 36, x: 22, y: 0, poses: BOLTS, parts: { glow: "tint", bolt: "tint" } },
  tornado: {
    width: 76,
    height: 36,
    x: 38,
    y: 0,
    poses: 14,
    parts: { dark: "tint", light: "tint", streaks: "own" },
  },
  // A calm one, and then the wind goes through it.
  grass: { width: MEADOW, height: 8, x: 0, y: -28, poses: 7, parts: { grass: "own" } },
  cow: { width: 32, height: 18, x: 14, y: 17, poses: NODS * 2, parts: { cow: "own" } },
  "cow-flies": { width: 34, height: 34, x: 17, y: 17, poses: TUMBLES, parts: { cow: "own" } },
  "cow-asleep": { width: 32, height: 16, x: 14, y: 15, poses: 1, parts: { cow: "own" } },
  zz: { width: 14, height: 14, x: 1, y: 12, poses: 1, parts: { letters: "tint" } },
} as const satisfies Record<string, Film>;

export type FilmName = keyof typeof FILMS;

/** Where Herdr finds a film's file. */
export const filmFile = (name: FilmName, part: string): string => `${name}-${part}.svg`;
