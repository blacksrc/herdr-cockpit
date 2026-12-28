import { SNAKE_WAVE } from "../src/core/films.ts";
import { mix, soft, through, type Pen } from "./pen.ts";
import { ZZ, type Drawings } from "./shared.ts";
import { FIRE, NIGHT, PINK, WHITE } from "./inks.ts";

const TAU = Math.PI * 2;

/** The middle of the snake, `x` px from its head (or from the end of a wave), and half its thickness. */
const MIDDLE = 21;
const THICK = 5.4;
const HEIGHT = 5.6;

/** How high the snake's middle is at `x`: a wave that runs to its tail. Its neck is almost still. */
type Wave = (x: number) => number;
const wave =
  (t: number, neck: boolean): Wave =>
  (x) => {
    const calm = neck ? Math.min(1, Math.max(0.1, -x / 50)) : 1;
    return MIDDLE + HEIGHT * calm * Math.sin(TAU * (x / SNAKE_WAVE.length + t));
  };

const slope = (y: Wave, x: number): number => (y(x + 1) - y(x - 1)) / 2;

/** The snake from `a` to `b`, all of its thickness. */
function tube(pen: Pen, y: Wave, a: number, b: number): void {
  const over: number[] = [];
  const under: number[] = [];
  const steps = Math.ceil((b - a) / 4);
  for (let i = 0; i <= steps; i++) {
    const x = a + ((b - a) * i) / steps;
    const s = slope(y, x);
    const n = THICK / Math.hypot(1, s);
    over.push(x + s * n, y(x) - n);
    under.unshift(x - s * n, y(x) + n);
  }
  pen.shape(`${through([...over, ...under])}Z`);
}

/** A piece of the snake, from `from` to `from + 64` px: its skin, and what's on it. */
function piece(pen: Pen, t: number, neck: boolean): void {
  const from = neck ? -SNAKE_WAVE.length : 0;
  const to = from + SNAKE_WAVE.length;
  const y = wave(t, neck);
  pen.on("skin");
  tube(pen, y, from - 3, neck ? -3 : to + 3);
  pen.on("marks");
  pen.ink(NIGHT, 0.4);
  for (let x = from - 14; x < to; x += 16) tube(pen, y, x, x + 6.4);
  const light: number[] = [];
  for (let x = from - 4; x <= (neck ? -10 : to + 4); x += 4) light.push(x, y(x) - THICK * 0.5);
  pen.line(WHITE, 1.3, through(light), 0.3);
}

/** The spikes on the dragon's back. */
function spikes(pen: Pen, t: number, neck: boolean): void {
  const y = wave(t, neck);
  pen.on("spikes");
  const every = SNAKE_WAVE.length / 6;
  const from = neck ? -SNAKE_WAVE.length : 0;
  for (let i = 0; i < 7; i++) {
    const x = from + every * i;
    if (neck && x > -11) continue;
    pen.at(
      x,
      y(x) - THICK + 1.2,
      () => pen.shape("M-3.4 0-1.6-5.4 3.4 0Z"),
      Math.atan(slope(y, x)),
    );
  }
}

const FACES = ["plain", "lick", "flick", "eats", "sleeps"] as const;
const HEAD = "M-9-4.8C-5-8 3-7.8 8.4-4.2 11.8-2 11.6 2 8.6 3.6 3 6.4-5 6.4-9 4.8Z";

function head(pen: Pen, face: (typeof FACES)[number], over = "face"): void {
  const dark = mix(NIGHT, "#2c4a7a", 0.2);
  pen.on("skin");
  pen.shape(HEAD);
  pen.on(over);
  if (face === "lick") pen.line(PINK, 1.1, "M10.6.7 14.6.4M14.6.4 16.4-.6M14.6.4 16.4 1.4");
  if (face === "flick") pen.line(PINK, 1.1, "M10.6.7 15.6.5M15.6.5 18.4-1.3M15.6.5 18.4 2.3");
  if (face === "eats") pen.ink(mix(FIRE.deep, NIGHT, 0.55)).shape("M1 .4 12.8-4 12.6 5Z");
  else pen.line(dark, 0.9, "M10.2 1.2 4.6 2.6", 0.65);
  if (face === "sleeps") pen.line(dark, 1.2, "M1-2.4 2.8-1.4 4.8-2.4", 0.8);
  else
    pen
      .ink(WHITE)
      .oval(3, -3, 2.5)
      .ink(NIGHT)
      .oval(3.9, -2.9, 1.35)
      .ink(WHITE)
      .oval(4.3, -3.5, 0.45);
  pen.ink(dark, 0.75).oval(8.8, -1.8, 0.55);
}

/** The snake asleep: coiled up, its head on the ground. */
function asleep(pen: Pen): void {
  const coil: number[] = [];
  for (let a = 0.4; a < TAU * 2.2; a += 0.3) {
    const r = 1.6 + a * 1.04;
    coil.push(22 + r * Math.cos(a), 18.6 + r * 0.8 * Math.sin(a));
  }
  coil.push(34, 30.6, 38, 30.2);
  const d = through(coil);
  pen.on("under");
  pen.line(NIGHT, 7, d, 0.5);
  pen.on("skin");
  pen.line(NIGHT, 5.2, d);
  pen.on("marks");
  pen.line(WHITE, 1, d, 0.18);
  pen.at(41, 29.6, () => head(pen, "sleeps", "marks"), 0, 0.9);
}

/** Fire along x, `long` px, that flickers. */
function flame(pen: Pen, t: number, long: number, thick: number): void {
  pen.on("fire");
  for (const [size, ink] of [
    [1, FIRE.red],
    [0.72, FIRE.orange],
    [0.42, FIRE.yellow],
  ] as const) {
    const l = long * size * (0.88 + 0.12 * Math.sin(TAU * (2 * t + size * 1.4)));
    const y = thick * size;
    const tip = 0.6 * y * Math.sin(TAU * (t + size));
    const c = [
      l * 0.3,
      -y * 1.3,
      l * 0.7,
      -y * 0.7,
      l,
      tip,
      l * 0.7,
      y * 0.7,
      l * 0.3,
      y * 1.3,
      0,
      y * 0.5,
    ];
    pen.ink(ink).shape(`M0 ${-y * 0.5}C${c.map((v) => v.toFixed(1)).join(" ")}Z`);
  }
}

export const SNAKE = {
  "snake-body": (pen, t) => piece(pen, t, false),
  "snake-neck": (pen, t) => piece(pen, t, true),
  "snake-head": (pen, _t, pose) => head(pen, FACES[pose] ?? "plain"),
  "snake-lump": (pen) => {
    pen.shape("M-16 0C-10-1-8-9.4 0-9.4 8-9.4 10-1 16 0 10 1 8 9.4 0 9.4-8 9.4-10 1-16 0Z");
  },
  "snake-asleep": asleep,
  "dragon-back": (pen, t) => spikes(pen, t, false),
  "dragon-neck": (pen, t) => spikes(pen, t, true),
  "dragon-horns": (pen) => {
    pen.shape("M-3.4-5.6-8.6-12.8 .6-6.8Z").shape("M1-5.8-2.4-12.8 4.4-6Z");
  },
  "dragon-wing": (pen, t) => {
    const up = 0.3 + 0.7 * Math.sin(TAU * t);
    pen.at(
      0,
      0,
      () => {
        pen.shape(
          "M7 0C6-9-3-16-19-18-15.4-13.6-15.6-9.6-18.6-6.4-13.4-7.6-10.4-5.6-10.4-1.6-7-3.8-3-3 0 0Z",
        );
        pen.on("ribs");
        pen.line(NIGHT, 0.9, "M4-4-15-9.6M4-4-8-4.4", 0.45);
      },
      0,
      [1, Math.abs(up) < 0.06 ? 0.06 : up],
    );
  },
  // Longer and shorter breaths.
  flame: (pen, t) => flame(pen, t, 40 + 10 * soft(1 - Math.abs(2 * t - 1)), 6),
  apple: (pen) => {
    pen.ink("#e8584f").oval(-1.4, 0, 3.3, 3.9).oval(1.4, 0, 3.3, 3.9);
    pen.ink(WHITE, 0.5).oval(-2.6, -1.4, 0.8, 1.2, 0.4);
    pen.line("#8a6242", 1, "M0-3 .7-5.8").ink("#8fd18a").oval(2.9, -5.4, 2, 1, -0.4);
  },
  zz: ZZ,
} satisfies Partial<Drawings>;
