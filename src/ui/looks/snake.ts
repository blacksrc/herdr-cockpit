// The Snake look: as long as the speed. It eats an apple for every finished
// request, which goes down it as a lump, and past the speed limit it's a dragon.

import { div, PathBuilder, type NativeElement } from "gpui-kit";
import { clamp } from "../../core/format.ts";
import { SNAKE_WAVE } from "../../core/films.ts";
import type { Level } from "../../core/model.ts";
import type { Accent, SceneLook } from "../../core/scenes.ts";
import { BEAT, film, roll } from "../films.ts";
import { follow } from "../parts.ts";
import {
  band,
  fade,
  layer,
  layers,
  part,
  reachOf,
  round,
  STILL,
  tint,
  type SceneSpec,
} from "../scene-parts.ts";
import { alpha, mix, over } from "../theme.ts";
import { SIZE } from "../tokens.ts";

const LONG = SNAKE_WAVE.length;
/** Its middle, px from the top. */
const MIDDLE = 21;
/** From the middle of its head to its nose, and the least that is to be seen of it. */
const NOSE = 11;
const LEAST = 38;

/** The poses of its head: it flicks its tongue now and then. */
const TONGUE = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 2, 1, 0, 1, 2, 1] as const;
const EATS = [3] as const;

/** An apple flies in, and then a lump goes all the way down. */
const APPLE_MS = 320;
const DOWN_MS = 1900;

/** The dots ahead of it: this far apart. */
const DOTS = 16;

export function snake(s: SceneSpec): NativeElement {
  const { width: w, height: h, p, state } = s;
  const z = h / SIZE.band;
  const wide = w / z;
  const awake = s.energy > 0;
  // Everything but the sleeper is drawn from the middle of its head.
  const head = clamp(wide * s.fraction - NOSE, LEAST, wide - NOSE - 1);
  const waves = Math.max(0, Math.ceil((Math.max(head, wide * reachOf(s)) - LONG) / LONG));
  const back = Array.from({ length: waves }, (_, i) => -LONG * (i + 2));

  const skin = (level: Level) => tint(p, level);
  const [dark, light] = [mix(p.crit, "#000000", 0.38), mix(p.crit, "#ffffff", 0.3)];
  /** `long` tells what depends on how long it is. */
  const whenDragon = (id: string, draw: (look: SceneLook) => NativeElement[], long = 0) =>
    layers(s, id, (look) => (look.level === "crit" ? draw(look) : []), [long]);
  /** The far wing beats a little later. */
  const wing = (look: SceneLook, id: string, x: number, late: number, near: boolean) =>
    film(s, "dragon-wing", {
      id,
      look,
      x,
      y: MIDDLE - 3,
      beat: BEAT,
      order: Array.from({ length: 10 }, (_, i) => (i + 12 - late) % 10),
      tint: () => (near ? light : dark),
    });

  const meal = (a: Accent): NativeElement[] => [
    film(s, "snake-lump", {
      id: `lump-${a.id}`,
      x: a.first ? -10 : -head - 24,
      y: MIDDLE,
      size: 0.75 + 0.3 * a.size,
      tint: skin,
    })
      .opacity(a.first ? 0 : 1)
      .transition("opacity", { delay: APPLE_MS, duration: 80 })
      .transition("left", { delay: APPLE_MS, duration: DOWN_MS, easing: "linear" }),
  ];
  const bite = (a: Accent): NativeElement[] => [
    film(s, "snake-head", {
      id: `bite-${a.id}`,
      x: 0,
      y: MIDDLE,
      order: EATS,
      tint: skin,
    })
      .opacity(a.first ? 1 : 0)
      .transition("opacity", { delay: APPLE_MS + 60, duration: 60 }),
    film(s, "apple", { id: `apple-${a.id}`, x: a.first ? 74 : 10, y: MIDDLE })
      .opacity(a.first ? 1 : 0)
      .transition("left", { duration: APPLE_MS, easing: "linear" })
      .transition("opacity", { delay: APPLE_MS - 20, duration: 40 }),
  ];

  const dots = (): NativeElement => {
    let path = PathBuilder.fill();
    for (let x = DOTS / 2; x < wide + DOTS; x += DOTS)
      path = round(path, x * z, MIDDLE * z, 1.4 * z);
    return window
      .paint_path(path.build(), alpha(p.foreground, "4d"))
      .w(w + DOTS * z)
      .h(h);
  };
  const ahead = div()
    .absolute()
    .top(0)
    .left((NOSE + 3) * z)
    .w(w)
    .h(h)
    .overflow_hidden()
    .children(
      roll(s, { id: "dots", period: DOTS, beat: BEAT, step: () => LONG / SNAKE_WAVE.poses }, dots),
    )
    .child(
      div()
        .absolute()
        .top(0)
        .left(0)
        .w(DOTS * z)
        .h(h)
        .child(fade(over(s.behind, p.hover), "ff", "00")),
    );

  const body = follow(
    div()
      .id("snake")
      .absolute()
      .top(0)
      .left(head * z)
      .w(z)
      .h(h)
      .child(ahead)
      .children(whenDragon("far-wing", (look) => [wing(look, "far", -28, 2, false)]))
      .child(
        part(s, "body", [waves, state.layers, state.front], () => [
          ...back.map((x) =>
            film(s, "snake-body", { id: `body${x}`, x, y: 0, beat: BEAT, tint: skin }),
          ),
          film(s, "snake-neck", { x: 0, y: 0, beat: BEAT, tint: skin }),
        ]),
      )
      .children(
        whenDragon(
          "spikes",
          (look) => [
            ...back.map((x) =>
              film(s, "dragon-back", {
                id: `back${x}`,
                look,
                x,
                y: 0,
                beat: BEAT,
                tint: () => dark,
              }),
            ),
            film(s, "dragon-neck", { look, x: 0, y: 0, beat: BEAT, tint: () => dark }),
          ],
          waves,
        ),
      )
      .children(state.accents.flatMap(meal))
      .children(
        whenDragon("dragon", (look) => [
          wing(look, "near", -35, 0, true),
          film(s, "flame", { look, x: NOSE - 1, y: MIDDLE + 1, beat: BEAT }),
          film(s, "dragon-horns", { look, x: 0, y: MIDDLE, tint: () => light }),
        ]),
      )
      .child(
        film(s, "snake-head", {
          x: 0,
          y: MIDDLE,
          beat: BEAT,
          order: TONGUE,
          tint: skin,
        }),
      )
      .children(state.accents.flatMap(bite)),
    "left",
    p,
  );
  return band(s, [
    layer(s, "asleep", !awake).child(
      part(s, "asleep", [], () => [
        film(s, "snake-asleep", { look: STILL, x: 4, y: 0, tint: () => p.accent }),
        film(s, "zz", { look: STILL, x: 58, y: 17, tint: () => p.muted }),
      ]),
    ),
    layer(s, "awake", awake).child(body),
  ]);
}
