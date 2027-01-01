// What the speed bar's looks share: their band, the part of it up to the speed,
// layers that fade into each other, and pictures made of blocks.

import { Background, div, PathBuilder, type Color, type NativeElement, type Path } from "gpui-kit";
import type { Level } from "../core/model.ts";
import {
  FADE_MS,
  passing,
  type Accent,
  type SceneLook,
  type SceneState,
  type Span,
} from "../core/scenes.ts";
import type { Child, Keep } from "./kept.ts";
import { follow, responseOf } from "./parts.ts";
import { alpha, isLight, mix, MONO, over, type Palette } from "./theme.ts";
import { RADIUS, SIZE } from "./tokens.ts";

export interface SceneSpec {
  id: string;
  width: number;
  height: number;
  /** How far along the scale the speed is, 0–1. */
  fraction: number;
  /** Where the speed limit is on it; null without one. */
  limitFraction: number | null;
  /** How hard the picture goes, 0–1.25. */
  energy: number;
  state: SceneState;
  /** What's behind the picture: it rounds its corners. */
  behind: Color;
  p: Palette;
  /** Makes parts of the picture, that Herdr keeps. Its size and its colors are always known to them. */
  keep: Keep;
}

/** What a picture shows that doesn't change with the speed. */
export const STILL: SceneLook = { pace: 0, level: "ok", moves: false, runner: null };

/**
 * A part of the picture, as large as what it's in. It's drawn again only when
 * something in `on` changes, so that has to be all it depends on, next to the
 * picture's size and colors. (web/kept.test.ts tells when something's missing.)
 */
export function part(
  s: SceneSpec,
  id: string,
  on: readonly unknown[],
  draw: () => readonly Child[],
): Child {
  return s.keep(id, on, () =>
    div()
      .absolute()
      .top(0)
      .left(0)
      .size_full()
      .children([...draw()]),
  );
}

/**
 * A long row of the same, in parts of `size` each: so none of them takes long to
 * draw, and only those are drawn again in which one of `list` has changed.
 */
export function row<T>(
  s: SceneSpec,
  id: string,
  size: number,
  list: readonly T[],
  draw: (some: readonly T[], from: number) => readonly Child[],
  on: readonly unknown[] = [],
): Child[] {
  const parts: Child[] = [];
  for (let from = 0; from < list.length; from += size) {
    const some = list.slice(from, from + size);
    parts.push(part(s, `${id}-${from / size}`, [some, ...on], () => draw(some, from)));
  }
  return parts;
}

/** A part for each finished request that's on its way. */
export function forEach(
  s: SceneSpec,
  id: string,
  draw: (a: Accent) => readonly Child[],
  on: readonly unknown[] = [],
): Child[] {
  return s.state.accents.map((a) => part(s, `${id}-${a.slot}`, [a, ...on], () => draw(a)));
}

/** White on the water, and on whatever else shines. */
export const SHINE: Color = "#ffffffb0";

/** A picture's color: the accent while all is well, amber near the speed limit, red past it. */
export function tint(p: Palette, level: Level): Color {
  return level === "crit" ? p.crit : level === "warn" ? p.warn : p.accent;
}

/** Five colors for what's just pretty: lights and fireworks. */
export function party(p: Palette): readonly Color[] {
  const far = isLight(p) ? "#000000" : "#ffffff";
  return [p.accent, p.ok, mix("#a06be0", far, 0.25), p.warn, mix("#e8647f", far, 0.25)];
}

/**
 * The four corners outside a rounded box. Herdr clips to rectangles, so they're
 * painted over what's in the box, in the color behind it.
 */
function corners(w: number, h: number, r: number): Path {
  return PathBuilder.fill()
    .move_to(0, 0)
    .line_to(r, 0)
    .arc_to(r, r, 0, false, false, 0, r)
    .close()
    .move_to(w, 0)
    .line_to(w, r)
    .arc_to(r, r, 0, false, false, w - r, 0)
    .close()
    .move_to(w, h)
    .line_to(w - r, h)
    .arc_to(r, r, 0, false, false, w, h - r)
    .close()
    .move_to(0, h)
    .line_to(0, h - r)
    .arc_to(r, r, 0, false, false, r, h)
    .close()
    .build();
}

/** A path that fills whatever box it's drawn in. */
export function filled(): Path {
  return PathBuilder.fill()
    .move_to("0%", "0%")
    .line_to("100%", "0%")
    .line_to("100%", "100%")
    .line_to("0%", "100%")
    .close()
    .build();
}

/** A shape as large as what it's in. */
export function painted(path: Path, paint: Color | Background): NativeElement {
  return window.paint_path(path, paint).absolute().top(0).left(0).size_full();
}

/**
 * A box that gets from one strength of a color to another, from left to right:
 * between `start` and `end`, 0–1 of its width.
 */
export function fade(color: Color, from: string, to: string, start = 0, end = 1): NativeElement {
  return painted(
    filled(),
    Background.linear_gradient(
      90,
      Background.stop(alpha(color, from), start),
      Background.stop(alpha(color, to), end),
    ),
  );
}

/** What every picture has: its ground, and round corners. */
export function band(s: SceneSpec, picture: readonly Child[]): NativeElement {
  const { width: w, height: h, p } = s;
  const el = div()
    // Another width is another picture: nothing glides along while the column is resized.
    .id(`${s.id}-${w}`)
    .relative()
    .flex_none()
    .w(w)
    .h(h)
    .rounded(RADIUS.md)
    .overflow_hidden()
    .bg(p.hover)
    .children([...picture]);
  // A color you can see through would leave a mark on the corners instead.
  return s.behind.length > 7
    ? el
    : el.child(part(s, "corners", [], () => [painted(corners(w, h, RADIUS.md), s.behind)]));
}

/**
 * The first `width` px of the picture. Its edge glides along, with whatever
 * comes at the end of it: at low speeds that's still in sight while the edge is
 * already left of the picture, so `width` can be less than nothing.
 */
export function upTo(
  s: SceneSpec,
  id: string,
  width: number,
  picture: readonly Child[],
): NativeElement {
  const { width: w, height: h, p } = s;
  const out = 80 * (h / SIZE.band);
  return follow(
    div()
      .id(id)
      .absolute()
      .top(0)
      .left(-out)
      .w(Math.max(0, out + width))
      .h(h)
      .overflow_hidden()
      .child(
        div()
          .absolute()
          .top(0)
          .left(out)
          .w(w)
          .h(h)
          .children([...picture]),
      ),
    "width",
    p,
  );
}

/** How soft an edge at the speed is, px in a picture 36 px high. */
const SOFT = 44;

/** A line or an area in `color` that ends softly at `x`, and glides there. */
export function softly(
  s: SceneSpec,
  id: string,
  x: number,
  color: Color,
  strength: string,
): NativeElement {
  const { width: w, height: h, p } = s;
  const soft = (SOFT * h) / SIZE.band / w;
  return follow(
    div()
      .id(id)
      .absolute()
      .top(0)
      .left(x - w)
      .w(w)
      .h_full()
      .child(fade(color, strength, "00", 1 - soft)),
    "left",
    p,
  );
}

/** What's beyond the speed gets paler: a veil in the ground's color, softly from `x` on. */
export function veil(s: SceneSpec, x: number, strength = "b0"): NativeElement {
  const { width: w, height: h, p } = s;
  const soft = (SOFT * h) / SIZE.band;
  return follow(
    div()
      .id(`${s.id}-veil`)
      .absolute()
      .top(0)
      .left(x - soft)
      .w(w + soft)
      .h(h)
      .child(fade(over(s.behind, p.hover), "00", strength, 0, soft / (w + soft))),
    "left",
    p,
  );
}

/** How far along the scale the picture has to be drawn: a glide back still shows what's beyond the speed. */
export function reachOf(s: SceneSpec): number {
  return Math.max(s.fraction, s.state.reach);
}

/**
 * When the glide to the speed is between two places, for a change of what's
 * there: so it comes or goes as the speed passes. Px in a picture 36 px high.
 */
export function asItPasses(s: SceneSpec, a: number, b: number): Span {
  const wide = (s.width * SIZE.band) / s.height;
  const glide = { from: wide * s.state.from, to: wide * s.fraction, response: responseOf(s.p) };
  const span = passing([a, b], glide);
  return { delay: span?.delay ?? 0, duration: Math.max(250, span?.duration ?? 500) };
}

/** Adds a circle to a path, or an ellipse. */
export function round(
  path: PathBuilder,
  x: number,
  y: number,
  across: number,
  down = across,
): PathBuilder {
  return path
    .move_to(x - across, y)
    .arc_to(across, down, 0, true, true, x + across, y)
    .arc_to(across, down, 0, true, true, x - across, y)
    .close();
}

/** Adds a box to a path. */
export function block(
  path: PathBuilder,
  x: number,
  y: number,
  width: number,
  height: number,
): PathBuilder {
  return path
    .move_to(x, y)
    .line_to(x + width, y)
    .line_to(x + width, y + height)
    .line_to(x, y + height)
    .close();
}

/** After how many px hills come round again. */
export const HILLS = 240;

/** Hills from one end to the other, and one round more; `size` px high at most, and `late` tells them apart. */
export function hills(s: SceneSpec, base: number, size: number, late: number): Path {
  const z = s.height / SIZE.band;
  const end = s.width / z + HILLS;
  let path = PathBuilder.fill().move_to(0, s.height);
  for (let x = 0; x <= end + 6; x += 6) {
    const u = (2 * Math.PI * x) / HILLS + late;
    path = path.line_to(
      x * z,
      (base - size * (0.5 + 0.3 * Math.sin(u) + 0.2 * Math.sin(3 * u + 1))) * z,
    );
  }
  return path
    .line_to((end + 6) * z, s.height)
    .close()
    .build();
}

/** Where the stars are, and every third one is as large. */
const STARS = [
  [31, 5],
  [58, 11],
  [83, 3],
  [112, 8],
  [139, 4],
  [166, 13],
  [188, 2],
  [214, 9],
  [243, 5],
  [268, 12],
  [291, 3],
  [322, 8],
  [347, 4],
  [369, 12],
  [388, 3],
  [431, 13],
  [457, 5],
  [480, 9],
] as const;

/** The sky at night, over what sleeps. */
export function stars(s: SceneSpec): NativeElement {
  const z = s.height / SIZE.band;
  let path = PathBuilder.fill();
  for (const [i, [x, y]] of STARS.entries())
    if (x * z < s.width) path = round(path, x * z, y * z, (0.5 + 0.2 * (i % 3)) * z);
  return painted(path.build(), alpha(s.p.foreground, isLight(s.p) ? "33" : "66"));
}

/** A layer that's there while `shows`; it fades in and out, with animations off at once. */
export function layer(s: SceneSpec, id: string, shows: boolean): NativeElement {
  const el = div()
    .id(id)
    .absolute()
    .top(0)
    .left(0)
    .size_full()
    .opacity(shows ? 1 : 0);
  return s.p.glide > 0 ? el.transition("opacity", { duration: FADE_MS, easing: "linear" }) : el;
}

/**
 * The two layers a change of pace or color fades between. An empty one costs
 * nothing. With `on`, what's in them are parts that depend on that, and on their look.
 */
export function layers(
  s: SceneSpec,
  id: string,
  draw: (look: SceneLook, i: number) => readonly Child[],
  on?: readonly unknown[],
): NativeElement[] {
  return s.state.layers.map((look, i) => {
    const el = layer(s, `${id}-${i}`, s.state.front === i);
    if (look === null) return el;
    return on === undefined
      ? el.children([...draw(look, i)])
      : el.child(part(s, `${id}-${i}`, [look, ...on], () => draw(look, i)));
  });
}

/** The size of blocks two lines of which fill a picture. */
export interface Grid {
  font: number;
  /** A block's width, and a line's height. */
  cell: number;
  line: number;
  /** An eighth of a line: a block's smallest step. */
  step: number;
}

export function gridOf(height: number): Grid {
  const z = height / SIZE.band;
  // Geist Mono's blocks are 0.6 em wide and 1.3 em high.
  return { font: 14 * z, cell: 8.4 * z, line: 18.2 * z, step: 2.275 * z };
}

/** A line of blocks; `list` plays when it moves, and its first frame stands still otherwise. */
export function blocks(
  list: string[],
  ms: number,
  moves: boolean,
  color: Color,
  top: number,
  g: Grid,
): NativeElement {
  const el = div()
    .absolute()
    .left(0)
    .top(top)
    .h(g.line)
    .font_family(MONO)
    .text_size(g.font)
    .line_height(`${g.line}px`)
    .text_color(color)
    .whitespace_nowrap();
  return moves ? el.frames(list, ms) : el.child(list[0] ?? "");
}
