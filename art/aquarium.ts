import { FISH_KINDS, REEF, TAILS } from "../src/core/looks.ts";
import { NIGHT, WHITE } from "./inks.ts";
import { chance, mix, type Ink, type Pen } from "./pen.ts";
import type { Drawings } from "./shared.ts";

const TAU = Math.PI * 2;

/** From one side to the other, −1 to 1. */
const side = (way: number): number => (way / (TAILS - 1)) * 2 - 1;

const TAIL = (s: number, wag: number): string =>
  `M${-s * 0.6} 0L${-s * 1.65} ${(-s * 0.66 + wag).toFixed(2)} ${-s * 1.35} ${(wag * 0.6).toFixed(2)} ${-s * 1.65} ${(s * 0.66 + wag).toFixed(2)}Z`;
const FIN = (s: number): string =>
  `M${-s * 0.55} ${-s * 0.4}Q${-s * 0.3} ${-s * 1.05} ${s * 0.4} ${-s * 0.42}Z`;

function eye(pen: Pen, s: number, scared: boolean): void {
  pen
    .ink(WHITE)
    .oval(s * 0.56, -s * 0.14, s * 0.22 + (scared ? 0.9 : 0.3))
    .ink(NIGHT)
    .oval(s * 0.62, -s * 0.14, s * 0.1 + 0.3);
}

const SKINS: readonly { skin: Ink; fins: Ink; marks: (pen: Pen, s: number) => void }[] = [
  {
    skin: "#f58b3f",
    fins: "#e06c28",
    marks: (pen, s) =>
      pen
        .ink(WHITE)
        .oval(s * 0.14, 0, s * 0.14, s * 0.56)
        .oval(-s * 0.42, 0, s * 0.11, s * 0.46),
  },
  {
    skin: "#5d97f5",
    fins: "#f6cf4d",
    marks: (pen, s) =>
      pen.line(
        "#2c4c94",
        s * 0.16,
        `M${-s * 0.5} ${-s * 0.1}Q0 ${-s * 0.5} ${s * 0.34} ${s * 0.04}`,
      ),
  },
  {
    skin: "#f8d650",
    fins: "#e8b22e",
    marks: (pen, s) => pen.ink(WHITE, 0.55).oval(-s * 0.1, s * 0.24, s * 0.5, s * 0.16),
  },
  {
    skin: "#c08cf2",
    fins: "#f28fb8",
    marks: (pen, s) =>
      pen
        .ink("#f28fb8")
        .shape(
          `M${-s * 0.98} 0Q${-s * 0.7} ${-s * 0.5} ${-s * 0.3} ${-s * 0.55}Q${-s * 0.1} 0 ${-s * 0.3} ${s * 0.55}Q${-s * 0.7} ${s * 0.5} ${-s * 0.98} 0Z`,
        ),
  },
  {
    skin: "#64d3a2",
    fins: "#38a67c",
    marks: (pen, s) => pen.ink(WHITE, 0.75).box(-s * 0.7, -s * 0.06, s * 1.1, s * 0.13, s * 0.06),
  },
];

function fish(pen: Pen, kind: number, way: number, scared: boolean): void {
  const s = 6;
  const look = SKINS[kind];
  if (look === undefined) return;
  pen.edged(mix(look.fins, NIGHT, 0.55), 0.4, () =>
    pen
      .ink(look.fins)
      .shape(TAIL(s, 0.4 * s * side(way)))
      .shape(FIN(s))
      .ink(look.skin)
      .oval(0, 0, s, s * 0.6),
  );
  look.marks(pen, s);
  eye(pen, s, scared);
}

const BODY =
  "M31-3C24-8 10-10-3-8L-9-16.4C-10-12-11.4-9.4-13.6-6.8-20-5.6-26-3.4-32-1.4L-31 2.6C-20 6-6 8 6 7.4L-1 14.4C6 13 12 10.6 16 6.4 22 5.6 27 3.6 31-3Z";
/** A shark's body; its tail goes from side to side, so from here it gets shorter and longer. */
function body(pen: Pen, t: number): void {
  pen
    .shape(BODY)
    .at(
      -29,
      0,
      () => pen.shape("M0-2.4-11-11C-10.4-6-9.6-2.6-7 .4-8.4 3.4-9.6 6-10 9.6L0 3.4Z"),
      0,
      [0.6 + 0.45 * t, 1],
    );
}

/** One px more at both ends, and what's cut there is on the other side as well. */
function around(x: number, half: number, draw: (x: number) => void): void {
  for (const at of [x - REEF, x, x + REEF]) if (at > -half - 1 && at < REEF + half + 1) draw(at);
}

export const AQUARIUM = {
  fish: (pen, _t, pose) => {
    const kind = Math.floor(pose / TAILS) % FISH_KINDS;
    fish(pen, kind, pose % TAILS, pose >= TAILS * FISH_KINDS);
  },
  // Its tail's ways, the same when it's scared, and asleep at the bottom.
  leader: (pen, _t, pose) => {
    const s = 8.4;
    const asleep = pose === TAILS * 2;
    pen.on("fins");
    pen.shape(TAIL(s, asleep ? 0 : 0.36 * s * side(pose % TAILS))).shape(FIN(s));
    pen.on("skin");
    pen.oval(0, 0, s, s * 0.6);
    pen.on("marks");
    pen
      .ink(WHITE, 0.85)
      .oval(s * 0.1, 0, s * 0.13, s * 0.55)
      .oval(-s * 0.42, 0, s * 0.1, s * 0.46);
    if (asleep) pen.line(NIGHT, 1, "M3.2-1Q4.8 .6 6.4-1");
    else eye(pen, s, pose >= TAILS);
    pen.line(NIGHT, 0.7, asleep ? "M7 1.8 8 1.7" : "M6.4 2 7.8 1.6", 0.7);
  },
  shark: (pen, t) => {
    const bite = t;
    pen.on("skin");
    body(pen, t);
    pen.on("marks");
    pen.ink(WHITE, 0.5).shape("M29-1C22 2.6 6 3.4-10 2.6-4 5.6 3 7 10 6.9 20 6.6 27 3.8 29-1Z");
    pen
      .ink("#5c2026")
      .shape(`M15 1.6 31-2.6 ${(28.4 - bite).toFixed(2)} ${(3 + 3.4 * bite).toFixed(2)}Z`);
    pen.ink(WHITE);
    for (let i = 0; i < 5; i++) {
      const x = 18 + i * 2.7;
      const y = 1.6 - (x - 15) * 0.26;
      const tooth = [x - 1.2, y, x + 1.2, y - 0.4, x + 0.2, y + 1.6 + bite];
      pen.shape(`M${tooth.map((v) => v.toFixed(2)).join(" ")}Z`);
    }
    pen.ink(WHITE).oval(20.4, -4.4, 1.8).ink(NIGHT).oval(21, -4.2, 0.95);
    pen.line(NIGHT, 1, "M18-6.8 22.4-5.8", 0.7);
    pen.line(NIGHT, 0.9, "M10.6-4.4Q9.4-2 9.6 .4M7.8-4.4Q6.6-2 6.8 .4", 0.4);
  },
  // To the right, and then to the left.
  shadow: (pen, t) => {
    const back = t >= 0.5;
    pen.at(0, 0, () => body(pen, (2 * t) % 1), 0, [back ? -1 : 1, 1]);
  },
  reef: (pen, t) => {
    const sand: string[] = [];
    for (let x = -4; x <= REEF + 4; x += 4) {
      const u = (TAU * x) / REEF;
      sand.push(`${x} ${(33 - 1.1 * Math.sin(2 * u) - 0.7 * Math.sin(5 * u + 1)).toFixed(2)}`);
    }
    const blades = (at: number, i: number) => {
      const greens = ["#4f9f82", "#7fcb9c", "#5fb48a", "#3f8a78"] as const;
      for (let k = 0; k < 4; k++) {
        const x = at + (k - 1.5) * 3.1;
        const l = 8 + 10 * chance(i, k + 3);
        const s = 1.7 * (l / 14) * Math.sin(TAU * t + i * 2.3 + k * 0.7);
        const c = [x - 2.6, 34 - l * 0.4, x + 2.8 + s * 0.4, 34 - l * 0.7, x + s, 34 - l];
        pen.line(
          greens[(i + k) % greens.length] ?? WHITE,
          2,
          `M${x.toFixed(1)} 34.6C${c.map((v) => v.toFixed(1)).join(" ")}`,
        );
      }
    };
    for (const [i, x] of [14, 47, 98, 143].entries()) around(x, 12, (at) => blades(at, i));
    const coral = (at: number, ink: Ink, size: number) =>
      pen.at(
        at,
        34,
        () =>
          pen.line(
            ink,
            2.1,
            "M0 1V-6.4M0-1.6C-3-2.4-4-4-4.2-7M0-2.8C2.4-3.4 4-5 4.2-8.6M-4-4.6-6.6-6.2M4-6 6.6-6.8",
          ),
        0,
        size,
      );
    coral(30, "#ee8f9f", 1);
    coral(121, "#f0a65e", 0.8);
    coral(128, "#c991ea", 0.95);
    // A chest that somebody lost.
    pen.at(73, 33.4, () => {
      pen.ink("#ffe27a").oval(0, -5.6, 4.6, 1.9);
      pen
        .ink("#8a5a36")
        .box(-6.4, -5.4, 12.8, 6, 0.8)
        .shape("M-6.6-7.4C-6.6-11.4 5-12.6 6.2-9.6L6.4-8Z");
      pen
        .ink("#e9bf5c")
        .box(-1, -5.6, 2.2, 2.8, 0.5)
        .box(-6.4, -5.4, 1.2, 6)
        .box(5.2, -5.4, 1.2, 6);
      pen.ink("#ffe27a").oval(8.8, 0, 1.3, 1.1).oval(-9, 0.4, 1.2, 1);
    });
    pen.ink("#e6d2a4").shape(`M-4 37L${sand.join(" ")} ${REEF + 4} 37Z`);
    pen.line("#c9b07c", 0.7, "M22 34.7h5M56 34.9h4M90 34.6h6M112 35h4M151 34.8h4");
    // A starfish.
    pen.at(107, 33.4, () => {
      for (let i = 0; i < 5; i++)
        pen.line(
          "#f07f6a",
          1.7,
          `M0 0L${(2.6 * Math.cos(i * 1.257 + 0.3)).toFixed(2)} ${(1.7 * Math.sin(i * 1.257 + 0.3)).toFixed(2)}`,
        );
    });
  },
  // They come up on the spot, one to the next one's place.
  bubbles: (pen, t) => {
    for (let i = 0; i < 3; i++) {
      const q = (i + t) / 3;
      const seen = Math.min(1, 6 * q) * Math.min(1, 4 * (1 - q));
      const r = 0.9 + 1.1 * q + 0.35 * (i % 2);
      const x = 1.6 * Math.sin(q * 11);
      pen
        .line(WHITE, 0.8, ring(x, -30 * q, r), 0.75 * seen)
        .ink(WHITE, 0.7 * seen)
        .oval(x - r * 0.35, -30 * q - r * 0.35, 0.4);
    }
  },
  bubble: (pen) => {
    pen
      .line(WHITE, 0.9, ring(0, 0, 2.4))
      .ink(WHITE, 0.2)
      .oval(0, 0, 2.4)
      .ink(WHITE)
      .oval(-0.8, -0.9, 0.6);
  },
} satisfies Partial<Drawings>;

function ring(x: number, y: number, r: number): string {
  const [a, b] = [(x - r).toFixed(2), y.toFixed(2)];
  return `M${a} ${b}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(2 * r).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-2 * r).toFixed(2)} 0Z`;
}
