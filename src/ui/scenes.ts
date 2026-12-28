// The speed bar's moving looks: a band as wide as the plain bar, but higher,
// that fills to the speed on the same scale, with the speed limit's red line
// and the stripes beyond it. Herdr plays every motion by itself (text frames,
// loops, glides), so a picture costs no redraws of its own.

import { Background, div, PathBuilder, type Color, type NativeElement, type Path } from "gpui-kit";
import { markLeft } from "../core/bars.ts";
import type { Level } from "../core/model.ts";
import {
  CREST_COLUMNS,
  FADE_MS,
  SEA_MS,
  seaCrest,
  seaFrames,
  seaLift,
  type Accent,
  type BlockFrames,
  type SceneLook,
  type SceneState,
  type SpeedStyle,
} from "../core/scenes.ts";
import { glide } from "./parts.ts";
import { alpha, MONO, type Palette } from "./theme.ts";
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
}

/** White on the water, and on whatever else shines. */
const SHINE: Color = "#ffffffb0";

/** A picture's color: the accent while all is well, amber near the speed limit, red past it. */
function tint(p: Palette, level: Level): Color {
  return level === "crit" ? p.crit : level === "warn" ? p.warn : p.accent;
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

/** What every picture has: its ground, the stripes past the speed limit under it, and the red line over it. */
function band(s: SceneSpec, picture: readonly NativeElement[]): NativeElement {
  const { width: w, height: h, limitFraction, p } = s;
  const limit = limitFraction === null ? null : Math.round(w * Math.min(1, limitFraction));
  let el = div()
    .id(s.id)
    .relative()
    .flex_none()
    .w(w)
    .h(h)
    .rounded(RADIUS.md)
    .overflow_hidden()
    .bg(p.hover);
  if (limit !== null && limit < w) {
    const box = PathBuilder.fill()
      .move_to("0%", "0%")
      .line_to("100%", "0%")
      .line_to("100%", "100%")
      .line_to("0%", "100%")
      .close()
      .build();
    el = el.child(
      window
        .paint_path(box, Background.pattern_slash(alpha(p.crit, "44"), 2, 6))
        .absolute()
        .top(0)
        .left(limit)
        .w(w - limit)
        .h(h),
    );
  }
  el = el.children([...picture]);
  if (limitFraction !== null) {
    el = el.child(
      glide(
        div()
          .absolute()
          .top(0)
          .left(markLeft(w, RADIUS.md * 2, limitFraction))
          .w(2)
          .h(h)
          .bg(p.crit),
        "left",
        p,
      ),
    );
  }
  // A color you can see through would leave a mark on the corners instead.
  return s.behind.length > 7
    ? el
    : el.child(
        window
          .paint_path(corners(w, h, RADIUS.md), s.behind)
          .absolute()
          .top(0)
          .left(0)
          .w(w)
          .h(h),
      );
}

/** The part of the picture up to the speed, which glides along with it. */
function upTo(s: SceneSpec, id: string, picture: readonly NativeElement[]): NativeElement {
  return glide(
    div()
      .id(id)
      .absolute()
      .top(0)
      .left(0)
      .w(Math.round(s.width * s.fraction))
      .h(s.height)
      .overflow_hidden()
      .children([...picture]),
    "width",
    s.p,
  );
}

/** The two layers a change of pace or color fades between. An empty one costs nothing. */
function layers(
  s: SceneSpec,
  id: string,
  draw: (look: SceneLook) => readonly NativeElement[],
): NativeElement[] {
  return s.state.layers.map((look, i) => {
    const el = div()
      .id(`${id}-${i}`)
      .absolute()
      .top(0)
      .left(0)
      .size_full()
      .opacity(s.state.front === i ? 1 : 0)
      .transition("opacity", { duration: FADE_MS, easing: "linear" });
    return look === null ? el : el.children([...draw(look)]);
  });
}

/** The size of blocks two lines of which fill a picture. */
interface Grid {
  font: number;
  /** A block's width, and a line's height. */
  cell: number;
  line: number;
  /** An eighth of a line: a block's smallest step. */
  step: number;
}

function gridOf(height: number): Grid {
  const z = height / SIZE.band;
  // Geist Mono's blocks are 0.6 em wide and 1.3 em high.
  return { font: 14 * z, cell: 8.4 * z, line: 18.2 * z, step: 2.275 * z };
}

/** A line of blocks; `list` plays when it moves, and its first frame stands still otherwise. */
function blocks(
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

// ---- Tide -------------------------------------------------------------------

/** How long the big wave takes from one end to the other. */
const CREST_MS = 2000;

/** Two lines of water, white where it's high, and more water under them for when they're raised. */
function water(
  f: BlockFrames,
  moves: boolean,
  color: Color,
  height: number,
  g: Grid,
): NativeElement[] {
  const low = height - g.line;
  return [
    blocks(f.low, SEA_MS, moves, color, low, g),
    blocks(f.high, SEA_MS, moves, color, low - g.line, g),
    blocks(f.foam, SEA_MS, moves, SHINE, low - g.line, g),
  ];
}

function tide(s: SceneSpec): NativeElement {
  const { height: h, p, state } = s;
  const g = gridOf(h);
  const columns = Math.ceil(s.width / g.cell) + 1;
  const front = state.layers[state.front];
  const pace = front?.pace ?? 0;
  const level = front?.level ?? "ok";
  const crest = (a: Accent): NativeElement => {
    const width = CREST_COLUMNS * g.cell;
    return div()
      .id(`crest-${a.id}`)
      .absolute()
      .top(0)
      .left(a.first ? -width : s.width)
      .w(width)
      .h(h)
      .transition("left", { duration: CREST_MS, easing: "linear" })
      .children(water(seaCrest(a.size, pace), false, tint(p, level), h, g));
  };
  const rest = seaFrames(columns, "rest").low;
  return band(s, [
    blocks(rest, SEA_MS, front?.moves ?? false, alpha(p.accent, "33"), h - g.line, g),
    upTo(s, "tide-lit", [
      glide(
        div()
          .id("tide-sea")
          .absolute()
          .left(0)
          .top(-seaLift(s.energy, pace) * g.step)
          .w(s.width)
          .h(h)
          .children([
            ...layers(s, "tide-layer", (look) => [
              ...water(seaFrames(columns, look.pace), look.moves, tint(p, look.level), h, g),
              div()
                .absolute()
                .left(0)
                .top(h)
                .w_full()
                .h(8 * g.step)
                .bg(tint(p, look.level)),
            ]),
            ...state.accents.map(crest),
          ]),
        "top",
        p,
      ),
    ]),
  ]);
}

/** The moving look `style`; null for the plain bar. */
export function scene(style: SpeedStyle, s: SceneSpec): NativeElement | null {
  switch (style) {
    case "tide":
      return tide(s);
    default:
      return null;
  }
}
