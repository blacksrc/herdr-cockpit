// The Snake look: as long as the speed. It eats an apple for every finished
// request, which goes down it as a lump, and past the speed limit it's a dragon.

import { div, PathBuilder, type NativeElement } from "gpui-kit";
import { clamp } from "../../core/format.ts";
import { SNAKE_WAVE } from "../../core/films.ts";
import type { Level } from "../../core/model.ts";
import type { Accent, SceneLook } from "../../core/scenes.ts";
import { film, roll, type Beat } from "../films.ts";
import { follow } from "../parts.ts";
import { band, fade, layers, reachOf, tint, type SceneSpec } from "../scene-parts.ts";
import { alpha, mix, over } from "../theme.ts";
import { SIZE } from "../tokens.ts";

const beat: Beat = [80, 60, 45];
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
  const whenDragon = (id: string, draw: (look: SceneLook) => NativeElement[]) =>
    layers(s, id, (look) => (look.level === "crit" ? draw(look) : []));
  /** The far wing beats a little later. */
  const wing = (look: SceneLook, id: string, x: number, late: number, near: boolean) =>
    film(s, "dragon-wing", {
      id,
      look,
      x,
      y: MIDDLE - 3,
      beat,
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

  let dots = PathBuilder.fill();
  const r = 1.4 * z;
  for (let x = DOTS / 2; x < wide + DOTS; x += DOTS)
    dots = dots
      .move_to(x * z - r, MIDDLE * z)
      .arc_to(r, r, 0, true, true, x * z + r, MIDDLE * z)
      .arc_to(r, r, 0, true, true, x * z - r, MIDDLE * z)
      .close();
  const ahead = div()
    .absolute()
    .top(0)
    .left((NOSE + 3) * z)
    .w(w)
    .h(h)
    .overflow_hidden()
    .children(
      roll(s, { id: "dots", period: DOTS, step: LONG / SNAKE_WAVE.poses, beat }, () =>
        window
          .paint_path(dots.build(), alpha(p.foreground, "4d"))
          .w(w + DOTS * z)
          .h(h),
      ),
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
      .opacity(awake ? 1 : 0)
      .when(p.glide > 0, (el) => el.transition("opacity", { duration: 400 }))
      .child(ahead)
      .children(whenDragon("far-wing", (look) => [wing(look, "far", -28, 2, false)]))
      .children(
        back.map((x) => film(s, "snake-body", { id: `body${x}`, x, y: 0, beat, tint: skin })),
      )
      .child(film(s, "snake-neck", { x: 0, y: 0, beat, tint: skin }))
      .children(
        whenDragon("spikes", (look) => [
          ...back.map((x) =>
            film(s, "dragon-back", { id: `back${x}`, look, x, y: 0, beat, tint: () => dark }),
          ),
          film(s, "dragon-neck", { look, x: 0, y: 0, beat, tint: () => dark }),
        ]),
      )
      .children(state.accents.flatMap(meal))
      .children(
        whenDragon("dragon", (look) => [
          wing(look, "near", -35, 0, true),
          film(s, "flame", { look, x: NOSE - 1, y: MIDDLE + 1, beat }),
          film(s, "dragon-horns", { look, x: 0, y: MIDDLE, tint: () => light }),
        ]),
      )
      .child(
        film(s, "snake-head", {
          x: 0,
          y: MIDDLE,
          beat,
          order: TONGUE,
          tint: skin,
        }),
      )
      .children(state.accents.flatMap(bite)),
    "left",
    p,
  );
  const asleep = div()
    .id("snake-asleep")
    .absolute()
    .top(0)
    .left(4 * z)
    .w(w)
    .h(h)
    .opacity(awake ? 0 : 1)
    .when(p.glide > 0, (el) => el.transition("opacity", { duration: 400 }))
    .child(film(s, "snake-asleep", { x: 0, y: 0, tint: () => p.accent }))
    .child(film(s, "zz", { x: 54, y: 17, tint: () => p.muted }));
  return band(s, [asleep, body]);
}
