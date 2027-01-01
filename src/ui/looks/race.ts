// The Race look: the faster the work, the faster the animal that runs at the
// speed. It jumps over a stone for every finished request, and past the speed
// limit the snail is back, on a rocket.

import { div, PathBuilder, svg, type NativeElement, type Path } from "gpui-kit";
import { clamp } from "../../core/format.ts";
import { FILMS } from "../../core/films.ts";
import type { Accent, Runner, SceneLook } from "../../core/scenes.ts";
import { BEAT, fileOf, film, leap, roll, shine } from "../films.ts";
import { follow } from "../parts.ts";
import {
  band,
  forEach,
  hills,
  HILLS,
  layer,
  layers,
  part,
  softly,
  STILL,
  tint,
  veil,
  type SceneSpec,
} from "../scene-parts.ts";
import { alpha, isLight, mix, over } from "../theme.ts";
import { SIZE } from "../tokens.ts";

/** Where the ground is, px from the top. */
const GROUND = 33;

interface Way {
  /** How many px a tick the ground, the hills and the ones far away go by. */
  ground: number;
  near: number;
  far: number;
  /** How high it jumps, px: a rocket hardly does. */
  jump: number;
  /** How much dust it leaves behind, 0–1, and how far behind its nose, px. */
  dust: number;
  tail: number;
}

const WAYS: Readonly<Record<Runner, Way>> = {
  snail: { ground: 1, near: 0, far: 0, jump: 12, dust: 0, tail: 0 },
  turtle: { ground: 2, near: 1, far: 0, jump: 13, dust: 0.35, tail: 30 },
  rabbit: { ground: 4, near: 2, far: 1, jump: 9, dust: 0.8, tail: 26 },
  cheetah: { ground: 6, near: 3, far: 1, jump: 10, dust: 1, tail: 34 },
  rocket: { ground: 8, near: 4, far: 2, jump: 3, dust: 1, tail: 62 },
};
const wayOf = (look: SceneLook): Way => WAYS[look.runner ?? "snail"];

/** Tufts of grass: where they are, and how large. */
const TUFTS = [
  [13, 1],
  [49, 0.75],
  [97, 1.2],
  [128, 0.85],
  [181, 1.05],
  [222, 0.7],
] as const;

/** When the runner jumps, ms after the request, and how long it takes to get up or down. */
const JUMPS_AT = 230;
const JUMP_MS = 270;
/** The stone comes from this far ahead of the speed, and goes on past it. */
const STONE = { from: 62, to: -118, ms: 1200 } as const;

function grass(s: SceneSpec): Path {
  const z = s.height / SIZE.band;
  let path = PathBuilder.fill();
  for (let from = 0; from < s.width / z + HILLS; from += HILLS)
    for (const [x, size] of TUFTS) {
      const at = (dx: number, dy: number) =>
        [(from + x + dx * size) * z, (GROUND + 1 + dy * size) * z] as const;
      path = path
        .move_to(...at(-3.4, 0))
        .line_to(...at(-4.6, -4))
        .line_to(...at(-1.4, -1.6))
        .line_to(...at(0, -6))
        .line_to(...at(1.4, -1.6))
        .line_to(...at(4.6, -4))
        .line_to(...at(3.4, 0))
        .close();
    }
  return path.build();
}

const box = (id: string): NativeElement => div().id(id).absolute().left(0).size_full();

export function race(s: SceneSpec): NativeElement {
  const { width: w, height: h, p, state } = s;
  const z = h / SIZE.band;
  const wide = w / z;
  const awake = s.energy > 0;
  const running = state.layers[state.front]?.runner ?? "snail";
  /** Its nose. */
  const x = clamp(wide * s.fraction, 34, wide - 4);
  const ground = over(s.behind, p.hover);
  const cloud = mix(ground, p.foreground, isLight(p) ? 0.35 : 0.85);

  const scenery = (
    id: string,
    path: () => Path,
    strength: string,
    speed: "ground" | "near" | "far",
  ) =>
    roll(s, { id, period: HILLS, beat: BEAT, step: (look) => wayOf(look)[speed] }, (look) =>
      window
        .paint_path(path(), alpha(tint(p, look.level), strength))
        .w(w + HILLS * z)
        .h(h),
    );
  const stone = (a: Accent): NativeElement =>
    shine(
      a,
      "stone",
      { at: 0, rise: 120, stay: 730, fall: 300 },
      div()
        .id(`stone-${a.id}`)
        .absolute()
        .top(0)
        .left((a.first ? STONE.from : STONE.to) * z)
        .size_full()
        .transition("left", { duration: STONE.ms, easing: "linear" })
        .child(film(s, "stone", { look: STILL, x: 0, y: GROUND, size: 0.85 + 0.3 * a.size })),
    );
  /** A cloud of smoke when another one takes over: it comes with the one that leaves, and grows. */
  const smoke = ([0, 1] as const).map((i) => {
    const leaves = state.front !== i;
    const [one, other] = state.layers;
    const swap = one !== null && other !== null && one.runner !== other.runner;
    const size = leaves ? 1.15 : 0.5;
    const cell = FILMS.puff;
    return box(`smoke-${i}`)
      .top(0)
      .opacity(leaves ? 0 : 1)
      .transition("opacity", { delay: 160, duration: 340 })
      .child(
        div()
          .id(`puff-${i}`)
          .absolute()
          .left((-16 - (cell.width / 2) * size) * z)
          .top((21 - (cell.height / 2) * size) * z)
          .w(cell.width * size * z)
          .h(cell.height * size * z)
          .opacity(leaves ? 1 : 0)
          .transition("opacity", { duration: 90 })
          .transition("left", { duration: 420, easing: "ease-out" })
          .transition("top", { duration: 420, easing: "ease-out" })
          .transition("width", { duration: 420, easing: "ease-out" })
          .transition("height", { duration: 420, easing: "ease-out" })
          .children(swap ? [svg(fileOf("puff", "smoke")).text_color(cloud).size_full()] : []),
      );
  });

  const runner = follow(
    div()
      .id("runner")
      .absolute()
      .top(0)
      .left(x * z)
      .w(z)
      .h(h)
      .children(
        layers(
          s,
          "dust",
          (look) => {
            const { dust, tail } = wayOf(look);
            const at = { look, x: -tail, y: GROUND, beat: BEAT };
            return dust > 0 ? [film(s, "dust", { ...at, tint: () => cloud }).opacity(dust)] : [];
          },
          [],
        ),
      )
      .children(running === "rocket" ? [] : forEach(s, "stone", (a) => [stone(a)]))
      .child(
        state.accents.reduce(
          (inner, a) => {
            const top = -WAYS[running].jump * (0.6 + 0.4 * a.size) * z;
            return leap(a, "jump", { at: JUMPS_AT, out: JUMP_MS, back: JUMP_MS, top }, inner);
          },
          box("runs")
            .top(0)
            .children(
              layers(
                s,
                "runner",
                (look) => [
                  film(s, look.runner ?? "snail", {
                    look,
                    x: 0,
                    y: GROUND,
                    beat: BEAT,
                    tint: (level) => tint(p, level),
                  }),
                ],
                [],
              ),
            ),
        ),
      )
      .children(p.glide > 0 ? smoke : []),
    "left",
    p,
  );

  const line = (id: string, el: NativeElement) =>
    div()
      .id(id)
      .absolute()
      .left(0)
      .top(GROUND * z)
      .w(w)
      .h(h - GROUND * z)
      .child(el);
  return band(s, [
    ...scenery("far", () => hills(s, 34, 22, 0), "4d", "far"),
    ...scenery("near", () => hills(s, 35, 11, 2), "4d", "near"),
    ...scenery("grass", () => grass(s), "b0", "ground"),
    veil(s, awake ? x * z : 0),
    line("ground", div().size_full().bg(alpha(p.foreground, "24"))),
    layer(s, "asleep", !awake).child(
      part(s, "asleep", [], () => [
        film(s, "shell", { look: STILL, x: 22, y: GROUND, tint: () => p.accent }),
        film(s, "zz", { look: STILL, x: 34, y: 18, tint: () => p.muted }),
      ]),
    ),
    layer(s, "awake", awake)
      .children(
        layers(s, "way", (look) => [
          line("way", softly(s, "way-lit", (x + 4) * z, tint(p, look.level), "e6")),
        ]),
      )
      .child(runner),
  ]);
}
