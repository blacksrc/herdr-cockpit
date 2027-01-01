// The Hamster look: its wheel powers a string of lights, up to the speed. A
// flash runs along it for every finished request, and past the speed limit the
// wheel takes the hamster for a ride.

import { div, PathBuilder, type Color, type NativeElement } from "gpui-kit";
import type { Level } from "../../core/model.ts";
import type { Accent, SceneLook } from "../../core/scenes.ts";
import { BEAT, film, shine } from "../films.ts";
import type { Child } from "../kept.ts";
import {
  band,
  block,
  layer,
  layers,
  painted,
  part,
  party,
  round,
  row,
  STILL,
  tint,
  upTo,
  type SceneSpec,
} from "../scene-parts.ts";
import { alpha, isLight, mix } from "../theme.ts";
import { SIZE } from "../tokens.ts";

const HUB = { x: 19, y: 18 } as const;

/** The string hangs between posts, the first one next to the wheel, with this many bulbs from one to the next. */
const POST = 44;
const SPAN = 64;
const BULBS = 5;
/** How far down the cable is, `u` of the way from one post to the next. */
const hang = (u: number): number => 3 + 40 * u * (1 - u);
/** A bulb's middle, below the cable. */
const GLASS = 6.8;

/** The light flickers a little; past the limit there's too much power in the string. */
const STEADY = [0, 0, 1, 1, 2, 3, 2, 2, 1, 0, 0, 1] as const;
const WILD = [0, 1, 0, 4, 0, 2, 5, 1, 0, 0, 3, 0, 4, 5, 0, 1] as const;

/** How fast a flash runs along the string, px/s. */
const RUNS = 430;
/** So many bulbs are drawn together. */
const SOME = 2 * BULBS;

export function hamster(s: SceneSpec): NativeElement {
  const { width: w, height: h, p } = s;
  const z = h / SIZE.band;
  const wide = w / z;
  const awake = s.energy > 0;

  const spans = Math.ceil((wide - POST) / SPAN);
  const bulbs = Array.from({ length: spans * BULBS }, (_, i) => {
    const u = ((i % BULBS) + 0.5) / BULBS;
    return { x: POST + SPAN * (Math.floor(i / BULBS) + u), y: hang(u) };
  }).filter((b) => b.x < wide - 2);
  const far = isLight(p) ? "#000000" : "#ffffff";
  const colors = party(p);

  /** What hangs there anyway: posts, the cable, and bulbs that are out. */
  const string = (): NativeElement[] => {
    let posts = PathBuilder.stroke(1.4 * z);
    let cable = PathBuilder.stroke(0.9 * z)
      .move_to(28 * z, 5 * z)
      .line_to(POST * z, 3 * z);
    for (let i = 0; i <= spans; i++) {
      const x = POST + i * SPAN;
      posts = posts.move_to(x * z, 2.4 * z).line_to(x * z, 35 * z);
      for (let k = i < spans ? 1 : 11; k <= 10; k++)
        cable = cable.line_to((x + (SPAN * k) / 10) * z, hang(k / 10) * z);
    }
    let glass = PathBuilder.fill();
    for (const { x, y } of bulbs) glass = round(glass, x * z, (y + GLASS) * z, 3.5 * z, 4.5 * z);
    return [
      painted(posts.build(), alpha(p.foreground, "33")),
      div()
        .absolute()
        .bottom(0)
        .left(0)
        .w(w)
        .h(1.4 * z)
        .bg(alpha(p.foreground, "24")),
      painted(cable.build(), alpha(p.foreground, "66")),
      painted(glass.build(), alpha(p.foreground, "26")),
    ];
  };
  const sockets = (): NativeElement[] => {
    let path = PathBuilder.fill();
    for (const { x, y } of bulbs) path = block(path, (x - 1.4) * z, y * z, 2.8 * z, 3 * z);
    return [painted(path.build(), alpha(p.foreground, "8c"))];
  };

  /** Lit up to the speed: the last ones only a little. */
  const lit = (x: number) => Math.min(1, Math.max(0, (wide * s.fraction - x + 13) / 26));
  const lights = bulbs.map((b) => ({ ...b, on: awake ? lit(b.x) : 0 }));
  const light = (look: SceneLook, i: number, { x, y, on }: (typeof lights)[number]) => {
    const color =
      look.level === "ok" ? (colors[i % colors.length] ?? p.accent) : tint(p, look.level);
    const flicker = look.level === "crit" ? WILD : STEADY;
    const el = film(s, "bulb", {
      id: `bulb${i}`,
      look,
      x,
      y,
      beat: BEAT,
      order: flicker.map((_, j) => flicker[(j + i * 5) % flicker.length] ?? 0),
      tint: () => color,
    }).opacity(on);
    return p.glide > 0 ? el.transition("opacity", { duration: 300 + 90 * (i % 4) }) : el;
  };
  /** A flash that begins at the wheel: each bulb has its moment. */
  const flash = (a: Accent): Child[] =>
    row(
      s,
      `flash-${a.slot}`,
      SOME,
      [{ x: HUB.x, y: HUB.y - GLASS }, ...bulbs],
      (some, from) =>
        some.map(({ x, y }, k) => {
          const i = from + k;
          const color = mix(colors[(i + 4) % colors.length] ?? p.accent, far, 0.45);
          const size = 0.8 + 0.35 * a.size;
          return shine(
            a,
            `flash${i}`,
            { at: (1000 * (x - HUB.x)) / RUNS, rise: 70, fall: 320 },
            film(s, "bulb-flash", { look: STILL, x, y, size, tint: () => color }),
          );
        }),
      [a],
    );

  const wheel = (level: Level, piece: string): Color =>
    piece === "rim" ? mix(p.foreground, tint(p, level), 0.5) : p.foreground;
  return band(s, [
    part(s, "string", [], string),
    // The box glides along with the speed: so they light up one after the other.
    upTo(
      s,
      "lit",
      (wide * s.fraction + 26) * z,
      layers(s, "lights", (look, side) =>
        row(
          s,
          `lights-${side}`,
          SOME,
          lights,
          (some, from) => some.map((b, k) => light(look, from + k, b)),
          [look],
        ),
      ),
    ),
    ...s.state.accents.flatMap(flash),
    part(s, "sockets", [], sockets),
    layer(s, "asleep", !awake).child(
      part(s, "asleep", [], () => [
        film(s, "hamster-asleep", { look: STILL, ...HUB, tint: () => p.muted }),
        film(s, "zz", { look: STILL, x: 35, y: 30, size: 0.8, tint: () => p.muted }),
      ]),
    ),
    layer(s, "awake", awake).children(
      layers(
        s,
        "wheel",
        (look) => [
          film(s, look.level === "crit" ? "hamster-rides" : "hamster-runs", {
            look,
            ...HUB,
            beat: BEAT,
            tint: wheel,
          }),
        ],
        [],
      ),
    ),
  ]);
}
