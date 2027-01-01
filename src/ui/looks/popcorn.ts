// The Popcorn look: a pan with corn in it, and gas flames below it up to the
// speed. So far it's a heap of popcorn, higher at more speed. A finished request
// is a big pop. Near the speed limit it's caramel, and past it hot chili, that
// jumps out of the pan.

import { div, type NativeElement } from "gpui-kit";
import type { FilmName } from "../../core/films.ts";
import { COLUMN, heapAt, HOPS, PAN, pops, SPINS, type Pop } from "../../core/looks.ts";
import type { Level } from "../../core/model.ts";
import type { Accent, Pace, SceneLook } from "../../core/scenes.ts";
import { BEAT, film, leap, numbers, type Place, wander } from "../films.ts";
import type { Child } from "../kept.ts";
import { follow } from "../parts.ts";
import {
  band,
  layer,
  layers,
  part,
  reachOf,
  row,
  softly,
  STILL,
  tint,
  veil,
  type SceneSpec,
} from "../scene-parts.ts";
import { alpha, isLight } from "../theme.ts";
import { SIZE } from "../tokens.ts";

/** The heap at each level, and which color of the flying pieces that is. */
const heapOf = (level: Level): { name: FilmName; tone: number } =>
  level === "crit"
    ? { name: "heap-chili", tone: 2 }
    : level === "warn"
      ? { name: "heap-caramel", tone: 1 }
      : { name: "heap", tone: 0 };
/** The kernels and the flames are in pieces of this many px. */
const KERNELS = 42.5;
const FLAMES = 48;
/** Where a flying piece starts and ends: below the bottom of the pan, where nobody sees it. */
const BELOW = PAN + 6;
/** So many columns are drawn together, and so many of what flies. */
const SOME = 7;
const FEW = 4;

const spinning = (tone: number, late: number): number[] =>
  numbers(SPINS).map((i) => tone * SPINS + ((i + late) % SPINS));

/** So far apart are the places where something pops now and then, px, and after so many ticks it all comes again. */
const POPPERS = { apart: 37, round: 48 } as const;
/** How many times each of them pops until then. */
const POPS: Readonly<Record<Pace, number>> = [1, 2, 3];

/** One flight: how far aside, how high, and how many ticks it takes. */
interface Flight {
  aside: number;
  high: number;
  ticks: number;
}

/** Where a piece is, tick after tick, when it makes these flights one after the other. */
function flying(flights: readonly Flight[], late: number): Place[] {
  const places: Place[] = numbers(POPPERS.round).map(() => [0, 0]);
  for (const [n, { aside, high, ticks }] of flights.entries()) {
    const start = late + Math.round((POPPERS.round * n) / flights.length);
    for (let i = 1; i < ticks; i++) {
      const u = i / ticks;
      places[(start + i) % POPPERS.round] = [aside * u, -high * 4 * u * (1 - u)];
    }
  }
  return places;
}

/** Past the speed limit they jump out ahead of the heap, near it hardly. */
const JUMPS: Readonly<Partial<Record<Level, readonly Flight[]>>> = {
  warn: [
    { aside: 26, high: 26, ticks: 12 },
    { aside: 34, high: 29, ticks: 13 },
  ],
  crit: [
    { aside: 52, high: 31, ticks: 15 },
    { aside: 76, high: 33, ticks: 16 },
    { aside: 40, high: 28, ticks: 14 },
  ],
};
const JUMPERS: Readonly<Record<Level, number>> = { idle: 0, ok: 0, warn: 1, crit: 3 };

export function popcorn(s: SceneSpec): NativeElement {
  const { width: w, height: h, p, state } = s;
  const z = h / SIZE.band;
  const wide = w / z;
  const awake = s.energy > 0;
  /** Where the heap ends. */
  const x = awake ? wide * s.fraction : -10;
  // While it glides back, more of it is still in sight.
  const long = Math.max(x, wide * reachOf(s));

  // All of it hangs on its end, that glides to the speed.
  const columns = numbers(Math.max(0, Math.ceil(long / COLUMN) + 1)).map((i) => {
    const behind = COLUMN * (i + 0.5);
    return { i, behind, top: PAN - heapAt(behind, s.energy) };
  });
  const column = ({ i, behind, top }: (typeof columns)[number]): NativeElement =>
    follow(
      div()
        .id(`column${i}`)
        .absolute()
        .left(-(behind + 11) * z)
        .top(top * z)
        .w(z)
        .h(z)
        .children(
          layers(s, "corn", (look) => [
            film(s, heapOf(look.level).name, {
              id: `heap${i}`,
              look,
              x: 0,
              y: 0,
              beat: BEAT,
              // Neighbors lie in another way, and hop at another time.
              order: numbers(HOPS).map((n) => (i % 2) * HOPS + ((n + 3 * i) % HOPS)),
            }),
          ]),
        ),
      "top",
      p,
    );
  const piece = (
    look: SceneLook,
    id: string,
    at: number,
    late: number,
    flights: readonly Flight[],
  ) =>
    wander(
      s,
      look,
      { places: flying(flights, late), beat: BEAT, grain: 0.5 },
      film(s, "corn", {
        id,
        look,
        x: at,
        y: BELOW,
        beat: BEAT,
        order: spinning(heapOf(look.level).tone, late),
      }),
    );
  // How high they pop goes along in steps with the heap: each is another way to fly.
  const steps = Math.round(20 * s.energy) / 20;
  const places = numbers(Math.max(0, Math.floor((long + 8) / POPPERS.apart))).map((k) => {
    const behind = 22 + POPPERS.apart * k;
    return { k, behind, room: PAN - heapAt(behind, steps) - 11 };
  });
  const popper = (look: SceneLook, { k, behind, room }: (typeof places)[number]) => {
    const hot = look.level === "crit";
    const flights = numbers(hot ? 4 : POPS[look.pace]).map((n) => ({
      aside: [11, -8, 15, -12][(k + 2 * n) % 4] ?? 0,
      high: BELOW - 5 - room * (hot ? 0.15 : 0.3) * ((3 * k + 5 * n) % 4),
      ticks: 12,
    }));
    return piece(look, `popper${k}`, -behind, 17 * k, flights);
  };
  const poppers = (look: SceneLook, side: number): Child[] => [
    ...row(s, `poppers-${side}`, FEW, places, (some) => some.map((one) => popper(look, one)), [
      look,
    ]),
    part(s, `jumpers-${side}`, [look], () =>
      numbers(JUMPERS[look.level]).map((k) =>
        // Each at its own time.
        piece(look, `jumper${k}`, -12, 7 + 21 * k, JUMPS[look.level] ?? []),
      ),
    ),
  ];
  const pop = (look: SceneLook, a: Accent, some: readonly Pop[], from: number) =>
    some.map((o, k) => {
      const i = from + k;
      return div()
        .id(`aside${i}-${a.id}`)
        .absolute()
        .top(BELOW * z)
        .left((-o.behind + (a.first ? 0 : o.aside)) * z)
        .w(z)
        .h(z)
        .transition("left", { delay: o.at, duration: 2 * o.ms, easing: "linear" })
        .child(
          leap(
            a,
            `pop${i}`,
            { at: o.at, out: o.ms, back: o.ms, top: -o.high * z },
            film(s, "corn", {
              id: `corn${i}`,
              look,
              x: 0,
              y: 0,
              beat: BEAT,
              order: spinning(heapOf(look.level).tone, i),
            }),
          ),
        );
    });
  const burst = (look: SceneLook, side: number, a: Accent): Child[] =>
    row(
      s,
      `pops-${side}-${a.slot}`,
      FEW,
      pops(a, wide * a.fraction),
      (some, from) => pop(look, a, some, from),
      [look, a],
    );
  const heap = follow(
    div()
      .id("heap")
      .absolute()
      .top(0)
      .left(x * z)
      .w(z)
      .h(h)
      .children(layers(s, "poppers", poppers))
      .children(
        layers(s, "pops", (look, side) => state.accents.flatMap((a) => burst(look, side, a))),
      )
      .child(
        state.accents.reduce(
          (inner, a) =>
            leap(a, "heap", { at: 0, out: 110, back: 170, top: -2.5 * a.size * z }, inner),
          div()
            .absolute()
            .top(0)
            .left(0)
            .size_full()
            .children(
              row(s, "columns", SOME, columns, (some) => some.map(column), [
                state.layers,
                state.front,
              ]),
            ),
        ),
      ),
    "left",
    p,
  );

  const corn = numbers(Math.ceil(wide / KERNELS)).map((i) => ({
    i,
    hot: awake && Math.abs(KERNELS * (i + 0.5) - x) < 38,
  }));
  const kernels = (look: SceneLook, { i, hot }: (typeof corn)[number]) =>
    film(s, "kernels", {
      id: `kernels${i}`,
      look,
      x: KERNELS * i,
      y: PAN,
      beat: BEAT,
      order: hot ? [1, 2, 3, 4, 5, 6] : [0],
    });
  const line = (el: NativeElement, top: number, high: number) =>
    el
      .absolute()
      .left(0)
      .top(top * z)
      .w(w)
      .h(high * z);
  return band(s, [
    ...layers(s, "glow", (look) => [
      softly(s, "glow-lit", (x + 10) * z, tint(p, look.level), isLight(p) ? "1c" : "20"),
    ]),
    layer(s, "fire", awake).children(
      layers(
        s,
        "burner",
        (look) =>
          numbers(Math.ceil(wide / FLAMES)).map((i) =>
            film(s, "burner", {
              id: `burner${i}`,
              look,
              x: FLAMES * i,
              y: SIZE.band,
              beat: BEAT,
              tint: (level) => tint(p, level),
            }),
          ),
        [],
      ),
    ),
    line(div(), PAN + 1.8, SIZE.band - PAN - 1.8)
      .overflow_hidden()
      .child(veil(s, x * z, "ff")),
    line(div(), PAN, 1.8).bg(alpha(p.foreground, "40")),
    ...layers(s, "pan", (look) => [
      line(div(), PAN, 1.8).child(softly(s, "pan-lit", (x + 6) * z, tint(p, look.level), "ff")),
    ]),
    ...layers(s, "kernels", (look, side) =>
      row(s, `kernels-${side}`, SOME, corn, (some) => some.map((one) => kernels(look, one)), [
        look,
      ]),
    ),
    // What's in the pan doesn't go through its bottom.
    line(div(), 0, PAN)
      .overflow_hidden()
      .child(layer(s, "awake", awake).child(heap)),
    layer(s, "asleep", !awake).child(
      part(s, "asleep", [], () => [
        film(s, "corn-asleep", { look: STILL, x: 25, y: PAN - 7 }),
        film(s, "zz", { look: STILL, x: 37, y: 16, tint: () => p.muted }),
      ]),
    ),
  ]);
}
