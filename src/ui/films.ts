// Films: a drawing's poses, one after the other. Herdr can play only a text by
// itself, so a text does it that nobody sees: it has another number of spaces
// each time, and that pushes the drawing along behind a window as large as one
// pose. Scenery goes by in the same way. All texts share one clock, so what
// plays at the same rate stays in step, and is drawn at the same moments.

import { div, image, svg, type Color, type NativeElement } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { filmFile, FILMS, type Film, type FilmName } from "../core/films.ts";
import type { Level } from "../core/model.ts";
import type { Accent, Pace, SceneLook } from "../core/scenes.ts";
import type { Child } from "./kept.ts";
import { layers, type SceneSpec } from "./scene-parts.ts";
import { MONO } from "./theme.ts";
import { SIZE } from "./tokens.ts";

/** How long a pose shows, ms, at each pace. */
export type Beat = Readonly<Record<Pace, number>>;

/** The beat all looks play to, some of it several times as slowly: so everything is drawn at the same moments. */
export const BEAT: Beat = [80, 60, 45];
export const slower = (times: number): Beat => [BEAT[0] * times, BEAT[1] * times, BEAT[2] * times];

/** The numbers from 0 on, so many of them. */
export const numbers = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

/** An empty box `width` px wide times each of `counts` in turn, at the look's pace; still, times the first one. */
function push(
  look: SceneLook,
  beat: Beat | undefined,
  width: number,
  counts: readonly number[],
): NativeElement {
  const box = div().flex_none().h(1);
  if (!look.moves || beat === undefined || counts.length === 1)
    return box.w(width * (counts[0] ?? 0));
  return box
    .font_family(MONO)
    // Geist Mono is 0.6 em wide.
    .text_size(width / 0.6)
    .line_height("1px")
    .whitespace_nowrap()
    .frames(
      counts.map((n) => " ".repeat(n)),
      beat[look.pace],
    );
}

/** A part of a film, as Herdr finds it. */
export const fileOf = (name: FilmName, part: string): string =>
  `mods/cockpit/looks/${filmFile(name, part)}`;

export interface FilmSpec {
  /** Tells it from the others, where its name doesn't. */
  id?: string;
  /** Where the drawing's 0, 0 is; px in a picture 36 px high. */
  x: number;
  y: number;
  /** How large it is, times its own size. */
  size?: number;
  /** How long each pose shows; without it, the first one stands still. */
  beat?: Beat;
  /** The poses in the order they play, if not one after the other. */
  order?: readonly number[];
  /** The color of a part that has none of its own. */
  tint?: (level: Level, part: string) => Color;
  /** Only as this look has it, inside a layer; without it, it fades when the pace or color changes. */
  look?: SceneLook;
}

/** One of the drawings that art/ makes, playing. */
export function film(s: SceneSpec, name: FilmName, spec: FilmSpec): NativeElement {
  const f: Film = FILMS[name];
  const z = s.height / SIZE.band;
  // Whole px: with a part of one, the edge of the next pose would show.
  const width = Math.round(f.width * z * (spec.size ?? 1));
  const k = width / f.width;
  const height = f.height * k;
  const last = f.poses - 1;
  const order = spec.order ?? numbers(f.poses);
  const sheet = (look: SceneLook) =>
    div()
      .relative()
      .flex_none()
      .w(width * f.poses)
      .h(height)
      .children(
        Object.entries(f.parts).map(([part, kind]) => {
          const file = fileOf(name, part);
          const color = kind === "tint" ? spec.tint?.(look.level, part) : undefined;
          if (color !== undefined)
            return svg(file).text_color(color).absolute().top(0).left(0).size_full();
          // Herdr fits a picture in its box, after it made that a whole number of px high. In a
          // box that's a little higher it always has its full width, so its poses stay in place.
          return image(file)
            .absolute()
            .top(-1)
            .left(0)
            .w(width * f.poses)
            .h(height + 2);
        }),
      );
  const poses = (look: SceneLook) =>
    last === 0
      ? sheet(look)
      : h_flex()
          .absolute()
          .top(0)
          .left(-last * width)
          .w((last + f.poses) * width)
          .h(height)
          .child(
            push(
              look,
              spec.beat,
              width,
              order.map((pose) => last - pose),
            ),
          )
          .child(sheet(look));
  return div()
    .id(spec.id ?? name)
    .absolute()
    .left(spec.x * z - f.x * k)
    .top(spec.y * z - f.y * k)
    .w(width)
    .h(height)
    .overflow_hidden()
    .children(
      spec.look === undefined ? layers(s, "look", (look) => [poses(look)]) : [poses(spec.look)],
    );
}

export interface RollSpec {
  id: string;
  /** After how many px the picture comes round again; px in a picture 36 px high. */
  period: number;
  beat: Beat;
  /** How many of them it moves at a time, a whole part of the period; at 0 it stands still. */
  step: (look: SceneLook) => number;
  /** Where it goes: to the left if it isn't said. */
  to?: "left" | "right";
}

/**
 * Scenery that goes by: `picture` is as wide as what's to be filled, and a
 * period more. It's a part that Herdr keeps, so it can't depend on the speed.
 */
export function roll(
  s: SceneSpec,
  { id, period, beat, step, to = "left" }: RollSpec,
  picture: (look: SceneLook) => NativeElement,
): NativeElement[] {
  const z = s.height / SIZE.band;
  const goes = (look: SceneLook): NativeElement => {
    const by = step(look);
    if (by === 0) return picture(look).absolute().top(0).left(0);
    const times = period / by;
    const counts = to === "left" ? numbers(times).toReversed() : numbers(times);
    return h_flex()
      .absolute()
      .top(0)
      .left(-(times - 1) * by * z)
      .w(s.width + 2 * period * z)
      .h(s.height)
      .child(push(look, beat, by * z, counts))
      .child(picture(look).flex_none());
  };
  return layers(s, id, (look) => [goes(look)], []);
}

export type Place = readonly [x: number, y: number];

/**
 * Takes what's in it from one place to the next, px to the right and down, at
 * the look's pace; still, it stays at the first one. Spaces push it to the
 * right as in a film, by steps of `grain`, and lines push it down: a line is a
 * whole number of px high, so there it goes by whole ones.
 */
export function wander(
  s: SceneSpec,
  look: SceneLook,
  { places, beat, grain = 1 }: { places: readonly Place[]; beat: Beat; grain?: number },
  el: NativeElement,
): NativeElement {
  const z = s.height / SIZE.band;
  const line = Math.max(1, Math.round(z));
  const xs = places.map(([x]) => Math.round(x / grain));
  const ys = places.map(([, y]) => Math.round((y * z) / line));
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const down = div().flex_none().w(1);
  return v_flex()
    .absolute()
    .left(left * grain * z)
    // A text without a line break is one line high too.
    .top((top - 1) * line)
    .child(
      look.moves
        ? down
            .font_family(MONO)
            .text_size(1)
            .line_height(`${line}px`)
            .whitespace_nowrap()
            .frames(
              ys.map((y) => `${"\n".repeat(y - top)} `),
              beat[look.pace],
            )
        : down.h(((ys[0] ?? 0) - top + 1) * line),
    )
    .child(
      h_flex()
        .child(
          push(
            look,
            beat,
            grain * z,
            xs.map((x) => x - left),
          ),
        )
        .child(div().relative().flex_none().w(1).h(1).child(el)),
    );
}

/** When something shows for a moment, ms from the start: it rises and falls again. */
export interface Moment {
  at: number;
  rise: number;
  stay?: number;
  fall: number;
}

/**
 * What an accent shows for a moment. Herdr doesn't draw what's in a box that
 * can't be seen, nor move it: so the outer box falls, and the inner one rises.
 * A motion belongs to its element's id, so both need one of their own.
 */
export function shine(
  a: Accent,
  id: string,
  { at, rise, stay = 0, fall }: Moment,
  el: NativeElement,
): NativeElement {
  const box = (part: string) =>
    div().id(`${id}-${a.id}-${part}`).absolute().top(0).left(0).size_full();
  return box("falls")
    .opacity(a.first ? 1 : 0)
    .transition("opacity", { delay: at + rise + stay, duration: fall })
    .child(
      box("rises")
        .opacity(a.first ? 0 : 1)
        .transition("opacity", { delay: at, duration: rise })
        .child(el),
    );
}

/** Somewhere else and back again, for an accent; ms, and px as they're drawn. */
export interface Leap {
  at: number;
  /** How long it takes to get there, and back. */
  out: number;
  back: number;
  left?: number;
  top?: number;
}

/** Lets something jump for an accent: one box takes it there, and the one in it back again. */
export function leap(
  a: Accent,
  id: string,
  { at, out, back, left = 0, top = 0 }: Leap,
  el: Child,
): NativeElement {
  const goes = { delay: at, duration: out, easing: "ease-out" } as const;
  const comes = { delay: at + out, duration: back, easing: "ease-in" } as const;
  const box = (part: string, way: number, how: typeof goes | typeof comes) =>
    div()
      .id(`${id}-${a.id}-${part}`)
      .absolute()
      .left(a.first ? 0 : way * left)
      .top(a.first ? 0 : way * top)
      .size_full()
      .transition("left", how)
      .transition("top", how);
  return box("goes", 1, goes).child(box("comes", -1, comes).child(el));
}

/** Where a drawing is, and how large: px in a picture 36 px high. */
export interface Spot {
  x: number;
  y: number;
  size: number;
}

/** A drawing of one pose and one color that grows for an accent, and is gone: smoke, or a firework. */
export function grow(
  s: SceneSpec,
  a: Accent,
  spec: { id: string; name: FilmName; part: string; color: Color; from: Spot; to: Spot },
  { at, ms, rise = 40, stay = 160 }: { at: number; ms: number; rise?: number; stay?: number },
): NativeElement {
  const z = s.height / SIZE.band;
  const f: Film = FILMS[spec.name];
  const { x, y, size } = a.first ? spec.from : spec.to;
  const grows = { delay: at, duration: ms, easing: "ease-out" } as const;
  return shine(
    a,
    spec.id,
    { at, rise, stay, fall: Math.max(0, ms - rise - stay) },
    div()
      .id(`${spec.id}-${a.id}`)
      .absolute()
      .left((x - f.x * size) * z)
      .top((y - f.y * size) * z)
      .w(f.width * size * z)
      .h(f.height * size * z)
      .transition("left", grows)
      .transition("top", grows)
      .transition("width", grows)
      .transition("height", grows)
      .child(svg(fileOf(spec.name, spec.part)).text_color(spec.color).size_full()),
  );
}
