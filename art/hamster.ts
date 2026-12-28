import { FILMS } from "../src/core/films.ts";
import { NIGHT, PINK, WHITE } from "./inks.ts";
import type { Pen } from "./pen.ts";
import type { Drawings } from "./shared.ts";

const TAU = Math.PI * 2;
const FUR = "#e6a862";
const BELLY = "#fceace";
const SHADE = "#b27638";

/** The wheel's size, and where the hamster's feet are in it. */
const R = 15;
const FLOOR = 13.4;

/** A place on the wheel: which way from the hub, and how far. */
const from = (a: number, r: number): string =>
  `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;

/** The wheel, with spokes and rungs `apart` radians from each other, turned by `turn`. */
function wheel(pen: Pen, turn: number, apart: { spokes: number; rungs: number }): void {
  pen.on("spokes");
  pen.line(NIGHT, 1.8, "M0 0-10 17M0 0 10 17", 0.6).ink(NIGHT, 0.07).oval(0, 0, R);
  for (let a = turn; a < turn + TAU - 0.01; a += apart.spokes)
    pen.line(NIGHT, 1, `M0 0L${from(a, R)}`, 0.28);
  pen.on("rim");
  pen.line(NIGHT, 2, `M-${R} 0A${R} ${R} 0 1 1 ${R} 0A${R} ${R} 0 1 1-${R} 0`);
  for (let a = turn; a < turn + TAU - 0.01; a += apart.rungs)
    pen.line(NIGHT, 1.3, `M${from(a, R - 2.6)}L${from(a, R)}`, 0.9);
  pen.ink(NIGHT).oval(0, 0, 1.7);
}

/** A leg from its hip to where the foot is in its step, `turn` from 0 to 1. */
function leg(pen: Pen, x: number, turn: number): void {
  const foot = 3.6 * Math.sin(TAU * turn);
  const up = 2 * Math.max(0, Math.cos(TAU * turn));
  pen.line(
    SHADE,
    2,
    `M${x} ${FLOOR - 3.4}Q${(x + foot / 2).toFixed(2)} ${(FLOOR - 2.2).toFixed(2)} ${(x + foot).toFixed(2)} ${(FLOOR - 1 - up).toFixed(2)}`,
  );
}

function hamster(pen: Pen, face: "runs" | "rides" | "sleeps"): void {
  pen.ink(FUR).oval(-8.6, 7.4, 1.5, 1.1).oval(-0.4, 7.2, 8.4, 5.4, -0.06);
  pen.ink(BELLY).oval(0.6, 9.4, 6, 2.9);
  pen.ink(SHADE).oval(4.4, -0.1, 2.1, 2.2).ink(PINK).oval(4.5, 0.2, 1.1, 1.2);
  pen
    .ink(FUR)
    .oval(7, 4.4, 5, 4.6)
    .ink(BELLY)
    .oval(9, 6.2, 2.9, 2.2)
    .ink(PINK)
    .oval(11.9, 5, 1, 0.8);
  if (face === "sleeps") pen.line(SHADE, 1.1, "M7 3.6 8.4 4.4 9.8 3.6");
  else if (face === "runs") pen.ink(NIGHT).oval(8.5, 3.3, 1.2, 1.4).ink(WHITE).oval(8.8, 2.9, 0.4);
  else {
    pen.ink(WHITE).oval(8.4, 3.1, 2).oval(5.2, 2.4, 1.5);
    pen.ink(NIGHT).oval(8.8, 3, 0.8).oval(5.4, 2.4, 0.6).oval(10.2, 7.2, 1, 1.2);
  }
}

/** How bright a bulb is in each of its poses. */
const BRIGHT = [1, 0.92, 0.84, 0.74, 0.42, 0.12] as const;

export const HAMSTER = {
  "hamster-runs": (pen, t) => {
    // A film long, the wheel turns on by one spoke.
    wheel(pen, (TAU / 6) * t, { spokes: TAU / 6, rungs: TAU / 12 });
    pen.on("body");
    for (const [x, turn] of [
      [-5, 0],
      [4.6, 0.38],
      [-2.4, 0.52],
      [6.6, 0.89],
    ] as const)
      leg(pen, x, t + turn);
    pen.at(0, -0.8 * Math.abs(Math.sin(TAU * t)), () => hamster(pen, "runs"));
  },
  "hamster-rides": (pen, t) => {
    wheel(pen, TAU * t, { spokes: TAU / 3, rungs: TAU / 3 });
    pen.on("body");
    pen.at(
      0,
      0,
      () => {
        for (const d of [
          "M-5 10-8.6 12.4",
          "M-1.6 10.6-2.4 14",
          "M4 10 4.8 13.6",
          "M7.6 8 10.6 10.4",
        ])
          pen.line(SHADE, 2, d);
        hamster(pen, "rides");
      },
      TAU * t,
    );
  },
  "hamster-asleep": (pen) => {
    wheel(pen, 0, { spokes: TAU / 6, rungs: TAU / 12 });
    pen.on("body");
    pen.at(0, 1.6, () => hamster(pen, "sleeps"));
  },
  bulb: (pen, _t, pose) => {
    const b = BRIGHT[pose] ?? 1;
    pen.ink(WHITE, 0.17 * b).oval(0, 7, 11);
    pen.ink(WHITE, 0.26 * b).oval(0, 7, 7.4);
    pen.ink(WHITE, b).oval(0, 6.8, 3.5, 4.5);
  },
  "bulb-flash": (pen) => {
    pen.ink(WHITE, 0.14).oval(0, 7, 17);
    pen.ink(WHITE, 0.24).oval(0, 7, 12);
    pen.ink(WHITE, 0.4).oval(0, 7, 7.6);
    pen.ink(WHITE).oval(0, 6.8, 3.9, 4.9);
  },
} satisfies Partial<Drawings>;

/** Poses a film has to have for the drawings above. */
if (FILMS.bulb.poses !== BRIGHT.length) throw new Error("A bulb has a pose for each brightness.");
