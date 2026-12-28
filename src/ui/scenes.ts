// The speed bar's moving looks: a band as wide as the plain bar, but higher,
// that fills to the speed on the same scale. Herdr plays every motion by
// itself (text frames, loops, glides), so a picture costs no redraws of its own.

import { Background, div, PathBuilder, type Color, type NativeElement, type Path } from "gpui-kit";
import type { Level } from "../core/model.ts";
import { NEAR_LIMIT } from "../core/pace.ts";
import {
  CREST_COLUMNS,
  dancingBars,
  FADE_MS,
  fireEnd,
  FLAME_STEP,
  flames,
  heartLine,
  FLIGHT_MS,
  landscape,
  LAST_COLUMNS,
  lastFlames,
  lastWave,
  lastWaveAt,
  lowSea,
  rowSink,
  SEA_MS,
  seaCrest,
  seaEnd,
  seaFrames,
  seaLift,
  seaStand,
  sparksOf,
  STAR_MS,
  starRows,
  SWELL,
  swellAt,
  waveAt,
  waveSway,
  waveTop,
  type Accent,
  type BlockFrames,
  type DancingBar,
  type Flame,
  type FlameRow,
  type Pace,
  type SceneLook,
  type SceneState,
  type SpeedStyle,
  type WaveLayer,
} from "../core/scenes.ts";
import { follow } from "./parts.ts";
import { alpha, mix, MONO, over, type Palette } from "./theme.ts";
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

/** A path that fills whatever box it's drawn in. */
function filled(): Path {
  return PathBuilder.fill()
    .move_to("0%", "0%")
    .line_to("100%", "0%")
    .line_to("100%", "100%")
    .line_to("0%", "100%")
    .close()
    .build();
}

/** A shape as large as what it's in. */
function painted(path: Path, paint: Color | Background): NativeElement {
  return window.paint_path(path, paint).absolute().top(0).left(0).size_full();
}

/** A box that gets from one strength of a color to another, from left to right. */
function fade(color: Color, from: string, to: string): NativeElement {
  return painted(
    filled(),
    Background.linear_gradient(
      90,
      Background.stop(alpha(color, from), 0),
      Background.stop(alpha(color, to), 1),
    ),
  );
}

/** What every picture has: its ground, and round corners. */
function band(s: SceneSpec, picture: readonly NativeElement[]): NativeElement {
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

/**
 * The first `width` px of the picture. Its edge glides along, with whatever
 * comes at the end of it: at low speeds that's still in sight while the edge is
 * already left of the picture, so `width` can be less than nothing.
 */
function upTo(
  s: SceneSpec,
  id: string,
  width: number,
  picture: readonly NativeElement[],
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

/** How far along the scale the picture has to be drawn: a glide back still shows what's beyond the speed. */
function reachOf(s: SceneSpec): number {
  return Math.max(s.fraction, s.state.reach);
}

/**
 * The two layers a change of pace or color fades between; with animations off
 * it changes at once. An empty one costs nothing.
 */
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
      .opacity(s.state.front === i ? 1 : 0);
    const layer =
      s.p.glide > 0 ? el.transition("opacity", { duration: FADE_MS, easing: "linear" }) : el;
    return look === null ? layer : layer.children([...draw(look)]);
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
  const { width: w, height: h, p, state } = s;
  const g = gridOf(h);
  const columns = Math.ceil(w / g.cell) + 1;
  const front = state.layers[state.front];
  const pace = front?.pace ?? 0;
  const level = front?.level ?? "ok";
  const lift = Math.round(seaLift(s.energy, pace)) * g.step;
  /** Water at the height that goes with the speed, which it glides to. */
  const sea = (id: string, frames: (pace: Pace) => BlockFrames) =>
    follow(
      div()
        .id(id)
        .absolute()
        .left(0)
        .top(-lift)
        .size_full()
        .children(
          layers(s, `${id}-layer`, (look) => [
            ...water(frames(look.pace), look.moves, tint(p, look.level), h, g),
            div()
              .absolute()
              .left(0)
              .top(h)
              .w_full()
              .h(8 * g.step)
              .bg(tint(p, look.level)),
          ]),
        ),
      "top",
      p,
    );
  // The sea goes up to the crest of its last wave. All in whole columns, so that they line up.
  const last = lastWave(s.fraction, w / g.cell, LAST_COLUMNS);
  const long = Math.max(2, Math.round(last.to - last.from));
  const from = Math.round(last.to) - long;
  const crest = Math.round(last.crest - last.to + long) + from;
  /** The big wave of a finished request. It goes down as it gets to the last one. */
  const big = (a: Accent): NativeElement => {
    const width = CREST_COLUMNS * g.cell;
    // When its middle is at a column.
    const when = (x: number) => CREST_MS * Math.max(0, (x * g.cell + width / 2) / (w + width));
    const down = when(crest - CREST_COLUMNS / 2);
    return div()
      .id(`crest-${a.id}`)
      .absolute()
      .top(a.first || s.fraction >= 1 ? -lift : h)
      .left(a.first ? -width : w)
      .w(width)
      .h(h)
      .transition("left", { duration: CREST_MS, easing: "linear" })
      .transition("top", {
        delay: down,
        duration: Math.max(1, when(last.to - 2) - down),
        easing: "ease-in",
      })
      .children(water(seaCrest(a.size, pace), false, tint(p, level), h, g));
  };
  return band(s, [
    blocks(lowSea(columns), SEA_MS, front?.moves ?? false, alpha(p.accent, "33"), h - g.line, g),
    // Behind the sea, so that they go down in it.
    ...state.accents.map(big),
    upTo(s, "tide-lit", crest * g.cell, [sea("tide-sea", (at) => seaFrames(columns, at))]),
    follow(
      div()
        .id("tide-last")
        .absolute()
        .top(0)
        .left(from * g.cell)
        .w(long * g.cell)
        .h(h)
        .child(sea("tide-end", (at) => seaEnd(long, at))),
      "left",
      p,
    ),
  ]);
}

// ---- Flight -----------------------------------------------------------------

/** The plane, nose to the right, around its middle: its body and tail, then its wings. */
const BODY: readonly number[][] = [
  [-10, -2.7, 5, -3.2, 9, -2.7],
  [12.6, -2.2, 14.6, -0.8, 14.6, 0.3],
  [14.6, 1.7, 12, 2.6, 9, 2.7],
];
const TAIL = [-13, -0.4, -16, -7, -12.8, -7, -7.4, -1.4] as const;
const WINGS = [
  [4, 0.9, -5, 7, -8.2, 7, -2.8, 0.9],
  [-10.6, 0, -15.4, 2.6, -13.4, 2.6, -8.4, 0.4],
] as const;
/** The box the plane is drawn in, and how far its nose points up. */
const PLANE = { width: 34, height: 20, tilt: -0.05 } as const;

/** The plane's two paths, `z` times its size. */
function planePaths(z: number): { body: Path; wings: Path } {
  const [cos, sin] = [Math.cos(PLANE.tilt), Math.sin(PLANE.tilt)];
  const at = (x: number, y: number): [number, number] => [
    z * (PLANE.width / 2 + x * cos - y * sin),
    z * (PLANE.height / 2 + x * sin + y * cos),
  ];
  const shape = (b: PathBuilder, points: readonly number[]) => {
    let next = b.move_to(...at(points[0] ?? 0, points[1] ?? 0));
    for (let i = 2; i < points.length; i += 2)
      next = next.line_to(...at(points[i] ?? 0, points[i + 1] ?? 0));
    return next.close();
  };
  const curve = (
    b: PathBuilder,
    [ax = 0, ay = 0, bx = 0, by = 0, x = 0, y = 0]: readonly number[],
  ) => b.cubic_bezier_to(...at(x, y), ...at(ax, ay), ...at(bx, by));
  let body = PathBuilder.fill().move_to(...at(-13, 0));
  for (const c of BODY) body = curve(body, c);
  body = curve(body.line_to(...at(-8, 2.1)), [-11, 1.9, -13, 1, -13, 0]).close();
  let wings = PathBuilder.fill();
  for (const w of WINGS) wings = shape(wings, w);
  return { body: shape(body, TAIL).build(), wings: wings.build() };
}

function flight(s: SceneSpec): NativeElement {
  const { width: w, height: h, p, state } = s;
  const g = gridOf(h);
  const z = h / SIZE.band;
  const land = landscape(Math.ceil(w / g.cell) + 1);
  const level = state.layers[state.front]?.level ?? "ok";
  const color = tint(p, level);
  // Its nose is at the speed; at nothing it waits at the left, all of it in sight.
  const nose = Math.min(w - 4 * z, Math.max(33 * z, w * s.fraction));
  const y = h * 0.36;
  // A finished request's push: up and ahead with a brighter trail, then back.
  const push = state.accents.at(-1);
  const kick = push?.first === true ? push.size : 0;
  const how =
    kick > 0
      ? ({ duration: 170, easing: "ease-out" } as const)
      : ({ duration: 900, easing: "ease-in-out" } as const);
  const trail = (id: string, height: number) =>
    follow(
      div()
        .id(id)
        .absolute()
        // From a bit outside, so that a push doesn't show where it begins.
        .left(-10 * z)
        .top(y - height / 2)
        .h(height)
        .w(nose - 14 * z)
        .child(fade(color, "10", "f0")),
      "width",
      p,
    );
  const { body, wings } = planePaths(z);
  const hull = level === "crit" ? p.crit : p.foreground;
  const plane = follow(
    div()
      .id("flight-plane")
      .absolute()
      .left(nose - (PLANE.width / 2 + 14.6) * z)
      .top(y - (PLANE.height / 2) * z)
      .w(PLANE.width * z)
      .h(PLANE.height * z)
      .child(painted(body, hull))
      .child(
        painted(
          wings,
          level === "crit" ? mix(p.crit, "#000000", 0.25) : mix(p.foreground, p.accent, 0.5),
        ),
      ),
    "left",
    p,
  );
  return band(s, [
    ...layers(s, "flight-layer", (look) => {
      const line = (list: string[], paint: Color, bottom: number) =>
        blocks(list, FLIGHT_MS[look.pace], look.moves, paint, bottom - g.line, g);
      return [
        line(land.clouds, p.border, h * 0.56),
        line(land.far, alpha(p.accent, "3d"), h),
        line(land.near, alpha(p.accent, "6b"), h),
      ];
    }),
    div()
      .id("flight-push")
      .absolute()
      .left(8 * z * kick)
      .top(-4 * z * kick)
      .w(w)
      .h(h)
      .transition("left", how)
      .transition("top", how)
      .child(trail("flight-trail", 2.8 * z))
      .child(
        div()
          .id("flight-burst")
          .absolute()
          .top(0)
          .left(0)
          .size_full()
          .opacity(kick)
          .transition("opacity", how)
          .child(trail("flight-flame", 6 * z)),
      )
      .child(plane),
  ]);
}

// ---- Fire -------------------------------------------------------------------

/** One flame, as large as what it's in. */
const TONGUE = PathBuilder.fill()
  .move_to("0%", "100%")
  .cubic_bezier_to("50%", "0%", "0%", "55%", "45%", "45%")
  .cubic_bezier_to("100%", "100%", "62%", "45%", "100%", "55%")
  .close()
  .build();

/** The flames' colors, from the back to the front. Gas burns blue, whatever a theme's accent is. */
function flameColors(p: Palette, level: Level): readonly [Color, Color, Color] {
  if (level === "crit") return [p.crit, mix(p.crit, "#ffc84a", 0.6), "#ffe496"];
  if (level === "warn")
    return [mix(p.warn, "#c0561a", 0.5), mix(p.warn, "#ffc860", 0.5), "#ffe9b0"];
  return ["#4276cc", "#91b6ee", "#dae8ff"];
}

/** The burner's holes, along the bottom. */
function burner(w: number, h: number, z: number): Path {
  let path = PathBuilder.fill();
  for (let x = 5 * z; x < w; x += FLAME_STEP * z) {
    path = path
      .move_to(x, h - 3 * z)
      .line_to(x + 2 * z, h - 3 * z)
      .line_to(x + 2 * z, h - z)
      .line_to(x, h - z)
      .close();
  }
  return path.build();
}

/** Room for the flames that travel with the fire's end, px in a picture of the full height. */
const LAST = { from: 52, width: 64 } as const;

/** Flames of a row, `grow` times as tall, `from` px on. */
function drawFlames(
  s: SceneSpec,
  look: SceneLook,
  row: FlameRow,
  list: readonly Flame[],
  from = 0,
  grow = 1,
): NativeElement[] {
  const { height: h, p } = s;
  const z = h / SIZE.band;
  const color = flameColors(p, look.level)[row];
  return list.map((f, i) => {
    const [low, high] = [f.low * grow * h, f.high * grow * h];
    const flame = window
      .paint_path(TONGUE, color)
      .absolute()
      .left((from + f.x - f.width / 2) * z)
      .bottom(-h * grow * f.sunk)
      .w(f.width * z)
      .h(low + (high - low) * 0.6);
    // Neighbors start at opposite ends, so that they never rise all at once.
    const [a, b] = i % 2 === 0 ? [low, high] : [high, low];
    return look.moves ? flame.loop("height", { from: a, to: b, period: f.period }) : flame;
  });
}

function fire(s: SceneSpec): NativeElement {
  const { width: w, height: h, p, state } = s;
  const z = h / SIZE.band;
  const look = state.layers[state.front] ?? null;
  const pace = look?.pace ?? 0;
  const color = flameColors(p, look?.level ?? "ok")[1];
  const end = fireEnd((w * s.fraction) / z);
  const reach = fireEnd((w * reachOf(s)) / z);
  // A finished request fades taller flames in and out, and sends sparks up.
  const flare = state.accents.at(-1);
  const rises = flare?.first === true;
  const spark = (a: Accent, i: number) =>
    div()
      .id(`spark-${a.id}-${i}`)
      .absolute()
      .left(w * s.fraction * (0.08 + 0.1 * i))
      .top(a.first ? h * 0.8 : h * 0.4 - (12 + 8 * (i % 4)) * z)
      .w(2 * z)
      .h(2 * z)
      .bg(color)
      .opacity(a.first ? 1 : 0)
      .transition("top", { duration: 900, easing: "ease-out" })
      .transition("opacity", { duration: 900, easing: "ease-in" });
  /** Flames in every look there is now, and the flare's. Only those in sight: Herdr has to draw each. */
  const burning = (row: FlameRow, list: (pace: Pace) => readonly Flame[], from = 0) => [
    ...layers(s, "flames", (l) => drawFlames(s, l, row, list(l.pace), from)),
    div()
      .id("flare")
      .absolute()
      .top(0)
      .left(0)
      .size_full()
      .opacity(rises ? 1 : 0)
      .transition("opacity", {
        duration: rises ? 170 : 900,
        easing: rises ? "ease-out" : "ease-in-out",
      })
      .children(
        flare === undefined || look === null
          ? []
          : drawFlames(s, look, row, list(pace), from, 1 + 0.7 * flare.size),
      ),
  ];
  const rows = ([0, 1, 2] as const).map((row) =>
    follow(
      div()
        .id(`fire-${row}`)
        .absolute()
        .left(0)
        .top(h * rowSink(row, s.energy, pace))
        .w(w)
        .h(h)
        .child(
          upTo(
            s,
            "fire-lit",
            // Up to the middle of the first flame that travels with the end: that hides the cut.
            (end + (lastFlames(row, pace)[0]?.x ?? 0)) * z,
            burning(row, (at) => flames(row, reach, at)),
          ),
        )
        .child(
          follow(
            div()
              .id("fire-end")
              .absolute()
              .top(0)
              .left((end - LAST.from) * z)
              .w(LAST.width * z)
              .h(h)
              .children(burning(row, (at) => lastFlames(row, at), LAST.from)),
            "left",
            p,
          ),
        ),
      "top",
      p,
    ),
  );
  return band(s, [
    painted(burner(w, h, z), alpha(p.foreground, "22")),
    ...state.accents.flatMap((a) =>
      Array.from({ length: sparksOf(a.size) }, (_, i) => spark(a, i)),
    ),
    ...rows,
  ]);
}

// ---- Equalizer --------------------------------------------------------------

function equalizer(s: SceneSpec): NativeElement {
  const { width: w, height: h, fraction, limitFraction, p, state } = s;
  const z = h / SIZE.band;
  const pace = state.layers[state.front]?.pace ?? 0;
  // A bar's color goes by its place on the scale.
  const color = (at: number): Color => {
    if (limitFraction === null || at <= limitFraction * NEAR_LIMIT) return p.ok;
    return at > limitFraction ? p.crit : p.warn;
  };
  let rest = PathBuilder.fill();
  for (const { x, width, rest: high } of dancingBars(w, h, pace)) {
    const r = high / 2;
    rest = rest
      .move_to(x + r, h - high)
      .line_to(x + width - r, h - high)
      .arc_to(r, r, 0, false, true, x + width - r, h)
      .line_to(x + r, h)
      .arc_to(r, r, 0, false, true, x + r, h - high)
      .close();
  }
  // A finished request lifts a second set of bars over the dancing ones.
  const hit = state.accents.at(-1);
  const rises = hit?.first === true;
  const bar = (b: DancingBar, height: number) =>
    div()
      .absolute()
      .left(b.x)
      .bottom(0)
      .w(b.width)
      .h(height)
      .rounded(2 * z)
      .bg(color(b.at));
  const lit = (look: SceneLook) =>
    dancingBars(w, h, look.pace)
      .filter((b) => b.at < reachOf(s))
      .map((b, i) => {
        const el = bar(b, b.low + (b.high - b.low) * 0.6);
        const [from, to] = i % 2 === 0 ? [b.low, b.high] : [b.high, b.low];
        return look.moves ? el.loop("height", { from, to, period: b.period }) : el;
      });
  const under = dancingBars(w, h, pace).filter((b) => b.at < fraction);
  const last = under.at(-1);
  return band(s, [
    painted(rest.build(), alpha(p.foreground, "2e")),
    upTo(
      s,
      "eq-lit",
      last === undefined ? 0 : Math.ceil(last.x + last.width),
      layers(s, "eq-layer", lit),
    ),
    div()
      .id("eq-jump")
      .absolute()
      .left(0)
      .top(rises ? 0.6 * (1 - hit.size) * h : h)
      .size_full()
      .transition("top", {
        duration: rises ? 150 : 650,
        easing: rises ? "ease-out" : "ease-in",
      })
      .children(hit === undefined ? [] : under.map((b) => bar(b, b.jump))),
  ]);
}

// ---- Stars ------------------------------------------------------------------

/** How bright near and far stars are, and how much a veil takes from those beyond the speed. */
const SHADES = ["ff", "d0", "a0"] as const;
const VEIL = "ba";

function stars(s: SceneSpec): NativeElement {
  const { width: w, height: h, p, state } = s;
  const z = h / SIZE.band;
  // Blocks in a tiny font: a star moves by as little as 2 px at a time.
  const g: Grid = { font: 3.5 * z, cell: 2.1 * z, line: 4.55 * z, step: 0.57 * z };
  const columns = Math.ceil(w / g.cell) + 1;
  const sky = (look: SceneLook) =>
    starRows(columns, look.pace).map(({ depth, list }, i) =>
      blocks(
        list,
        STAR_MS[look.pace],
        look.moves,
        alpha(p.foreground, SHADES[depth]),
        (1.5 + 3.2 * i) * z,
        g,
      ),
    );
  const veil = follow(
    div()
      .id("sky-veil")
      .absolute()
      .top(0)
      .left(Math.round(w * s.fraction))
      .w(w)
      .h(h)
      .bg(alpha(over(s.behind, p.hover), VEIL)),
    "left",
    p,
  );
  const comet = (a: Accent) =>
    div()
      .id(`comet-${a.id}`)
      .absolute()
      .left(a.first ? -90 * z : w)
      .top(h * (0.15 + 0.5 * a.size))
      .w(90 * z)
      .h((1.5 + 2 * a.size) * z)
      .transition("left", { duration: 900, easing: "linear" })
      .child(fade(p.foreground, "00", "f2"));
  return band(s, [
    ...layers(s, "sky", sky),
    veil,
    follow(
      div()
        .id("sky-lit")
        .absolute()
        .top(0)
        .left(0)
        .w(Math.round(w * s.fraction))
        .h(h)
        .overflow_hidden()
        .children(
          // As wide as this box: the light gets stronger up to the speed.
          layers(s, "sky-light", (look) => {
            const color = tint(p, look.level);
            return [
              fade(color, "00", "57"),
              div().absolute().right(0).top(0).w(2).h(h).bg(alpha(color, "e6")),
            ];
          }),
        ),
      "width",
      p,
    ),
    ...state.accents.map(comet),
  ]);
}

// ---- Waves ------------------------------------------------------------------

const WAVE_LAYERS = [0, 1, 2] as const;
/** How long a swell takes from one end to the other. */
const SWELL_MS = 2000;

/** Shapes with many points, each made once. */
const shapes = new Map<string, Path>();

/** Water under a surface: `at(x)` px from the top at `x`, down to `depth`. */
function waterShape(key: string, width: number, depth: number, at: (x: number) => number): Path {
  let shape = shapes.get(key);
  if (shape === undefined) {
    let path = PathBuilder.fill().move_to(0, depth);
    for (let x = 0; x < width + 4; x += 4) path = path.line_to(x, at(x));
    shape = path
      .line_to(width + 4, depth)
      .close()
      .build();
    shapes.set(key, shape);
  }
  return shape;
}

/** The sea's last wave, as large as what it's in. */
const LAST_WAVE = Array.from({ length: 40 }, (_, i) => (i + 1) / 40)
  .reduce(
    (path, u) => path.line_to(`${100 * u}%`, `${100 * (1 - lastWaveAt(u))}%`),
    PathBuilder.fill().move_to("0%", "100%"),
  )
  .close()
  .build();

function waves(s: SceneSpec): NativeElement {
  const { width: w, height: h, p, state } = s;
  const z = h / SIZE.band;
  // Every layer is drawn around the sea's middle, `top` px down its own box.
  const [top, depth] = [24 * z, 24 * z + h];
  /** One layer: wider than the picture, so that it can sway. */
  const layer = (i: WaveLayer, pace: Pace | "calm", moves: boolean, color: Color) => {
    const { sway, period } = waveSway(i);
    const width = w + 2 * sway * z;
    const shape = waterShape(
      `wave ${i} ${pace} ${w} ${h}`,
      width,
      depth,
      (x) => top + z * waveAt(i, x / z, pace),
    );
    const el = window
      .paint_path(shape, color)
      .absolute()
      .top(0)
      .left(-sway * z)
      .w(width + 4)
      .h(depth);
    // Every other layer starts at the other side.
    const [from, to] = i % 2 === 0 ? [-2 * sway * z, 0] : [0, -2 * sway * z];
    return moves ? el.loop("left", { from, to, period }) : el;
  };
  const front = state.layers[state.front];
  const pace = front?.pace ?? 0;
  const moves = front?.moves ?? false;
  const ground = over(s.behind, p.hover);
  /** The layers' colors, from the back to the front: solid, so that a layer, its last wave and a swell are one. */
  const colorOf = (i: WaveLayer, level: Level): Color => {
    const color = tint(p, level);
    const back = mix(ground, color, 0.38);
    return i === 0 ? back : i === 1 ? mix(back, color, 0.62) : mix(color, "#ffffff", 0.12);
  };
  // The sea is drawn up to the crests of its last waves, one for each layer.
  // They run out to nothing, the ones at the back a little further.
  const end = lastWave(s.fraction, w, 110 * z);
  const long = end.to - end.from;
  const last = (i: WaveLayer) => {
    const { period } = waveSway(i);
    const [from, to] = i % 2 === 0 ? [-3 * z, 3 * z] : [3 * z, -3 * z];
    const el = div()
      .id(`last-wave-${i}`)
      .absolute()
      // Its foot is a bit under the picture, so that no line shows between the two.
      .bottom(-1)
      .left(end.from - 6 * i * z)
      .w(long)
      .h(seaStand(s.energy) * h + waveTop(i, pace) * z + 1)
      .children(
        layers(s, "last-wave", (look) => {
          const wave = painted(LAST_WAVE, colorOf(i, look.level));
          return [look.moves ? wave.loop("left", { from, to, period }) : wave];
        }),
      );
    return follow(follow(el, "left", p), "height", p);
  };
  const swell = (a: Accent, i: WaveLayer) => {
    const width = 2 * SWELL * z;
    const size = Math.round(a.size * 10) / 10;
    const shape = waterShape(
      `swell ${i} ${pace} ${size} ${h}`,
      width,
      depth,
      (x) => top + z * swellAt(i, x / z - SWELL, pace, size),
    );
    // It goes down as it gets to the last wave: it's there `when` its middle is.
    const when = (x: number) => SWELL_MS * Math.max(0, (x + width / 2) / (w + width));
    const down = when(end.crest - 0.75 * width);
    return window
      .paint_path(shape, colorOf(i, front?.level ?? "ok"))
      .id(`swell-${a.id}-${i}`)
      .absolute()
      .top(a.first || s.fraction >= 1 ? 0 : 24 * z)
      .left(a.first ? -width : w)
      .w(width + 4)
      .h(depth)
      .transition("left", { duration: SWELL_MS, easing: "linear" })
      .transition("top", {
        delay: down,
        duration: Math.max(1, when(end.crest) - down),
        easing: "ease-in",
      });
  };
  const calm = ["1f", "24", "29"] as const;
  /** The sea with its middle at this height, which it glides to. */
  const sea = (id: string, stand: number, picture: readonly NativeElement[]) =>
    follow(
      div()
        .id(id)
        .absolute()
        .left(0)
        .top(h * (1 - stand) - top)
        .w(w)
        .h(depth)
        .children([...picture]),
      "top",
      p,
    );
  return band(s, [
    sea(
      "waves-calm",
      0.22,
      WAVE_LAYERS.map((i) => layer(i, "calm", moves, alpha(p.accent, calm[i]))),
    ),
    ...WAVE_LAYERS.flatMap((i) => [
      upTo(s, `waves-lit-${i}`, end.crest - 6 * i * z, [
        sea("waves-sea", seaStand(s.energy), [
          ...state.accents.map((a) => swell(a, i)),
          ...layers(s, "waves-layer", (look) => [
            layer(i, look.pace, look.moves, colorOf(i, look.level)),
          ]),
        ]),
      ]),
      last(i),
    ]),
  ]);
}

// ---- Heartbeat --------------------------------------------------------------

function heartbeat(s: SceneSpec): NativeElement {
  const { width: w, height: h, p, state } = s;
  const z = h / SIZE.band;
  const color = tint(p, state.layers[state.front]?.level ?? "ok");
  const { line, now } = heartLine(state.beats, w, h);
  const [x, y] = now;
  let grid = PathBuilder.fill();
  // A faint line every five seconds.
  for (let k = 0; k < 12; k++) {
    const at = Math.round((x * k) / 12);
    grid = grid
      .move_to(at, 0)
      .line_to(at + 1, 0)
      .line_to(at + 1, h)
      .line_to(at, h)
      .close();
  }
  let trace = PathBuilder.stroke(1.6 * z).move_to(0, y);
  for (const [px, py] of line) trace = trace.line_to(px, py);
  const dot = (id: string, r: number, paint: Color) =>
    div()
      .id(id)
      .absolute()
      .left(x - r * z)
      .top(y - r * z)
      .size(2 * r * z)
      .rounded(r * z)
      .bg(paint);
  const beats = state.accents.at(-1)?.first === true;
  return band(s, [
    painted(grid.build(), alpha(p.foreground, "14")),
    painted(trace.build(), color),
    dot("heart-beat", 7.5, alpha(color, "66"))
      .opacity(beats ? 1 : 0)
      .transition("opacity", { duration: beats ? 100 : 800, easing: "ease-out" }),
    dot("heart-halo", 4.5, alpha(color, "4d")),
    dot("heart-now", 2.2, p.foreground),
  ]);
}

/** The moving look `style`; null for the plain bar. */
export function scene(style: SpeedStyle, s: SceneSpec): NativeElement | null {
  switch (style) {
    case "tide":
      return tide(s);
    case "flight":
      return flight(s);
    case "fire":
      return fire(s);
    case "equalizer":
      return equalizer(s);
    case "stars":
      return stars(s);
    case "waves":
      return waves(s);
    case "heartbeat":
      return heartbeat(s);
    default:
      return null;
  }
}
