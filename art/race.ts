import { FIRE, NIGHT, PALE, PINK, WHITE } from "./inks.ts";
import { chance, mix, through, type Ink, type Pen } from "./pen.ts";
import { leg, type Drawings } from "./shared.ts";

const TAU = Math.PI * 2;

/** The dark on a shell: its color shows through. */
const LINES = 0.5;

function shell(pen: Pen): void {
  pen.on("shell");
  pen.oval(-2.4, -9, 7.8);
  const spiral: number[] = [];
  for (let a = 0; a < TAU * 2; a += 0.3) {
    const r = 1 + a * 0.46;
    spiral.push(-2.2 + r * Math.cos(a + 1), -8.8 + r * Math.sin(a + 1));
  }
  pen.on("marks");
  pen.line(NIGHT, 1.2, through(spiral), LINES);
  pen.ink(WHITE, 0.28).oval(-5.4, -13.4, 2.4, 1.2, -0.6);
}

/** The snail without its shell; `wind` blows its eyes back. */
function snail(pen: Pen, wind = 0): void {
  const skin = "#eacda5";
  pen.edged(mix(skin, NIGHT, 0.55), 0.5, () => {
    pen.line(
      skin,
      1.4,
      `M10-10 ${8.4 - 5 * wind} ${-15.8 + 2 * wind}M12.4-10.6 ${13.6 - 6 * wind} ${-16 + 2 * wind}`,
    );
    pen
      .ink(WHITE)
      .oval(8.2 - 5 * wind, -16.2 + 2 * wind, 1.6)
      .oval(13.7 - 6 * wind, -16.4 + 2 * wind, 1.6);
    pen
      .ink(skin)
      .shape(
        "M-15 0C-10-3.4-3-4.6 4-4.4 6.8-4.4 6.2-8.4 8.4-10.8 10.6-13 14.2-12 14-9 13.8-5.8 12.8-2.4 10.6 0Z",
      );
  });
  pen
    .ink(NIGHT)
    .oval(8.7 - 5 * wind, -16.2 + 2 * wind, 0.8)
    .oval(14.2 - 6 * wind, -16.4 + 2 * wind, 0.8);
  pen.line(mix(skin, NIGHT, 0.5), 0.8, "M11-6.4 13-7");
}

function turtle(pen: Pen, t: number): void {
  const skin = "#96c88c";
  pen.on("body");
  pen.edged(mix(skin, NIGHT, 0.55), 0.5, () => {
    pen
      .ink(skin)
      .shape("M-10-4.4-15.4-1.8-10-1.6Z")
      .line(skin, 4.6, "M6-5 12.4-8")
      .oval(13.6, -8.8, 4, 3.4);
    for (const [x, late] of [
      [-7.5, 0],
      [5.6, 0.5],
      [-4, 0.5],
      [8.4, 0],
    ] as const)
      leg(pen, skin, 3.4, x, -4, { reach: 2.8, lift: 1.8, turn: t + late });
  });
  pen
    .ink(NIGHT)
    .oval(15, -9.6, 0.95)
    .line(mix(skin, NIGHT, 0.5), 0.8, "M15-7 17-7.4");
  pen.on("shell");
  pen.shape("M-11.8-3.2C-12-11-5.4-15.4-.6-15.4 4.4-15.4 10.4-11.4 10.4-3.2Z");
  pen.on("marks");
  pen.line(
    NIGHT,
    1,
    "M-6.4-12.8-3.6-8.6-5.4-4M5.2-12.8 2.6-8.6 4.4-4M-3.6-8.6H2.6M-10.6-7.4-4-7.4M3-7.4 9.2-7.4",
    LINES,
  );
  pen.ink(WHITE, 0.42).box(-12.4, -4.6, 23.4, 2.4, 1.2);
}

function rabbit(pen: Pen, t: number): void {
  const fur = "#eee9e2";
  const back = "#bab6b2";
  const s = Math.sin(TAU * t);
  const hind = (ink: Ink, width: number, late: number) =>
    leg(pen, ink, width, width > 3 ? -7 : -6, -6.5, {
      reach: 8,
      lift: 3,
      turn: t + late,
      bend: -3.2,
    });
  const front = (ink: Ink, width: number, late: number) =>
    leg(pen, ink, width, width > 2.5 ? 5 : 6, -6.8, {
      reach: 6.8,
      lift: 3,
      turn: t + late,
      bend: 1.5,
    });
  const ear = (x: number, lean: number, ink: Ink) =>
    pen.at(
      x,
      -15.4,
      () => pen.ink(ink).oval(0, -5.6, 1.9, 6.4).ink(PINK, 0.8).oval(0.2, -5.6, 0.8, 4.6),
      lean - 0.16 * s,
    );
  pen.at(0, -3 * Math.max(0, Math.sin(TAU * t - 0.6)), () => {
    pen.edged("#75757c", 0.6, () => {
      hind(back, 2.8, 0.08);
      front(back, 2.4, 0.46);
      pen.ink(WHITE).oval(-11.6, -10.6, 2.9);
      pen
        .ink(fur)
        .oval(-1.6, -9, 10 + 0.8 * s, 5.6 - 0.5 * s, -0.1)
        .oval(-6.4, -8.4, 5, 5);
      hind(fur, 3.2, 0);
      front(fur, 2.7, 0.4);
      ear(7.4, -1.15, back);
      ear(6, -0.95, fur);
      pen.ink(fur).oval(8.8, -13, 4.9, 4.3).oval(12, -11.8, 2.5, 2.1);
    });
    pen.ink(NIGHT).oval(10, -14, 1.05).ink(PINK).oval(14.2, -12.3, 0.9, 0.8);
  });
}

function cheetah(pen: Pen, t: number): void {
  const fur = "#f0be62";
  const back = "#c49242";
  const dark = "#422e1a";
  const s = Math.sin(TAU * t);
  const tail = -13 + 3 * Math.sin(TAU * t + 1);
  pen.at(0, -1.6 * Math.abs(s), () => {
    pen.edged(mix(back, NIGHT, 0.5), 0.45, () => {
      pen.line(fur, 2.3, `M-15-12C-21-17-25-8-32 ${tail.toFixed(1)}`);
      leg(pen, back, 2.4, -12, -9.5, { reach: 10, lift: 4, turn: t + 0.11, bend: -3 });
      leg(pen, back, 2.2, 8, -10, { reach: 10.5, lift: 4, turn: t + 0.52, bend: 2 });
      pen
        .ink(fur)
        .shape(
          "M-17-11.6C-14.4-15.8-6-14.4 1-15 5.6-15.4 8.6-18 12-19.6L15-13C11-10.6 8.6-7.4 4-7.6-2-7.8-7-9.6-11-7.2-15-5.4-18-8-17-11.6Z",
        );
      leg(pen, fur, 2.8, -13, -9.5, { reach: 10.5, lift: 4, turn: t, bend: -3.6 });
      leg(pen, fur, 2.5, 8, -10, { reach: 11, lift: 4, turn: t + 0.43, bend: 2 });
      pen.ink(fur).oval(15.4, -17.4, 4, 3.6).oval(13, -20.6, 1.6);
    });
    pen.line(dark, 2.3, `M-30.4 ${(tail + 1).toFixed(1)}-32.4 ${(tail - 0.2).toFixed(1)}`);
    pen.ink("#fff0d6").oval(18.4, -16.2, 2.3, 1.8);
    pen
      .ink(dark)
      .oval(20, -16.9, 0.9, 0.7)
      .oval(16.6, -18.2, 0.9)
      .line(dark, 0.7, "M16.8-17.6 17.6-15.4", 0.9);
    pen.ink(dark);
    for (const [x, y] of [
      [-13, -12.6],
      [-9.6, -10.6],
      [-9, -13.2],
      [-5.4, -11.6],
      [-1.8, -13],
      [-1.4, -10],
      [2.4, -11.8],
      [5.8, -13.4],
      [6, -10.2],
      [9.4, -13.6],
    ] as const)
      pen.oval(x, y, 0.85);
  });
}

/** Fire that shoots back, `long` px. */
function jet(pen: Pen, t: number, long: number): void {
  for (const [size, ink] of [
    [1, FIRE.red],
    [0.7, FIRE.orange],
    [0.4, FIRE.yellow],
  ] as const) {
    const l = -long * size * (0.86 + 0.14 * Math.sin(TAU * (2 * t + size)));
    const y = 5.6 * size;
    const c = [
      l * 0.3,
      -y * 1.3,
      l * 0.7,
      -y * 0.7,
      l,
      y * 0.5 * Math.sin(TAU * (t + size)),
      l * 0.7,
      y * 0.7,
      l * 0.3,
      y * 1.3,
      0,
      y * 0.5,
    ];
    pen.ink(ink).shape(`M0 ${(-y * 0.5).toFixed(2)}C${c.map((v) => v.toFixed(2)).join(" ")}Z`);
  }
}

function rocket(pen: Pen, t: number): void {
  const grey = "#c4ced8";
  pen.at(-23, -3 + 1.1 * Math.sin(TAU * t), () => {
    pen.on("back");
    pen.at(-20, -6.5, () => jet(pen, t, 36));
    pen.at(
      -1,
      -10.4,
      () => {
        snail(pen, 1);
        pen.ink("#7fa8ea").oval(-2.4, -9, 7.8);
        const spiral: number[] = [];
        for (let a = 0; a < TAU * 2; a += 0.3)
          spiral.push(
            -2.2 + (1 + a * 0.46) * Math.cos(a + 1),
            -8.8 + (1 + a * 0.46) * Math.sin(a + 1),
          );
        pen.line(NIGHT, 1.2, through(spiral), LINES);
      },
      -0.03,
      0.82,
    );
    pen.on("fins");
    pen.shape("M-19-10.6-27-15.4-22-10.8-22-2.2-27 2.4-19-2.4Z");
    pen.on("body");
    pen.edged(mix(grey, NIGHT, 0.5), 0.5, () => {
      pen.ink(PALE).shape("M-21-11.4H8C14-11.4 19.6-9.4 23-6.5 19.6-3.6 14-1.6 8-1.6H-21Z");
    });
    pen.ink(grey).shape("M-21-4.4H21C18-2.8 13-1.6 8-1.6H-21Z");
    pen.on("stripes");
    pen.shape("M12-11C17-10.2 20.6-8.6 23-6.5 20.6-4.4 17-2.8 12-2Z").box(-17, -11.4, 3, 9.8);
    pen.on("window");
    pen.ink("#6f86a8").oval(4, -6.8, 2.5).ink(PALE).oval(3.3, -7.5, 0.8);
  });
}

export const RACE = {
  snail: (pen, t) => {
    pen.at(
      -14,
      0,
      () => {
        pen.on("body");
        snail(pen);
        shell(pen);
      },
      0,
      [1 + 0.05 * Math.sin(TAU * t), 1],
    );
  },
  turtle: (pen, t) => pen.at(-17, 0, () => turtle(pen, t)),
  rabbit: (pen, t) => pen.at(-15, 0, () => rabbit(pen, t)),
  cheetah: (pen, t) => pen.at(-20, 0, () => cheetah(pen, t)),
  rocket,
  shell: (pen) => pen.at(2, 0.6, () => shell(pen)),
  dust: (pen, t) => {
    // Six clouds, each a sixth ahead of the next: so the film goes on without a seam.
    for (let i = 0; i < 6; i++) {
      const a = (t + i) / 6;
      pen
        .ink(WHITE, 0.42 * (1 - a) * Math.min(1, a * 8))
        .oval(-4 - a * 34, -1.6 - a * 5, 1.2 + a * 3.6);
    }
  },
  puff: (pen) => {
    const a = 0.5;
    for (let i = 0; i < 11; i++) {
      const way = (TAU * i) / 11;
      const far = (4 + 15 * a) * (0.8 + 0.4 * chance(i, 3));
      pen
        .ink(WHITE, 0.95 - 0.4 * a)
        .oval(
          far * 1.25 * Math.cos(way),
          far * 0.66 * Math.sin(way),
          7.4 - 3 * a + 1.4 * chance(i, 5),
        );
    }
  },
  stone: (pen) => {
    pen
      .ink("#96a0ac")
      .shape("M-4.8 0C-4.8-3.8-2.8-5.8 .4-5.8 3.6-5.8 5.2-3.2 5.2 0Z")
      .ink(WHITE, 0.35)
      .oval(-0.7, -3.9, 1.7, 1);
  },
} satisfies Partial<Drawings>;
