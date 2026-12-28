import { CLOUDS, MEADOW, NODS, RAIN } from "../src/core/looks.ts";
import { NIGHT, PALE, PINK, WHITE } from "./inks.ts";
import { chance, soft, through, type Ink, type Pen } from "./pen.ts";
import type { Drawings } from "./shared.ts";

const TAU = Math.PI * 2;

// ---- The sky ----------------------------------------------------------------

function cloud(pen: Pen, y: number): void {
  pen
    .oval(-9.4, y, 6, 4.6)
    .oval(-2.6, y - 3.6, 7.2, 6.4)
    .oval(6.2, y - 1.8, 6.2, 5.4)
    .oval(12, y + 0.8, 4.6, 3.8)
    .box(-14, y - 0.4, 29, 5, 2.5);
}

/** Draws every cloud of a round, and once more those that reach over its ends. */
function clouds(pen: Pen, draw: () => void): void {
  const count = CLOUDS / 32;
  for (let i = -1; i <= count; i++) {
    const kind = (i + count) % count;
    const x = 32 * i + 16 + 9 * (chance(kind, 1) - 0.5);
    pen.at(x, 9.6 + 1.6 * (chance(kind, 2) - 0.5), draw, 0, 0.9 + 0.3 * chance(kind, 3));
  }
}

/** A drop falls to the ground in this part of its time, and splashes in the rest. */
const FALLS = 0.86;
const DROPS = 11;

const n = (v: number): string => v.toFixed(2);
/** How high the meadow is. */
const hill = (x: number): number => 33 - 1.1 * Math.sin((TAU * x) / MEADOW);

/** The rings of the tornado, from the clouds down to the ground. */
const RINGS = 13;
function ring(i: number, t: number): { x: number; y: number; r: number } {
  const r = 25 * (1 - i / RINGS) ** 1.3 + 3.4;
  return { x: 2.8 * Math.sin(TAU * t + 0.75 * i) + 0.8 * i - 5, y: 3 + 2.5 * i, r };
}

// ---- The cow ----------------------------------------------------------------

const SPOTS: Ink = "#3a363c";
const EDGE: Ink = "#77717e";
const HORN: Ink = "#dcc99c";

/** Its head, with 0, 0 where it's on its neck. */
function head(pen: Pen, eye: "open" | "closed" | "scared"): void {
  pen.line(HORN, 1.1, "M1.6-3L1.2-4.9").ink(SPOTS).oval(0.4, -2.7, 1.8, 0.95, -0.5);
  pen.edged(EDGE, 0.3, () => pen.ink(WHITE).box(-0.6, -3, 6, 5.4, 2));
  pen.ink(PINK).oval(5.2, 1, 1.9, 1.7);
  if (eye === "closed") pen.line(NIGHT, 0.7, "M1.8-.9Q2.6-.2 3.4-.9");
  else pen.ink(NIGHT).oval(2.6, -1, eye === "scared" ? 1.25 : 0.8);
  if (eye === "scared") pen.ink(WHITE).oval(3, -1.4, 0.5).ink(SPOTS).oval(5.6, 1.7, 0.8, 0.6);
}

/** Its body, `y` px lower than it stands. */
function body(pen: Pen, y = 0): void {
  pen.edged(EDGE, 0.3, () => pen.ink(WHITE).box(-8.4, y - 11.6, 16.4, 7.4, 3));
  pen
    .ink(SPOTS)
    .oval(-4.4, y - 9.4, 2.7, 2.1)
    .oval(3, y - 10.4, 2.3, 1.2)
    .oval(1.6, y - 6, 1.6, 1.3);
}

/** A leg from its hip, `lean` px forward at its hoof. */
function limb(pen: Pen, x: number, lean = 0): void {
  const hoof = x + lean;
  pen.edged(EDGE, 0.3, () => pen.line(PALE, 1.8, `M${x} -5L${hoof} -1.2`));
  pen.line(SPOTS, 1.9, `M${hoof - 0.1 * lean} -1.1L${hoof} -.9`);
}

export const STORM = {
  clouds: (pen) => {
    pen.on("shade");
    pen.ink(NIGHT);
    clouds(pen, () => cloud(pen, 1.6));
    pen.on("cloud");
    pen.ink(NIGHT);
    clouds(pen, () => cloud(pen, 0));
    pen.on("light");
    pen.ink(WHITE, 0.2);
    clouds(pen, () => pen.oval(-3.2, -5.6, 5, 3.4).oval(6, -3.8, 3.8, 2.4).oval(-10, -1.4, 3, 2));
  },
  rain: (pen, t) => {
    for (let i = 0; i < DROPS; i++) {
      const q = (t + chance(i, 3)) % 1;
      const long = 5 + 2.4 * chance(i, 4);
      const from = (RAIN * (i + chance(i, 1))) / DROPS;
      const down = Math.min(1, q / FALLS);
      const [x, y] = [from - 9 * down, 6 + (27.4 - long) * down];
      // What leaves a round on one side comes into the next one on the other.
      for (const at of [x, x + RAIN]) {
        if (q < FALLS)
          pen.line(
            WHITE,
            1.1,
            `M${at.toFixed(2)} ${y.toFixed(2)}l${(-0.36 * long).toFixed(2)} ${long.toFixed(2)}`,
            0.5 + 0.4 * chance(i, 5),
          );
        else {
          const wide = 1.2 + (2.6 * (q - FALLS)) / (1 - FALLS);
          pen.ink(WHITE, 0.75).oval(at - 0.36 * long, 32.6, wide, 0.8);
        }
      }
    }
  },
  bolt: (pen, _t, pose) => {
    // Far down to one side, a little back, and so on; half of them the other way round.
    const side = pose % 2 === 0 ? 1 : -1;
    const steps = [0, 1, 2, 3, 4, 5].map((i) => {
      const wide = chance(pose + 1, i);
      return i % 2 === 0 ? [-side * (4 + 3.4 * wide), 7.2] : [side * (3 + 3 * wide), 2.1];
    });
    let [x, y] = [side * 3, 6];
    const points = [x, y];
    let fork = "";
    for (const [i, [dx = 0, dy = 0]] of steps.entries()) {
      x += dx;
      y += dy;
      points.push(x, y);
      if (i === 2)
        fork = through([x, y, x - 6 * side, y + 3.6, x - 4.4 * side, y + 5, x - 8 * side, y + 9.4]);
    }
    const all = through(points);
    pen.on("glow");
    pen.line(WHITE, 5.6, all, 0.42).line(WHITE, 3.6, fork, 0.3);
    pen.on("bolt");
    pen.line(WHITE, 1.9, all).line(WHITE, 1.1, fork);
  },
  tornado: (pen, t) => {
    const rings = Array.from({ length: RINGS + 1 }, (_, i) => ring(i, t));
    pen.on("dark");
    pen.ink(NIGHT);
    for (const { x, y, r } of rings.slice(0, RINGS)) pen.oval(x, y, r, 2.5);
    // Every other ring is a light one: what's to be seen of it, above the next.
    pen.on("light");
    pen.ink(NIGHT);
    for (const [i, { x, y, r }] of rings.entries()) {
      const next = rings[i + 1];
      if (next === undefined || i % 2 === 0) continue;
      pen.shape(
        `M${n(x - r)} ${n(y)}A${n(r)} 2.5 0 0 1 ${n(x + r)} ${n(y)}L${n(next.x + next.r)} ${n(next.y)}A${n(next.r)} 2.5 0 0 0 ${n(next.x - next.r)} ${n(next.y)}Z`,
      );
    }
    for (let i = 0; i < 7; i++) {
      const a = TAU * (t + i / 7);
      pen
        .ink(NIGHT, 0.55)
        .oval((rings[RINGS]?.x ?? 0) + 11 * Math.cos(a), 33.4 + 1.3 * Math.sin(a), 2.6, 1.7);
    }
    // Streaks and bits that go round with it, seen while they're in front.
    pen.on("streaks");
    for (const [i, { x, y, r }] of rings.slice(0, RINGS).entries()) {
      const a = TAU * ((t + i * 0.37) % 1);
      const to = a + 0.7;
      if (Math.sin(a) <= 0.05 || Math.sin(to) <= 0.05) continue;
      const at = (u: number) =>
        `${(x + r * Math.cos(u)).toFixed(2)} ${(y + 2.2 * Math.sin(u)).toFixed(2)}`;
      pen.line(WHITE, 0.9, `M${at(a)}Q${at((a + to) / 2)} ${at(to)}`, 0.5);
    }
    for (let i = 0; i < 5; i++) {
      const a = TAU * ((t + i * 0.23) % 1);
      const at = rings[2 + 2 * i];
      if (at === undefined || Math.sin(a) < 0) continue;
      pen.at(
        at.x + (at.r + 5) * Math.cos(a),
        at.y + 2 * Math.sin(a),
        () => pen.ink(i % 2 === 0 ? "#70a880" : "#b98a58").box(-1.1, -0.7, 2.2, 1.4, 0.4),
        3 * a,
      );
    }
  },

  grass: (pen, t, pose) => {
    // The first one is calm; in the others the wind goes through it.
    const wind = (late: number) =>
      pose === 0 ? 0 : -0.16 - 0.4 * soft(0.5 + 0.5 * Math.sin(TAU * ((t * 7 - 1 / 7) / 6 + late)));
    let ground = "M0 36.5";
    for (let x = 0; x <= MEADOW; x += 8) ground += `L${x} ${hill(x).toFixed(2)}`;
    pen.ink("#70a880", 0.55).shape(`${ground}V36.5Z`);
    for (let i = -1; i <= 9; i++) {
      const kind = (i + 9) % 9;
      const x = (MEADOW * (i + 0.7 * chance(kind, 1))) / 9;
      const lean = wind(x / MEADOW);
      pen.at(
        x,
        hill(x) + 0.7,
        () => pen.ink("#70a880", 0.85).shape("M-2 0-2.8-3-.8-1 0-4 .8-1 2.8-3 2 0Z"),
        lean,
        0.8 + 0.35 * chance(kind, 2),
      );
    }
  },
  cow: (pen, _t, pose) => {
    const [nod, swings] = [Math.floor(pose / 2) / (NODS - 1), pose % 2 === 1];
    for (const x of [-6, -3, 3.4, 6]) limb(pen, x);
    pen.line(PALE, 1, swings ? "M-8-10Q-11-10.4-12.2-8" : "M-8-10Q-10.4-9.2-10.2-6.2");
    pen.line(SPOTS, 1.3, swings ? "M-12.2-8L-12.4-7.4" : "M-10.2-6.2L-10.2-5.6");
    pen.ink(PINK).oval(1, -4.4, 1.9, 1.2);
    body(pen);
    pen.at(7.6 + 0.6 * nod, -10.4 + 3 * nod, () => head(pen, "open"), 1.12 * nod);
  },
  "cow-flies": (pen, t) => {
    pen.at(
      0,
      0,
      () =>
        pen.at(-1.4, 7.6, () => {
          for (const [x, lean] of [
            [-6, -2.6],
            [-3.4, -0.6],
            [3.6, 1],
            [6, 3],
          ] as const)
            limb(pen, x, lean);
          pen.line(PALE, 1, "M-8-10Q-10.6-11-11.4-13.4").line(SPOTS, 1.3, "M-11.4-13.4L-11.5-14");
          pen.ink(PINK).oval(1, -4.4, 1.9, 1.2);
          body(pen);
          pen.at(7.6, -10.4, () => head(pen, "scared"), -0.25);
        }),
      TAU * t,
    );
  },
  "cow-asleep": (pen) => {
    pen.line(PALE, 1, "M-8-6Q-10.8-5-10.4-1.6").line(SPOTS, 1.3, "M-10.4-1.6L-10-1.1");
    body(pen, 3.8);
    pen.edged(EDGE, 0.3, () =>
      pen.ink(PALE).box(-6.6, -2, 6, 1.9, 0.9).box(2.4, -2, 6.4, 1.9, 0.9),
    );
    pen.ink(SPOTS).box(-7.2, -2, 1.7, 1.9, 0.6).box(7.6, -2, 1.7, 1.9, 0.6);
    pen.at(8, -6.2, () => head(pen, "closed"), 0.3);
  },
} satisfies Partial<Drawings>;
