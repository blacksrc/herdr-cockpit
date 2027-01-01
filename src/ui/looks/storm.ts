// The Storm look: it rains up to the speed, out of clouds that go by with the
// wind, on a meadow with a cow. A finished request is lightning. Past the speed
// limit a tornado comes down, and the cow flies round it.

import { div, type Color, type NativeElement } from "gpui-kit";
import { clamp } from "../../core/format.ts";
import { CLOUDS, lightning, MEADOW, RAIN, TUMBLES } from "../../core/looks.ts";
import type { Level } from "../../core/model.ts";
import type { Accent, Pace, SceneLook } from "../../core/scenes.ts";
import { BEAT, film, numbers, type Place, roll, shine, slower, wander } from "../films.ts";
import { follow } from "../parts.ts";
import {
  band,
  fade,
  forEach,
  layer,
  layers,
  part,
  softly,
  stars,
  STILL,
  tint,
  veil,
  type SceneSpec,
} from "../scene-parts.ts";
import { isLight, mix } from "../theme.ts";
import { SIZE } from "../tokens.ts";

const [calm, windy] = [slower(2), slower(3)];
/** How many times the rain falls at once: the more of it, the denser. */
const RAINS: Readonly<Record<Pace, number>> = [1, 2, 3];

const TAU = Math.PI * 2;
const times = (n: number, ...poses: number[]): number[] => numbers(n).flatMap(() => poses);

/** Where the cow stands: so far from the right end, px, and so far down. */
const STANDS = 30;
const GROUND = 34;
/** Its head down in the grass, up for a while, and down again. */
const NODDING = [...times(6, 4, 4, 4, 3), 2, 1, ...times(22, 0), 1, 2, 3, ...times(5, 4, 4, 3, 4)];
/** It swings its tail twice now and then. */
const EATS = NODDING.map((nod, i) => nod * 2 + ([0, 1, 4, 5].includes(i % 24) ? 1 : 0));

/** How far the tornado is behind the speed, and how it sways. */
const TORNADO = 40;
const SWAYS: Place[] = numbers(96).map((i) => [8 * Math.sin((TAU * i) / 96), 0]);
/** Once round it, in so many ticks; half of the way the cow is in front of it, and the other half behind. */
const ROUND = 2 * TUMBLES;
const FLIES = numbers(ROUND).map((i) => Math.floor(i / 2));
const LIFT = 7.5;
/** Below the picture. */
const HIDDEN = 44;
const flight = (front: boolean): Place[] =>
  numbers(ROUND).map((i) => {
    const a = (TAU * i) / ROUND;
    const here = front ? i < TUMBLES : i >= TUMBLES;
    return [40 * Math.cos(a), here ? 6 * Math.sin(a) : HIDDEN];
  });
const [IN_FRONT, BEHIND] = [flight(true), flight(false)];

export function storm(s: SceneSpec): NativeElement {
  const { width: w, height: h, p, state } = s;
  const z = h / SIZE.band;
  const wide = w / z;
  const awake = s.energy > 0;
  const x = awake ? wide * s.fraction : 0;
  const day = isLight(p);
  const now = state.layers[state.front] ?? null;
  const mood = now?.level ?? "ok";
  const comes = mood === "crit";
  /** The middle of the tornado. */
  const eye = clamp(x - TORNADO, 26, wide - 26);

  const cover = (one: number) => numbers(Math.ceil(wide / one) + 1);
  const grey = (level: Level): Color => mix("#9eacc0", tint(p, level), 0.3);
  const clouds = (id: string, back: boolean) =>
    roll(s, { id, period: CLOUDS, beat: back ? calm : BEAT, step: () => 1 }, (look) =>
      div()
        .relative()
        .w(w + CLOUDS * z)
        .h(h)
        .children(
          cover(CLOUDS).map((i) =>
            film(s, "clouds", {
              id: `${id}${i}`,
              look,
              x: CLOUDS * i,
              y: back ? -3.4 : 0,
              tint: (level, piece) => {
                const color = grey(level);
                const dark = (piece === "shade" ? 0.34 : 0) + (back ? 0.22 : 0);
                return mix(color, day && back ? "#ffffff" : "#181d24", dark);
              },
            }),
          ),
        ),
    );
  const rain = (look: SceneLook) =>
    numbers(RAINS[look.pace]).flatMap((k) =>
      cover(RAIN).map((i) =>
        film(s, "rain", {
          id: `rain${k}-${i}`,
          look,
          x: RAIN * i - 37 * k,
          y: 0,
          beat: BEAT,
          order: numbers(10).map((n) => (n + 3 * k) % 10),
          tint: (level) => mix(tint(p, level), "#ffffff", day ? 0 : 0.25),
        }),
      ),
    );

  const pale = mood === "crit" ? "#ffd6cc" : mood === "warn" ? "#ffe8aa" : "#e9f0fa";
  const bolts = (a: Accent): NativeElement[] =>
    lightning(a, wide * a.fraction).flatMap((b, i) => {
      const bolt = (id: string) =>
        film(s, "bolt", {
          id: `bolt${i}-${id}-${a.id}`,
          x: b.x,
          y: 0,
          order: [b.kind],
          ...(now === null ? {} : { look: now }),
          tint: (level, piece) => (piece === "glow" || day ? tint(p, level) : pale),
        });
      // It flickers once.
      return [
        shine(a, `bolt${i}`, { at: b.at, rise: 1, stay: 90, fall: 40 }, bolt("first")),
        shine(a, `again${i}`, { at: b.at + 150, rise: 20, stay: 40, fall: 260 }, bolt("again")),
      ];
    });
  const flashes = (a: Accent): NativeElement[] => {
    const lit = () =>
      div()
        .absolute()
        .top(0)
        .left(0)
        .w((wide * a.fraction + 40) * z)
        .h(h)
        .child(
          fade(day ? tint(p, mood) : "#ffffff", day ? "50" : a.size > 0.5 ? "66" : "48", "00", 0.4),
        );
    return [
      shine(a, "flash", { at: 0, rise: 1, stay: 60, fall: 70 }, lit()),
      shine(a, "flash-again", { at: 150, rise: 20, stay: 20, fall: 300 }, lit()),
    ];
  };

  // It comes down out of the clouds, and goes up there again.
  const down = div()
    .id("tornado-comes")
    .absolute()
    .left(0)
    .top(comes ? 0 : -(h + z))
    .size_full()
    .children(
      layers(
        s,
        "twister",
        (look) =>
          look.level === "crit"
            ? [
                wander(
                  s,
                  look,
                  { places: SWAYS, beat: BEAT, grain: 0.5 },
                  film(s, "tornado", {
                    look,
                    x: 0,
                    y: 0,
                    beat: BEAT,
                    tint: (_, piece) =>
                      piece === "light"
                        ? mix(p.crit, "#ffffff", 0.2)
                        : mix(p.crit, "#181d24", 0.34),
                  }),
                ),
              ]
            : [],
        [],
      ),
    );
  const tornado = follow(
    div()
      .id("tornado")
      .absolute()
      .top(0)
      .left(eye * z)
      .w(z)
      .h(h)
      .child(
        p.glide > 0
          ? down.transition("top", { duration: 700, easing: comes ? "ease-out" : "ease-in" })
          : down,
      ),
    "left",
    p,
  );
  // It's twice there: in front of the tornado and behind it, and to be seen in one of them.
  const cow = (front: boolean): NativeElement => {
    const el = div()
      .id(front ? "cow-front" : "cow-back")
      .absolute()
      .left((comes ? eye : wide - STANDS) * z)
      .top((comes ? GROUND - LIFT : GROUND) * z)
      .w(z)
      .h(z)
      .children(
        layers(
          s,
          front ? "cow-front" : "cow-back",
          (look) =>
            look.level === "crit"
              ? [
                  wander(
                    s,
                    look,
                    { places: front ? IN_FRONT : BEHIND, beat: BEAT, grain: 0.5 },
                    film(s, "cow-flies", {
                      look,
                      x: 0,
                      // It turns around its middle.
                      y: -7.5,
                      size: front ? 1 : 0.86,
                      beat: BEAT,
                      order: FLIES,
                    }),
                  ),
                ]
              : front
                ? [film(s, "cow", { look, x: 0, y: 0, beat: calm, order: EATS })]
                : [],
          [],
        ),
      );
    // First it goes up, and then it's drawn in.
    const lifts = { duration: 800, easing: "ease-out" } as const;
    return p.glide > 0 ? follow(el.transition("top", lifts), "left", p) : el;
  };

  return band(s, [
    layer(s, "raining", awake)
      .children(clouds("clouds-back", true))
      .children(layers(s, "rain", rain, []))
      .children(forEach(s, "bolts", bolts, [now]))
      .children(clouds("clouds", false)),
    veil(s, (awake ? x + 16 : 0) * z, "ff"),
    ...layers(s, "sky", (look) => [
      softly(s, "storm-lit", (awake ? x + 20 : 0) * z, tint(p, look.level), day ? "1c" : "20"),
    ]),
    ...forEach(s, "flashes", flashes, [mood]),
    layer(s, "asleep", !awake).child(
      part(s, "asleep", [], () => [
        stars(s),
        film(s, "moon", {
          look: STILL,
          x: 30,
          y: 12,
          tint: () => (day ? mix(p.warn, "#ffffff", 0.4) : "#ffe8aa"),
        }),
        film(s, "cow-asleep", { look: STILL, x: wide - STANDS, y: GROUND }),
        film(s, "zz", { look: STILL, x: wide - 15, y: 19, tint: () => p.muted }),
      ]),
    ),
    ...layers(
      s,
      "meadow",
      (look) =>
        cover(MEADOW).map((i) =>
          film(s, "grass", {
            id: `grass${i}`,
            look,
            x: MEADOW * i,
            y: 0,
            beat: windy,
            order: look.moves ? [1, 2, 3, 4, 5, 6] : [0],
          }),
        ),
      [],
    ),
    ...layers(s, "wet", (look) => [
      div()
        .absolute()
        .left(0)
        .top(33.8 * z)
        .w(w)
        .h(2.2 * z)
        .child(softly(s, "wet-lit", (awake ? x + 6 : 0) * z, tint(p, look.level), "b0")),
    ]),
    layer(s, "awake", awake).children([cow(false), tornado, cow(true)]),
  ]);
}
