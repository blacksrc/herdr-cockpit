// The Train look: as long as the speed, with the engine's nose at it. The
// wagons hop for every finished request, one after the other, and past the
// speed limit the engine is up on its back wheels.

import { Background, div, PathBuilder, type NativeElement, type Path } from "gpui-kit";
import { clamp } from "../../core/format.ts";
import type { SceneLook } from "../../core/scenes.ts";
import { BEAT, film, grow, leap, numbers, type Place, roll, wander } from "../films.ts";
import { follow } from "../parts.ts";
import {
  band,
  block,
  hills,
  HILLS,
  layer,
  layers,
  painted,
  part,
  reachOf,
  row,
  softly,
  STILL,
  tint,
  veil,
  type SceneSpec,
} from "../scene-parts.ts";
import { alpha, isLight, mix, over } from "../theme.ts";
import { SIZE } from "../tokens.ts";

/** Where the rail is, px from the top. */
const RAIL = 33;
/** The way beside it comes round again after so many px, and goes by as fast as the wheels turn: px a tick. */
const WAY = { period: 96, step: 4 } as const;
/** From the engine's nose to the middle of the first wagon, from there to the next, and half of one. */
const WAGONS = { first: 65, apart: 34, half: 20 } as const;
/** So many of them are drawn together. */
const SOME = 4;
/** In the station its nose is here. */
const HOME = 56;
/** How high the wagons hop, px, how long up or down, and how much later than the one before, ms. */
const HOP = { high: 6, ms: 150, later: 100 } as const;

const up = (look: SceneLook): boolean => look.level === "crit";
/** Coal first, and then the others in turn. */
const kindOf = (k: number): number => (k === 0 ? 0 : 1 + ((k - 1) % 4));
/** Past the speed limit the wagons rattle, each a little later than the one before. */
const rattle = (k: number): Place[] =>
  Array.from({ length: 8 }, (_, i) => [0, -1.8 * Math.abs(Math.sin((Math.PI * (i + 3 * k)) / 8))]);

/** Sleepers under the rail, and beside it poles with a wire. */
function way(s: SceneSpec): Path {
  const z = s.height / SIZE.band;
  let path = PathBuilder.fill();
  for (let from = 0; from < s.width / z + WAY.period; from += WAY.period) {
    for (let x = from; x < from + WAY.period; x += 12)
      path = block(path, x * z, 34.4 * z, 6 * z, 1.6 * z);
    const pole = from + 40;
    path = block(path, pole * z, 9 * z, 1.4 * z, 24 * z);
    path = block(path, (pole - 3.3) * z, 11.4 * z, 8 * z, 1.2 * z);
    const wire = Array.from({ length: 13 }, (_, i) => {
      const u = i / 12;
      return [(pole + WAY.period * u) * z, (11.4 + 16 * u * (1 - u)) * z] as const;
    });
    for (const [i, [x, y]] of wire.entries())
      path = i === 0 ? path.move_to(x, y) : path.line_to(x, y);
    for (const [x, y] of wire.toReversed()) path = path.line_to(x, y + 0.7 * z);
    path = path.close();
  }
  return path.build();
}

export function train(s: SceneSpec): NativeElement {
  const { width: w, height: h, p, state } = s;
  const z = h / SIZE.band;
  const wide = w / z;
  const awake = s.energy > 0;
  /** The engine's nose. */
  const x = clamp(wide * s.fraction, HOME, wide - 4);
  const day = isLight(p);
  const cloud = mix(over(s.behind, p.hover), p.foreground, day ? 0.45 : 0.9);
  const light = day ? p.warn : "#ffe8aa";

  const scenery = (id: string, path: () => Path, strength: string, period: number, by: number) =>
    roll(s, { id, period, beat: BEAT, step: () => by }, (look) =>
      window
        .paint_path(path(), alpha(tint(p, look.level), strength))
        .w(w + period * z)
        .h(h),
    );

  // While it glides back, its last wagons are still in sight.
  const end = Math.max(x, wide * reachOf(s));
  const count = Math.max(0, Math.ceil((end - WAGONS.first + WAGONS.half) / WAGONS.apart));
  const { accents } = state;
  const colors =
    (look: SceneLook, lighter = 0) =>
    (_: unknown, piece: string) => {
      const c = tint(p, look.level);
      return piece === "iron" ? mix(c, "#181d24", 0.5) : mix(c, "#ffffff", lighter);
    };
  const wagon = (look: SceneLook, k: number): NativeElement => {
    const kind = kindOf(k);
    const at = { look, x: 0, y: RAIL };
    const parts = div().children([
      film(s, "wagon", { ...at, order: [kind], tint: colors(look, kind === 2 ? 0.25 : 0) }),
      film(s, "wheels", { ...at, beat: BEAT }),
    ]);
    const hops = accents.reduce(
      (inner, a) =>
        leap(
          a,
          `wagon${k}`,
          {
            at: 80 + HOP.later * k,
            out: HOP.ms,
            back: HOP.ms,
            top: -HOP.high * (0.5 + 0.5 * a.size) * z,
          },
          inner,
        ),
      up(look) ? wander(s, look, { places: rattle(k), beat: BEAT, grain: 0.5 }, parts) : parts,
    );
    return div()
      .absolute()
      .top(0)
      .left(-(WAGONS.first + WAGONS.apart * k) * z)
      .w(z)
      .h(h)
      .child(hops);
  };
  const engine = (look: SceneLook): NativeElement =>
    accents.reduce(
      (inner, a) => leap(a, "engine", { at: 0, out: 125, back: 125, top: -3 * z }, inner),
      film(s, up(look) ? "engine-up" : "engine", {
        look,
        x: 0,
        y: RAIL,
        beat: BEAT,
        tint: colors(look),
      }),
    );
  /** The light of its lamp, on the way ahead. */
  const beam = (look: SceneLook): NativeElement => {
    const [from, near, far] = up(look)
      ? ([-7.8, [12.4, 14.8], [-6.7, 16.3]] as const)
      : ([-5, [18, 20.4], [8, 31]] as const);
    return div()
      .absolute()
      .top(0)
      .left(from * z)
      .w(55 * z)
      .h(h)
      .child(
        painted(
          PathBuilder.fill()
            .move_to(0, near[0] * z)
            .line_to(55 * z, far[0] * z)
            .line_to(55 * z, far[1] * z)
            .line_to(0, near[1] * z)
            .close()
            .build(),
          Background.linear_gradient(
            90,
            Background.stop(alpha(light, "70"), 0),
            Background.stop(alpha(light, "00"), 1),
          ),
        ),
      );
  };

  const whole = follow(
    div()
      .id("train")
      .absolute()
      .top(0)
      .left(x * z)
      .w(z)
      .h(h)
      .child(
        layer(s, "steam", awake)
          .children(
            layers(
              s,
              "smoke",
              (look) => [
                beam(look),
                film(s, "smoke", {
                  look,
                  x: up(look) ? -18.5 : -14,
                  y: up(look) ? 4.6 : 7.6,
                  beat: BEAT,
                  tint: () => cloud,
                }),
              ],
              [],
            ),
          )
          .children(
            accents.map((a) =>
              grow(
                s,
                a,
                {
                  id: "puff",
                  name: "puff",
                  part: "smoke",
                  color: cloud,
                  from: { x: -14, y: 7, size: 0.12 },
                  to: { x: -34, y: 5, size: 0.4 + 0.3 * a.size },
                },
                { at: 0, ms: 900, stay: 300 },
              ),
            ),
          ),
      )
      .children(
        layers(s, "wagons", (look, side) => [
          ...row(
            s,
            `wagons-${side}`,
            SOME,
            numbers(count),
            (some) => some.map((k) => wagon(look, k)),
            [look, accents],
          ),
          part(s, `engine-${side}`, [look, accents], () => [
            engine(look),
            ...(up(look) ? [film(s, "sparks", { look, x: -40, y: RAIL, beat: BEAT })] : []),
          ]),
        ]),
      ),
    "left",
    p,
  );

  const rail = (el: NativeElement) =>
    el
      .absolute()
      .left(0)
      .top(RAIL * z)
      .w(w)
      .h(1.2 * z);
  return band(s, [
    ...scenery("far", () => hills(s, 34, 20, 1), "38", HILLS, 1),
    ...scenery("near", () => hills(s, 35, 10, 3), "38", HILLS, 2),
    ...scenery("track", () => way(s), "66", WAY.period, WAY.step),
    veil(s, awake ? (x + 8) * z : 0),
    rail(div()).bg(alpha(p.foreground, "38")),
    ...layers(s, "rail", (look) => [
      rail(div()).child(softly(s, "rail-lit", (x + 6) * z, tint(p, look.level), "e6")),
    ]),
    layer(s, "asleep", !awake).child(
      part(s, "asleep", [], () => [
        film(s, "station", { look: STILL, x: 92, y: RAIL }),
        film(s, "zz", { look: STILL, x: 46, y: 12, tint: () => p.muted }),
      ]),
    ),
    whole,
  ]);
}
