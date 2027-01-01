// The City look: the lights go on up to the speed, over a street where the cars
// go faster with it. A finished request is a firework, and past the speed limit
// a monster walks through the streets.

import { div, PathBuilder, type Color, type NativeElement } from "gpui-kit";
import { clamp } from "../../core/format.ts";
import { EVENINGS, firework, HOUSES, PANE, panesOf, street } from "../../core/looks.ts";
import type { Accent, Pace, SceneLook } from "../../core/scenes.ts";
import { BEAT, film, grow, roll, shine, slower } from "../films.ts";
import { follow } from "../parts.ts";
import {
  band,
  block,
  forEach,
  layer,
  layers,
  painted,
  part,
  party,
  round,
  row,
  softly,
  stars,
  STILL,
  tint,
  upTo,
  veil,
  type SceneSpec,
} from "../scene-parts.ts";
import { alpha, isLight, mix, over } from "../theme.ts";
import { SIZE } from "../tokens.ts";

/** Now and then a light goes on or off: five times as slow. */
const blinks = slower(5);
/** So many blinks an evening lasts. */
const LASTS = 4;

/** So many houses are drawn together. */
const SOME = 6;

/** Where the street is, px from the top. */
const STREET = 33;
/** The cars on it: after how many px they come again, where they are, and how far they get each time. */
const TRAFFIC = 108;
const LANES = [
  { to: "left", y: 33.5, cars: [22, 70, 81] },
  { to: "right", y: 34.8, cars: [6, 17, 61] },
] as const;
const DRIVES: Readonly<Record<Pace, number>> = [1, 2, 4];

/** How long a rocket goes up, and how long its stars are to be seen. */
const RISE_MS = 300;
const BURST_MS = 1200;

const step = (look: SceneLook): number => DRIVES[look.pace];

export function city(s: SceneSpec): NativeElement {
  const { width: w, height: h, p, state } = s;
  const z = h / SIZE.band;
  const wide = w / z;
  const awake = s.energy > 0;
  const x = wide * s.fraction;
  const day = isLight(p);
  const level = state.layers[state.front]?.level ?? "ok";
  const ground = over(s.behind, p.hover);
  const wall = mix(ground, p.foreground, day ? 0.3 : 0.17);
  const lamp = day ? "#fff0b8" : "#ffe8aa";
  const glow = (look: SceneLook): Color =>
    day
      ? mix(lamp, "#ffffff", 0.35)
      : mix(mix(lamp, tint(p, look.level), look.level === "ok" ? 0.2 : 0.55), "#ffffff", 0.3);

  // The houses as they are at night: dark, with their windows and what's on their roofs.
  const houses = street(wide).flatMap(({ x: left, kind }) => {
    const house = HOUSES[kind];
    return house === undefined ? [] : [{ left, kind, house, top: STREET - house.height }];
  });
  // The moon is over the lowest one, so that no other hides it.
  const low = houses.findLast(({ house, left }) => house.height === 8 && left < wide - 30);
  const moon = low === undefined ? wide - 12 : low.left + low.house.width / 2;
  type Built = (typeof houses)[number];
  const dark = (some: readonly Built[]): NativeElement[] => {
    let walls = PathBuilder.fill();
    let panes = PathBuilder.fill();
    for (const { left, house, top } of some) {
      const middle = left + house.width / 2;
      walls = block(walls, left * z, top * z, house.width * z, house.height * z);
      if (house.roof === "mast") walls = block(walls, (middle - 0.5) * z, (top - 5) * z, z, 5 * z);
      if (house.roof === "tank")
        walls = block(walls, (left + 3) * z, (top - 2.4) * z, (house.width - 6) * z, 2.6 * z);
      for (const { x: dx, y: dy } of panesOf(house))
        panes = block(panes, (left + dx) * z, (top + dy) * z, PANE.width * z, PANE.height * z);
    }
    return [
      painted(walls.build(), wall),
      painted(panes.build(), alpha(day ? "#ffffff" : p.foreground, day ? "59" : "1f")),
    ];
  };
  /** Somebody is always up. */
  const late = (): NativeElement => {
    let panes = PathBuilder.fill();
    for (const [i, { left, house, top }] of houses.entries()) {
      const at = panesOf(house);
      const up = i % 5 === 1 ? at[(i * 3) % at.length] : undefined;
      if (up !== undefined)
        panes = block(panes, (left + up.x) * z, (top + up.y) * z, PANE.width * z, PANE.height * z);
    }
    return painted(panes.build(), lamp);
  };
  /** The houses with their lights on: one after the other, up to the speed. */
  const lights = houses.map((one) => ({
    ...one,
    on: awake ? clamp((x - one.left - one.house.width / 2 + 14) / 28, 0, 1) : 0,
  }));
  const lit = (look: SceneLook, some: readonly (typeof lights)[number][], from: number) =>
    some.map(({ left, kind, house, top, on }, k) => {
      const i = from + k;
      const evenings = Array.from(
        { length: LASTS * EVENINGS },
        (_, j) => kind * EVENINGS + (Math.floor((j + i * 5) / LASTS) % EVENINGS),
      );
      const el = div()
        .id(`house${i}`)
        .absolute()
        .left(left * z)
        .top(top * z)
        .w(house.width * z)
        .h(house.height * z)
        .bg(mix(wall, tint(p, look.level), day ? 0.5 : 0.32))
        .opacity(on)
        .child(
          film(s, "windows", {
            id: `windows${i}`,
            look,
            x: 0,
            y: 0,
            beat: blinks,
            order: evenings,
            tint: () => glow(look),
          }),
        );
      return p.glide > 0 ? el.transition("opacity", { duration: 260 + 80 * (i % 4) }) : el;
    });

  const traffic = LANES.flatMap(({ to, y, cars }) =>
    roll(s, { id: `lane-${to}`, period: TRAFFIC, beat: BEAT, step, to }, () => {
      let path = PathBuilder.fill();
      for (let from = 0; from < wide + TRAFFIC; from += TRAFFIC)
        for (const car of cars) path = block(path, (from + car) * z, y * z, 3.4 * z, 1.1 * z);
      const lamps = to === "right" ? (day ? alpha(p.foreground, "a6") : "#fff3c4") : p.crit;
      return window
        .paint_path(path.build(), lamps)
        .w(w + TRAFFIC * z)
        .h(h);
    }),
  );

  const colors = level === "ok" ? party(p) : [tint(p, level), mix(p.warn, "#ffffff", 0.25)];
  const fires = (a: Accent): NativeElement[] =>
    firework(a, wide * a.fraction).flatMap((r, i) => {
      const color = colors[r.color % colors.length] ?? p.accent;
      const size = 0.55 + 0.45 * a.size;
      return [
        shine(
          a,
          `rocket${i}`,
          { at: r.at, rise: 30, stay: RISE_MS - 90, fall: 60 },
          div()
            .id(`rocket${i}-${a.id}`)
            .absolute()
            .left((r.x - 0.7) * z)
            .top((a.first ? 30 : r.y) * z)
            .w(1.4 * z)
            .h(5 * z)
            .bg(mix(color, day ? "#000000" : "#ffffff", 0.4))
            .transition("top", { delay: r.at, duration: RISE_MS, easing: "ease-out" }),
        ),
        grow(
          s,
          a,
          {
            id: `burst${i}`,
            name: "burst",
            part: "sparks",
            color,
            from: { x: r.x, y: r.y, size: 0.15 * size },
            to: { x: r.x, y: r.y + 4, size },
          },
          { at: r.at + RISE_MS, ms: BURST_MS },
        ),
        shine(
          a,
          `flash${i}`,
          { at: r.at + RISE_MS - 20, rise: 40, fall: 240 },
          painted(
            round(PathBuilder.fill(), r.x * z, r.y * z, 5 * z).build(),
            day ? alpha(color, "cc") : "#ffffffe0",
          ),
        ),
      ];
    });

  // It comes up from behind the edge, and goes down there again.
  const comes = level === "crit";
  const rises = div()
    .id("monster-rises")
    .absolute()
    .left(0)
    .top(comes ? 0 : h + z)
    .size_full()
    .children(
      state.layers.some((look) => look?.level === "crit")
        ? [
            film(s, "monster", {
              x: 0,
              y: 35,
              beat: BEAT,
              order: Array.from({ length: 30 }, (_, i) => Math.floor(i / 3)),
              tint: () => p.crit,
            }),
            // A finished request makes it breathe fire.
            ...state.accents.map((a) =>
              shine(
                a,
                "breath",
                { at: 80, rise: 120, stay: 900, fall: 300 },
                film(s, "flame", { id: `breath-${a.id}`, x: 13, y: 8.2, size: 0.85, beat: BEAT }),
              ),
            ),
          ]
        : [],
    );
  const monster = follow(
    div()
      .id("monster")
      .absolute()
      .top(0)
      .left(clamp(x - 24, 22, wide - 24) * z)
      .w(z)
      .h(h)
      .child(
        p.glide > 0
          ? rises.transition("top", { duration: 420, easing: comes ? "ease-out" : "ease-in" })
          : rises,
      ),
    "left",
    p,
  );

  const pavement = (el: NativeElement) =>
    el
      .absolute()
      .left(0)
      .top(STREET * z)
      .w(w)
      .h(h - STREET * z);
  return band(s, [
    ...layers(s, "sky", (look) => [softly(s, "sky-lit", x * z, tint(p, look.level), "1c")]),
    pavement(div()).bg(alpha(p.foreground, "1c")),
    ...layers(s, "street", (look) => [
      pavement(div()).child(softly(s, "street-lit", x * z, tint(p, look.level), "4d")),
    ]),
    layer(s, "traffic", awake).children(traffic),
    pavement(div())
      .overflow_hidden()
      .child(veil(s, x * z, "e0")),
    part(s, "night", [], () => [
      stars(s),
      film(s, "moon", {
        look: STILL,
        x: moon,
        y: 9,
        tint: () => (day ? mix(p.warn, "#ffffff", 0.4) : lamp),
      }),
    ]),
    ...forEach(s, "fires", fires, [level]),
    ...row(s, "houses", SOME, houses, dark),
    layer(s, "asleep", !awake).child(
      part(s, "asleep", [], () => [
        late(),
        film(s, "zz", { look: STILL, x: 27, y: 11, tint: () => p.muted }),
      ]),
    ),
    // The box glides along with the speed: so the lights come on one after the other.
    upTo(
      s,
      "lit",
      (x + 16) * z,
      layers(s, "lights", (look, side) =>
        row(s, `lights-${side}`, SOME, lights, (some, from) => lit(look, some, from), [look]),
      ),
    ),
    monster,
  ]);
}
