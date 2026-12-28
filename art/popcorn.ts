import { COLUMN_HIGH, HOPS, SPINS } from "../src/core/looks.ts";
import { NIGHT, WHITE } from "./inks.ts";
import { chance, type Ink, type Pen } from "./pen.ts";
import type { Drawing, Drawings } from "./shared.ts";

const TAU = Math.PI * 2;

/** The light side, the dark side, the middle, and the edge. */
type Tone = readonly [Ink, Ink, Ink, Ink];
const PLAIN: Tone = ["#fff7e2", "#ead9b4", "#ce9646", "#a08350"];
const CARAMEL: Tone = ["#f3bd66", "#cf8f40", "#8c5622", "#7e5122"];
const CHILI: Tone = ["#f67d66", "#c8493c", "#742222", "#7a2a26"];
const TONES = [PLAIN, CARAMEL, CHILI] as const;

/** One piece of popcorn, with its middle at 0, 0. */
function corn(pen: Pen, [light, dark, middle, edge]: Tone): void {
  pen.edged(edge, 0.35, () =>
    pen
      .ink(dark)
      .oval(1.5, 1.4, 2.7)
      .oval(-1.7, 1.5, 2.5)
      .ink(light)
      .oval(-2.2, -0.7, 2.7)
      .oval(1.9, -1.1, 2.8)
      .oval(-0.1, -2.7, 2.6)
      .oval(0.2, 0.5, 2.4),
  );
  pen.ink(middle).oval(-0.2, 0.5, 1, 0.8).ink(WHITE, 0.55).oval(-0.6, -3.4, 0.9, 0.6);
}

/** A column of the heap: rows from its bottom to its top, every piece hops once in a while; `high` px. */
const heap =
  (tone: Tone, high: number): Drawing =>
  (pen, _t, pose) => {
    const [other, step] = [Math.floor(pose / HOPS), pose % HOPS];
    const rows = Math.ceil(COLUMN_HIGH / 7.4);
    for (let row = rows - 1; row >= 0; row--)
      for (let i = 0; i < 2; i++) {
        const seed = other * 50 + row * 7 + i;
        // The ones on top hop highest, and those below them hardly.
        const wave = Math.max(0, Math.sin(TAU * (step / HOPS + chance(seed, 4)))) ** 4;
        const hops = high * wave * (row === 0 ? 1 : row === 1 ? 0.5 : 0.15);
        const x = 4.2 + 8.5 * i + (row % 2) * 4.2 + 1.8 * (chance(seed, 1) - 0.5);
        const y = 5.4 + 7.2 * row + (row === 0 ? 2.4 * (chance(seed, 2) - 0.5) : 0) - hops;
        const turn = TAU * chance(seed, 3) + 0.25 * Math.sin(TAU * (step / HOPS + chance(seed, 5)));
        pen.at(x, y, () => corn(pen, tone), turn, 0.96 + 0.16 * chance(seed, 6));
      }
  };

function kernel(pen: Pen, x: number, y: number, turn: number): void {
  pen.at(
    x,
    y,
    () => {
      pen.edged("#8a6224", 0.35, () =>
        pen
          .ink("#e2ab4a")
          .shape("M-2.4 .2C-2.4-1.7 1-2.2 2.5-.7 2.9 .3 1.4 1.9-.4 1.8-1.6 1.7-2.4 1.2-2.4 .2Z"),
      );
      pen.ink("#ffe4a6", 0.9).oval(-0.5, -0.5, 0.95, 0.55, -0.2);
    },
    turn,
  );
}

export const POPCORN = {
  heap: heap(PLAIN, 3.6),
  "heap-caramel": heap(CARAMEL, 4.4),
  "heap-chili": heap(CHILI, 6.4),
  // It turns in the air, in one color after the other.
  corn: (pen, _t, pose) => {
    const tone = TONES[Math.floor(pose / SPINS)] ?? PLAIN;
    pen.at(0, 0, () => corn(pen, tone), (TAU * (pose % SPINS)) / SPINS);
  },
  "corn-asleep": (pen) => {
    pen.at(0, 0, () => corn(pen, PLAIN), 0, 1.5);
    pen
      .line(NIGHT, 0.8, "M-3.4-1.2Q-2.4-.2-1.4-1.2M1.2-1.2Q2.2-.2 3.2-1.2")
      .line(NIGHT, 0.7, "M-.6 1.2Q0 1.7 .6 1.2", 0.8);
  },
  // Still, and then hopping in the heat.
  kernels: (pen, _t, pose) => {
    for (let i = 0; i < 5; i++) {
      const hot = pose === 0 ? 0 : Math.abs(Math.sin(Math.PI * ((pose - 1) / 6 + chance(i, 5))));
      const x = 4.2 + 8.5 * i + 2.6 * (chance(i, 1) - 0.5);
      kernel(pen, x, -1.9 - 3.2 * hot, 0.9 * (chance(i, 2) - 0.5) + 0.5 * hot);
    }
  },
  // Gas flames, 8 px apart.
  burner: (pen, t) => {
    for (let i = 0; i < 6; i++) {
      const x = 4 + 8 * i;
      const l = 3.4 + 1.1 * Math.sin(TAU * (t + chance(i, 1)));
      const lean = 0.7 * Math.sin(TAU * (t + chance(i, 2)));
      const flame = (k: number) =>
        `M${x - 2.3 * k} 0C${x - 2.6 * k} ${-l * 0.5 * k} ${(x - 0.8 * k).toFixed(2)} ${(-l * 0.6 * k).toFixed(2)} ${(x + lean * k).toFixed(2)} ${(-l * k).toFixed(2)}C${(x + 0.9 * k).toFixed(2)} ${(-l * 0.6 * k).toFixed(2)} ${x + 2.6 * k} ${-l * 0.5 * k} ${x + 2.3 * k} 0Z`;
      pen.ink(WHITE, 0.6).shape(flame(1)).ink(WHITE, 0.75).shape(flame(0.55));
    }
  },
} satisfies Partial<Drawings>;
