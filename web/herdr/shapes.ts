// Herdr's painted shapes for a browser: paths and paints, drawn as inline SVG.

export type Color = `#${string}`;
/** A place in the box a shape is drawn in: px, or a part of it ("50%"). */
export type Coordinate = number | string;

/** A finished path, in SVG's own words. */
export class Path {
  constructor(
    readonly d: string,
    readonly stroke: number | null,
    readonly dash: readonly number[] | null,
    /** Its points are parts of its box, so it stretches with it. */
    readonly stretches: boolean,
  ) {}
}

class Pen {
  private readonly out: string[] = [];
  private dash: readonly number[] | null = null;
  private stretches = false;
  constructor(private readonly width: number | null) {}

  private number(v: Coordinate): string {
    if (typeof v === "number") return String(Math.round(v * 1000) / 1000);
    this.stretches = true;
    return String(Number.parseFloat(v));
  }
  private add(letter: string, ...points: Coordinate[]): this {
    this.out.push(letter + points.map((v) => this.number(v)).join(" "));
    return this;
  }
  move_to(x: Coordinate, y: Coordinate): this {
    return this.add("M", x, y);
  }
  line_to(x: Coordinate, y: Coordinate): this {
    return this.add("L", x, y);
  }
  curve_to(x: Coordinate, y: Coordinate, cx: Coordinate, cy: Coordinate): this {
    return this.add("Q", cx, cy, x, y);
  }
  cubic_bezier_to(
    x: Coordinate,
    y: Coordinate,
    ax: Coordinate,
    ay: Coordinate,
    bx: Coordinate,
    by: Coordinate,
  ): this {
    return this.add("C", ax, ay, bx, by, x, y);
  }
  arc_to(
    rx: Coordinate,
    ry: Coordinate,
    turn: number,
    large: boolean,
    sweep: boolean,
    x: Coordinate,
    y: Coordinate,
  ): this {
    return this.add("A", rx, ry, turn, large ? 1 : 0, sweep ? 1 : 0, x, y);
  }
  close(): this {
    this.out.push("Z");
    return this;
  }
  dash_array(values: readonly number[]): this {
    this.dash = values;
    return this;
  }
  build(): Path {
    return new Path(this.out.join(""), this.width, this.dash, this.stretches);
  }
}

export type PathBuilder = Pen;
export const PathBuilder = {
  fill: (): PathBuilder => new Pen(null),
  stroke: (width: number): PathBuilder => new Pen(width),
};

interface Stop {
  color: Color;
  at: number;
}
export type Background =
  | { kind: "solid"; color: Color }
  | { kind: "fade"; angle: number; from: Stop; to: Stop }
  | { kind: "slash"; color: Color; width: number; gap: number };
export const Background = {
  solid: (color: Color): Background => ({ kind: "solid", color }),
  stop: (color: Color, at: number): Stop => ({ color, at }),
  linear_gradient: (angle: number, from: Stop, to: Stop): Background => ({
    kind: "fade",
    angle,
    from,
    to,
  }),
  pattern_slash: (color: Color, width: number, gap: number): Background => ({
    kind: "slash",
    color,
    width,
    gap,
  }),
};

let paints = 0;
/** The SVG definition behind a paint that isn't one color. */
function definition(id: string, paint: Exclude<Background, { kind: "solid" }>): string {
  if (paint.kind === "fade") {
    const a = ((paint.angle - 90) * Math.PI) / 180;
    const [x, y] = [Math.cos(a) / 2, Math.sin(a) / 2];
    const stop = (s: Stop): string => `<stop offset="${s.at}" stop-color="${s.color}"/>`;
    return `<linearGradient id="${id}" x1="${0.5 - x}" y1="${0.5 - y}" x2="${0.5 + x}" y2="${0.5 + y}">${stop(paint.from)}${stop(paint.to)}</linearGradient>`;
  }
  // Herdr counts the width and the gap along the edge of the box, across the slant.
  const every = (paint.width + paint.gap) * Math.SQRT1_2;
  const half = (paint.width * Math.SQRT1_2) / 2;
  const stripe = (x: number): string =>
    `<rect x="${x}" width="${half}" height="${every}" fill="${paint.color}"/>`;
  return `<pattern id="${id}" width="${every}" height="${every}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">${stripe(0)}${stripe(every - half)}</pattern>`;
}

/** Draws a path in `node`, over its whole box. */
export function drawPath(node: HTMLElement, path: Path, paint: Background): void {
  const key = JSON.stringify([path, paint]);
  if (node.dataset.path === key) return;
  node.dataset.path = key;
  const id = `paint-${++paints}`;
  const fill = paint.kind === "solid" ? paint.color : `url(#${id})`;
  const defs = paint.kind === "solid" ? "" : `<defs>${definition(id, paint)}</defs>`;
  // Stripes in a shape that stretches would stretch too: its box takes them instead.
  const boxed = path.stretches && paint.kind === "slash";
  const view = path.stretches && !boxed ? ' viewBox="0 0 100 100" preserveAspectRatio="none"' : "";
  const dash = path.dash === null ? "" : ` stroke-dasharray="${path.dash.join(" ")}"`;
  const shape = boxed
    ? `<rect width="100%" height="100%" fill="${fill}"/>`
    : path.stroke === null
      ? `<path d="${path.d}" fill="${fill}"/>`
      : `<path d="${path.d}" fill="none" stroke="${fill}" stroke-width="${path.stroke}"${dash} stroke-linejoin="round"/>`;
  node.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"${view} style="display:block;overflow:visible">${defs}${shape}</svg>`;
}
