// A small drawing kit that writes SVG, for the pictures of the speed bar's
// looks. Lengths are px in a picture 36 px high, angles in radians.

export type Ink = `#${string}`;

const TAU = Math.PI * 2;

/** The color `t` of the way from `a` to `b`, 0–1. */
export function mix(a: Ink, b: Ink, t: number): Ink {
  const part = (c: Ink, i: number) => Number.parseInt(c.slice(i, i + 2), 16);
  const at = (i: number) => Math.round(part(a, i) + (part(b, i) - part(a, i)) * t);
  return `#${[1, 3, 5].map((i) => at(i).toString(16).padStart(2, "0")).join("")}`;
}

/** 0 up to nothing, 1 from one on, and a soft way in between. */
export function soft(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

/** A jump: up and down again while `t` goes from 0 to 1. */
export const hop = (t: number): number => (t > 0 && t < 1 ? 4 * t * (1 - t) : 0);

/** Numbers from 0 to 1 that look random, the same ones for the same seeds. */
export function chance(a: number, b = 0): number {
  const s = Math.sin(a * 127.1 + b * 311.7 + 3.3) * 43_758.5453;
  return s - Math.floor(s);
}

function num(v: number): string {
  if (!Number.isFinite(v))
    throw new Error("A drawing has a length or a strength that is no number.");
  return String(Math.round(v * 100) / 100 || 0);
}

/** A line through these points: x, y, x, y… */
export function through(points: readonly number[]): string {
  let d = "M";
  for (const [i, v] of points.entries()) d += (i === 0 || v < 0 ? "" : " ") + num(v);
  return d;
}

/** Shapes with something in common: where they are, or how much they show. */
interface Group {
  attributes: string;
  items: (string | Group)[];
}

/** What's drawn in one color or in many, as one file. */
interface Part {
  root: Group;
  /** The groups that are open in it, and which call of `at` or `fade` each is from. */
  open: { from: object; group: Group }[];
}

/** One pose of a film, in one or more parts on top of each other. */
export class Pen {
  readonly parts = new Map<string, Part>();
  private part: Part;
  private readonly around: { attributes: string }[] = [];
  private paint = "";
  /** While an edge is drawn: its color and width, for every shape. */
  private edge: { ink: Ink; width: number } | null = null;

  constructor(first: string) {
    this.part = this.on(first);
  }

  /** The shapes from here on belong to this part. */
  on(name: string): Part {
    let part = this.parts.get(name);
    if (part === undefined) {
      part = { root: { attributes: "", items: [] }, open: [] };
      this.parts.set(name, part);
    }
    this.part = part;
    return part;
  }

  private put(shape: string): void {
    const { root, open } = this.part;
    let i = 0;
    while (i < open.length && open[i]?.from === this.around[i]) i++;
    open.length = i;
    let into = open.at(-1)?.group ?? root;
    for (const from of this.around.slice(i)) {
      const group: Group = { attributes: from.attributes, items: [] };
      into.items.push(group);
      open.push({ from, group });
      into = group;
    }
    into.items.push(shape);
  }

  private fill(shape: string): void {
    const { edge } = this;
    this.put(
      edge === null
        ? `<${shape}${this.paint}/>`
        : `<${shape} fill="${edge.ink}" stroke="${edge.ink}" stroke-width="${num(edge.width * 2)}" stroke-linejoin="round"/>`,
    );
  }

  /** The color of the shapes that follow. In a part of one color only how much it covers counts. */
  ink(ink: Ink, alpha = 1): this {
    this.paint = ` fill="${ink}"${!(alpha >= 1) ? ` fill-opacity="${num(alpha)}"` : ""}`;
    return this;
  }

  oval(x: number, y: number, a: number, b = a, turn = 0): this {
    const round = a === b ? `circle cx="${num(x)}" cy="${num(y)}" r="${num(a)}"` : "";
    const tilt =
      turn === 0 ? "" : ` transform="rotate(${num((turn * 360) / TAU)} ${num(x)} ${num(y)})"`;
    this.fill(
      round || `ellipse cx="${num(x)}" cy="${num(y)}" rx="${num(a)}" ry="${num(b)}"${tilt}`,
    );
    return this;
  }

  box(x: number, y: number, w: number, h: number, r = 0): this {
    const corner = r > 0 ? ` rx="${num(r)}"` : "";
    this.fill(`rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}"${corner}`);
    return this;
  }

  shape(d: string): this {
    this.fill(`path d="${d}"`);
    return this;
  }

  /** A line along a path, with round ends. */
  line(ink: Ink, width: number, d: string, alpha = 1): this {
    const { edge } = this;
    const wide = edge === null ? width : width + edge.width * 2;
    const see = !(alpha >= 1) ? ` stroke-opacity="${num(alpha)}"` : "";
    this.put(
      `<path d="${d}" fill="none" stroke="${edge?.ink ?? ink}"${see} stroke-width="${num(wide)}" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
    return this;
  }

  private within(attributes: string, draw: () => void): this {
    this.around.push({ attributes });
    draw();
    this.around.pop();
    return this;
  }

  /** What `draw` draws, moved to `x`, `y`, turned and scaled there. */
  at(x: number, y: number, draw: () => void, turn = 0, size: number | [number, number] = 1): this {
    const [a, b] = typeof size === "number" ? [size, size] : size;
    const turned = turn === 0 ? "" : ` rotate(${num((turn * 360) / TAU)})`;
    const scaled = a === 1 && b === 1 ? "" : ` scale(${num(a)}${a === b ? "" : ` ${num(b)}`})`;
    return this.within(`transform="translate(${num(x)} ${num(y)})${turned}${scaled}"`, draw);
  }

  /** What `draw` draws, only this much of it to be seen. */
  fade(alpha: number, draw: () => void): this {
    return alpha <= 0.01 ? this : this.within(`opacity="${num(alpha)}"`, draw);
  }

  /** What `draw` draws, with a thin edge around all of it: pale things need one in a light theme. */
  edged(ink: Ink, width: number, draw: () => void): this {
    this.edge = { ink, width };
    draw();
    this.edge = null;
    draw();
    return this;
  }
}

/** The size of a drawing in its file: larger than it's shown, so that it's sharp on every screen. */
const SHARP = 1.5;

/** Poses side by side as one SVG file. What comes more than once is written once. */
export function sheet(
  poses: readonly (Group | undefined)[],
  cell: { width: number; height: number; x: number; y: number },
): string {
  const { width, height } = cell;
  const inline = (g: Group): string =>
    g.items
      .map((i) => (typeof i === "string" ? i : `<g ${i.attributes}>${inline(i)}</g>`))
      .join("");
  const times = new Map<string, number>();
  const count = (g: Group): void => {
    for (const i of g.items) {
      if (typeof i === "string") continue;
      const text = inline(i);
      const seen = times.get(text) ?? 0;
      times.set(text, seen + 1);
      if (seen === 0) count(i);
    }
  };
  for (const g of poses) if (g !== undefined) count(g);
  const names = new Map<string, string>();
  const defs: string[] = [];
  const write = (g: Group): string =>
    g.items
      .map((i) => {
        if (typeof i === "string") return i;
        const text = inline(i);
        if ((times.get(text) ?? 0) < 2 || text.length < 60)
          return `<g ${i.attributes}>${write(i)}</g>`;
        let name = names.get(text);
        if (name === undefined) {
          name = `p${names.size}`;
          names.set(text, name);
          defs.push(`<g id="${name}">${write(i)}</g>`);
        }
        return `<use href="#${name}" ${i.attributes}/>`;
      })
      .join("");
  const frames = poses.map((g, i) =>
    g === undefined
      ? ""
      : `<svg x="${num(i * width)}" width="${width}" height="${height}" viewBox="${-cell.x} ${-cell.y} ${width} ${height}">${write(g)}</svg>\n`,
  );
  const wide = width * poses.length;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${num(wide * SHARP)}" height="${num(height * SHARP)}" viewBox="0 0 ${num(wide)} ${height}">\n`,
    defs.length > 0 ? `<defs>${defs.join("\n")}</defs>\n` : "",
    ...frames,
    "</svg>\n",
  ].join("");
}
