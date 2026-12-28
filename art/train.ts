import { NIGHT, PALE, SUN, WHITE } from "./inks.ts";
import { chance, hop, mix, soft, type Pen } from "./pen.ts";
import type { Drawings } from "./shared.ts";

const TAU = Math.PI * 2;
const IRON = "#424c5a";
const BRASS = "#e9bf5c";
const WOOD = "#d6aa74";

/** A wheel on the rail; `t` turns, 0–1. */
function wheel(pen: Pen, x: number, r: number, t: number): void {
  const [dx, dy] = [0.6 * r * Math.cos(TAU * t), 0.6 * r * Math.sin(TAU * t)];
  const spoke = [x - dx, -r - dy, x + dx, -r + dy].map((v) => v.toFixed(2));
  pen
    .ink(IRON)
    .oval(x, -r, r)
    .ink("#c2ccd9")
    .oval(x, -r, r * 0.62)
    .ink(IRON)
    .oval(x, -r, r * 0.28)
    .line(IRON, 0.9, `M${spoke[0]} ${spoke[1]}L${spoke[2]} ${spoke[3]}`);
}

/** The engine, with its nose at 0, 0; its wheels make one turn while `t` goes from 0 to 1. */
function engine(pen: Pen, t: number): void {
  pen.at(-38, 0, () => {
    pen.on("skin");
    pen.box(3, -17.6, 26, 10.4, 3).box(-9, -22, 13.4, 15, 1);
    pen.on("iron");
    pen
      .box(-9, -8, 40, 2.8, 1)
      .shape("M20.6-17 19.8-24.6H28L27-17Z")
      .box(18.8, -26, 10.2, 2.2, 1)
      .box(10.4, -17.6, 1.3, 10.4)
      .box(19, -17.6, 1.3, 10.4)
      .box(26.6, -18.4, 5, 12, 1.6)
      .box(-11, -24.6, 17.6, 3, 1.4);
    pen.on("brass");
    pen.ink(WHITE, 0.3).box(12.6, -16, 5.6, 1.6, 0.8).box(21, -16, 4.6, 1.6, 0.8);
    pen.ink(BRASS).shape("M11.6-17.4C11.4-21.8 18-21.8 17.8-17.4Z").box(18.8, -23.9, 10.2, 0.9);
    pen.ink(SUN).box(-6, -19, 7.6, 6, 1);
    pen.ink(BRASS).oval(31.9, -14, 2.7).ink("#fff6d2").oval(32.5, -14, 1.8);
    pen.edged(IRON, 0.4, () => pen.ink("#c2ccd9").shape("M30.6-6H33L38 0H30.6Z"));
    pen.line(IRON, 0.7, "M32.4-5 33.4 0M34.2-3.6 35.6 0");
    // The driver looks out.
    pen.ink("#8a5a3a").oval(-1.6, -14.8, 1.9).ink(IRON).box(-3.8, -17.4, 4.6, 1.5, 0.7);
    wheel(pen, 21, 3.4, 1.5 * t);
    wheel(pen, 28, 3.4, 1.5 * t);
    wheel(pen, 0, 5, t);
    wheel(pen, 11, 5, t);
    const [dx, dy] = [3 * Math.cos(TAU * t), -5 + 3 * Math.sin(TAU * t)].map((v) => v.toFixed(2));
    pen.line(PALE, 1.5, `M${dx} ${dy}h11`);
  });
}

/** What's behind the engine, with 0, 0 between its wheels: coal first, then the others in turn. */
const WAGONS: readonly ((pen: Pen) => void)[] = [
  (pen) => {
    pen.on("skin");
    pen.shape("M-14.4-15.6H14.4L13-7.2H-13Z");
    pen.on("load");
    pen
      .ink("#2b313b")
      .shape("M-12.6-15.4C-12-19.6-6-20.6-3-18.4-1-21.6 6-21.8 8-18.6 11-19.4 12.6-17.6 12.6-15.4Z")
      .ink(WHITE, 0.2)
      .oval(-6.6, -17.8, 1.7, 0.9, -0.3)
      .oval(2.6, -19, 2, 0.9, -0.2)
      .oval(9.4, -17, 1.2, 0.7);
    pen.ink(WHITE, 0.3).box(-12.4, -13.8, 24.8, 1.3, 0.6);
  },
  (pen) => {
    pen.on("skin");
    pen.box(-14.4, -19, 28.8, 12, 2);
    pen.on("iron");
    pen.box(-15.4, -20.8, 30.8, 2.6, 1.3);
    pen.on("load");
    pen.ink(SUN);
    for (let i = 0; i < 4; i++) pen.box(-12 + i * 6.4, -16.6, 4.8, 5, 0.9);
    // Two of them travel.
    pen.ink("#8a5a3a").oval(-3.2, -13.8, 1.4).shape("M-5.4-11.6C-5.4-13-1-13-1-11.6Z");
    pen.ink("#4a3a52").oval(9.6, -13.6, 1.5).shape("M7.2-11.6C7.2-13 12-13 12-11.6Z");
    pen.ink(WHITE, 0.3).box(-12.4, -10, 24.8, 1.1, 0.5);
  },
  (pen) => {
    pen.on("skin");
    pen.box(-14.4, -17.6, 28.8, 10.2, 5).box(-2.6, -20.2, 5.2, 4, 1.2);
    pen.on("iron");
    pen.box(-7, -17.6, 1.4, 10.2).box(5.6, -17.6, 1.4, 10.2);
    pen.on("load");
    pen.ink(WHITE, 0.36).box(-11, -15.8, 3.2, 1.6, 0.8).box(-4.8, -15.8, 9.6, 1.6, 0.8);
    pen.ink(WHITE, 0.36).box(7.8, -15.8, 3.2, 1.6, 0.8);
  },
  (pen) => {
    pen.on("skin");
    pen.box(-14.4, -13, 28.8, 6, 1);
    pen.on("load");
    pen.edged(mix(WOOD, NIGHT, 0.55), 0.4, () => {
      pen.ink(WOOD).box(-11.6, -18.8, 9, 5.4, 0.8).box(-1, -21, 10.4, 7.6, 0.8);
    });
    pen.line(mix(WOOD, NIGHT, 0.4), 0.9, "M-10.8-16H-3.4M-.2-17.2H8.6");
    pen.ink(WHITE, 0.3).box(-12.4, -11.4, 24.8, 1.2, 0.6);
  },
  (pen) => {
    pen.on("skin");
    pen.box(-14.4, -13, 28.8, 6, 1);
    pen.on("load");
    const fur = "#f2c56a";
    const spots = "#a96f35";
    pen.edged(mix(fur, NIGHT, 0.6), 0.45, () => {
      pen
        .ink(fur)
        .shape("M-9-13.2C-9-17.6-5-18.4-2-18L1.4-27.4 4.4-26.6 4-18C5-16.4 5-14.6 5-13.2Z")
        .oval(5.4, -27.6, 4, 2.3, 0.12)
        .line(fur, 0.9, "M2.6-29.4V-31.4M4.4-29.6 4.7-31.5")
        .oval(0.8, -28.4, 1.7, 0.8, 0.5);
    });
    pen.ink(spots);
    for (const [x, y, r] of [
      [-6, -15.4, 1.3],
      [-2.4, -15, 1.1],
      [1.4, -16.4, 1.3],
      [0.6, -20.4, 1],
      [2.8, -22.4, 0.9],
      [2, -25, 0.8],
      [2.6, -31.3, 0.7],
      [4.7, -31.5, 0.7],
    ] as const)
      pen.oval(x, y, r);
    pen.ink(NIGHT).oval(5, -28.2, 0.65).oval(8.6, -27.7, 0.35);
    pen.ink(WHITE, 0.3).box(-12.4, -11.4, 24.8, 1.2, 0.6);
  },
];

/** What all of them have under them. */
function chassis(pen: Pen): void {
  pen.on("iron");
  pen.ink(WHITE).box(-15, -7.4, 30, 2.4, 1).line(WHITE, 1.4, "M14.6-6H20");
}

export const TRAIN = {
  engine,
  // On its back wheels, and not quite steady: they turn twice while it sways once.
  "engine-up": (pen, t) => {
    const turn = -0.17 - 0.028 * Math.sin(TAU * t);
    pen.at(-38, 0, () => pen.at(38, 0, () => engine(pen, 2 * t)), turn);
  },
  wagon: (pen, _t, pose) => {
    WAGONS[pose]?.(pen);
    chassis(pen);
  },
  wheels: (pen, t) => {
    wheel(pen, -9, 3, 1.5 * t);
    wheel(pen, 9, 3, 1.5 * t);
  },
  smoke: (pen, t) => {
    // Puffs that go on to the place of the next one: so the film has no seam.
    for (let i = 0; i < 11; i++) {
      const q = (i + t) / 11;
      const r = 1.9 + 4.9 * q ** 0.8;
      const y = -4.4 * soft(q * 2.4) + 2 * Math.sin(q * 15) * q;
      pen.fade(0.5 * (1 - q) ** 1.2 * Math.min(1, 0.5 + q * 9), () =>
        pen.at(-q * 176, y, () =>
          pen
            .ink(WHITE)
            .oval(0, 0, r, 0.92 * r)
            .oval(-0.85 * r, 0.2 * r, 0.72 * r, 0.62 * r)
            .oval(0.8 * r, 0.24 * r, 0.66 * r, 0.56 * r)
            .oval(0.2 * r, -0.36 * r, 0.7 * r),
        ),
      );
    }
  },
  sparks: (pen, t) => {
    for (let i = 0; i < 12; i++) {
      const q = (t + chance(i, 1)) % 1;
      pen
        .ink(i % 2 === 0 ? "#f69650" : "#ffd76a", 1 - q)
        .oval(-q * 34 * (0.5 + chance(i, 2)), -1 - 14 * hop(q * 0.7) * chance(i, 3), 1.2 - 0.4 * q);
    }
  },
  station: (pen) => {
    pen.edged("#4c5666", 0.4, () => {
      pen.ink("#6d7a8e").box(-17, -15, 34, 15, 1);
      pen.ink("#93a1b6").shape("M-21-14-13-22.4H13L21-14Z");
    });
    pen.ink(SUN).box(-12, -11, 6, 5.4, 0.8);
    pen.ink("#3a4352").box(-2, -11, 6, 11, 0.8);
    pen.ink("#3a4352").oval(10, -8.6, 3.5).ink(PALE).oval(10, -8.6, 2.9);
    pen.line(NIGHT, 0.8, "M10-10.4V-8.6L11.4-8");
    pen.ink(WHITE, 0.25).box(-12.6, -20.6, 24, 1.2, 0.6);
  },
} satisfies Partial<Drawings>;
