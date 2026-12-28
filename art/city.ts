import { EVENINGS, HOUSES, PANE, panesOf } from "../src/core/looks.ts";
import { NIGHT, SUN, WHITE } from "./inks.ts";
import { chance, mix, type Pen } from "./pen.ts";
import type { Drawings } from "./shared.ts";

const TAU = Math.PI * 2;

/** The windows of a house that are lit on one of its evenings: most of them, and always nearly the same ones. */
function evening(pen: Pen, kind: number, nth: number): void {
  const house = HOUSES[kind];
  if (house === undefined) return;
  pen.ink(WHITE);
  for (const [i, { x, y }] of panesOf(house).entries()) {
    const seed = kind * 40 + i;
    const changes = chance(seed, 7) < 0.3;
    const lit = changes ? chance(seed, 11 + nth) < 0.6 : chance(seed, 3) < 0.93;
    if (lit) pen.box(x, y, PANE.width, PANE.height);
  }
}

/** It waddles, on the spot, with its feet at 0, 0. */
function monster(pen: Pen, t: number): void {
  const s = Math.sin(TAU * t);
  pen.at(
    0,
    -1.2 * Math.abs(s),
    () => {
      pen.on("skin");
      for (const [x, y, turn] of [
        [-15, -6, -1],
        [-11.4, -12, -0.9],
        [-7.6, -18.4, -0.7],
        [-2.4, -24, -0.5],
      ] as const)
        pen.at(x, y, () => pen.ink(WHITE, 0.62).shape("M-3 1.4 0-5 3 1.4Z"), turn);
      pen
        .ink(WHITE)
        .shape(
          "M-29 0C-20-.6-15-4-12.4-10-11-17-6.6-21.4-1.6-23.6-.8-29 4-32.4 9.4-31.4L17.6-28.6 18-25.6 11.4-23.8C10.2-21.4 10.4-18.6 10.8-15.6L15.4-14.6 14.6-12.4 9.6-13C10.4-8.6 9.6-6 9-3.6L12 0H1.4L.4-4.4H-3L-1.6 0H-12.4L-10.4-4C-16-1-22 0-29 0Z",
        );
      pen.on("face");
      pen
        .ink(mix("#f0705f", SUN, 0.62))
        .shape("M-2.6-19C1.4-20.6 5.4-20.6 9-19.4 9.4-13 9-8 6.6-4.6L-1-4.6C-4-9-4.4-14-2.6-19Z");
      pen.line(
        "#c06a52",
        0.8,
        "M-2.4-14.6C1-15.6 5-15.6 8.8-14.8M-2.6-10.4C1-11.4 5-11.4 8.4-10.6",
        0.6,
      );
      pen.ink(SUN).oval(9, -28, 1.6).ink(NIGHT).oval(9.5, -27.9, 0.8);
      pen.line("#6e2422", 1, "M17.4-26.6 11.6-26");
      pen.ink(WHITE).shape("M16.6-26.5 16-24.7 15.2-26.3ZM14.2-26.2 13.6-24.4 12.8-26Z");
    },
    0.05 * s,
  );
}

export const CITY = {
  windows: (pen, _t, pose) => evening(pen, Math.floor(pose / EVENINGS), pose % EVENINGS),
  moon: (pen) => {
    pen.shape("M1.6-5.3A5.4 5.4 0 1 0 5.2 2.4 4.9 4.9 0 0 1 1.6-5.3Z");
  },
  burst: (pen) => {
    pen.ink(WHITE, 0.16).oval(0, 0, 21, 17).ink(WHITE, 0.14).oval(0, 0, 13, 10.5);
    for (let i = 0; i < 22; i++) {
      const outer = i < 11;
      const way = (i * TAU) / 11 + (outer ? 0 : 0.28);
      const [from, to] = outer ? [0.66, 1] : [0.3, 0.56];
      const at = (r: number) =>
        `${(21.6 * r * Math.cos(way)).toFixed(1)} ${(17 * r * Math.sin(way)).toFixed(1)}`;
      pen.line(WHITE, outer ? 1.7 : 1.4, `M${at(from)}L${at(to)}`, outer ? 1 : 0.75);
    }
  },
  monster,
} satisfies Partial<Drawings>;
