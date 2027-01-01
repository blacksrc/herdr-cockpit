// The Aquarium look: more speed, more fish. They swim on, and the bottom of the
// sea goes by below them. A finished request drops food for them. Near the speed
// limit there's a shadow in the water, and past it the shark.

import { div, PathBuilder, svg, type Color, type NativeElement, type Path } from "gpui-kit";
import { clamp } from "../../core/format.ts";
import { FISH_KINDS, feast, REEF, school, TAILS, wag } from "../../core/looks.ts";
import type { Accent, Pace, SceneLook } from "../../core/scenes.ts";
import { BEAT, fileOf, film, leap, type Place, roll, shine, slower, wander } from "../films.ts";
import type { Child } from "../kept.ts";
import { follow } from "../parts.ts";
import {
  asItPasses,
  band,
  forEach,
  hills,
  HILLS,
  layer,
  layers,
  part,
  reachOf,
  softly,
  STILL,
  tint,
  veil,
  type SceneSpec,
} from "../scene-parts.ts";
import { alpha, isLight, mix } from "../theme.ts";
import { SIZE } from "../tokens.ts";

/** The plants sway, and what's further away goes by, some times as slowly: so all of it moves on the same ticks. */
const [swaying, rocky, sunny] = [slower(3), slower(2), slower(4)];
/** How many px a tick the bottom goes by. */
const SWIMS: Readonly<Record<Pace, number>> = [1, 2, 4];
/** The rays of light come again after so many px. */
const RAYS = 64;

const TAU = Math.PI * 2;
const round = (count: number, place: (u: number) => Place): Place[] =>
  Array.from({ length: count }, (_, i) => place((TAU * i) / count));
/** How a fish swims about where it is; each one starts somewhere else on it. */
const DRIFT = round(48, (u) => [5 * Math.sin(u), 1.6 * Math.sin(2 * u + 0.6)]);
const drift = (late: number): Place[] => [...DRIFT.slice(late), ...DRIFT.slice(0, late)];
/** The one in front only bobs. */
const BOBS = round(40, (u) => [0, 2 * Math.sin(u)]);
const HUNTS = round(48, (u) => [6 * Math.sin(u), 2 * Math.sin(2 * u)]);
/** Its mouth opens and closes, and its tail goes with it. */
const BITES = Array.from({ length: 16 }, (_, i) =>
  Math.round(3.5 * (1 - Math.cos((TAU * i) / 16))),
);
/** The shadow goes to and fro; its film has it first to the right, and then to the left. */
const PROWLS = round(160, (u) => [52 * Math.sin(u), 1.5 * Math.sin(3 * u)]);
const PROWLING = PROWLS.map((_, i) => {
  const right = Math.cos((TAU * i) / PROWLS.length) >= 0;
  return (right ? 0 : 4) + Math.round(1.5 * (1 - Math.cos((TAU * i) / 16)));
});

/** How far the shark's middle is behind the speed, px, and how deep all of them are. */
const SHARK = 62;
const DEEP = 17;
const COMES = { duration: 1000, easing: "ease-out" } as const;
const LEAVES = { delay: 600, duration: 1 } as const;

function rays(s: SceneSpec): Path {
  const z = s.height / SIZE.band;
  let path = PathBuilder.fill();
  for (let from = 0; from < s.width / z + RAYS + 12; from += RAYS)
    for (const [x, wide] of [
      [6, 11],
      [36, 5],
    ] as const) {
      const at = (from + x) * z;
      path = path
        .move_to(at, 0)
        .line_to(at + wide * z, 0)
        .line_to(at + (wide - 11) * z, s.height)
        .line_to(at - 11 * z, s.height)
        .close();
    }
  return path.build();
}

export function aquarium(s: SceneSpec): NativeElement {
  const { width: w, height: h, p, state } = s;
  const z = h / SIZE.band;
  const wide = w / z;
  const awake = s.energy > 0;
  /** The nose of the fish in front. */
  const x = clamp(wide * s.fraction, 18, wide - 6);
  const day = isLight(p);
  const chased = state.layers[state.front]?.level === "crit";
  const air = day ? mix(p.accent, "#ffffff", 0.2) : "#ffffff";

  const goesBy = (id: string, path: () => Path, color: (look: SceneLook) => Color, spec: object) =>
    roll(s, { id, period: HILLS, beat: rocky, step: () => 1, ...spec }, (look) =>
      window
        .paint_path(path(), color(look))
        .w(w + HILLS * z)
        .h(h),
    );
  /** What's on the bottom, one round after the other. */
  const bottom = (id: string, picture: (look: SceneLook, i: number) => NativeElement) =>
    roll(s, { id, period: REEF, beat: BEAT, step: (look) => SWIMS[look.pace] }, (look) =>
      div()
        .relative()
        .w(w + REEF * z)
        .h(h)
        .children(
          Array.from({ length: Math.ceil((wide + REEF) / REEF) }, (_, i) => picture(look, i)),
        ),
    );

  const end = Math.max(x, wide * reachOf(s));
  const fishes = school(wide).map((f, i) => {
    const near = chased ? Math.exp(-(((f.x - x + SHARK) / 40) ** 2)) : 0;
    return {
      f,
      i,
      deep: clamp(f.y + near * (f.y > DEEP ? 14 : -14), 5, 31),
      shows: awake ? clamp((x - f.x - 14) / 20, 0, 1) : 0,
      comes: f.x + 14 <= end,
    };
  });
  const swims = ({ f, i, comes, deep, shows }: (typeof fishes)[number]): NativeElement => {
    const el = div()
      .id(`fish-at${i}`)
      .absolute()
      .left(f.x * z)
      .top(deep * z)
      .w(z)
      .h(z)
      .opacity(shows)
      .children(
        comes
          ? layers(
              s,
              `fish${i}`,
              (look) => [
                wander(
                  s,
                  look,
                  { places: drift(f.late), beat: BEAT, grain: 0.5 },
                  film(s, "fish", {
                    look,
                    x: 0,
                    y: 0,
                    size: f.size,
                    beat: BEAT,
                    order: wag(f.late).map(
                      (way) => (f.kind + (look.level === "crit" ? FISH_KINDS : 0)) * TAILS + way,
                    ),
                  }),
                ),
              ],
              [],
            )
          : [],
      );
    return p.glide > 0
      ? el
          .transition("opacity", asItPasses(s, f.x + 14, f.x + 34))
          .transition("top", { duration: 600, easing: "ease-out" })
      : el;
  };
  /** They dash for the food, and come back; some are faster than others. */
  const dashing = (group: number): Child => {
    const some = fishes.filter(({ i }) => i % 3 === group);
    return state.accents.reduce<Child>(
      (inner, a) =>
        leap(
          a,
          `dash${group}`,
          {
            at: 40 * group,
            out: 260,
            back: 900,
            left: (6 + 2.5 * group) * (0.6 + 0.4 * a.size) * z,
          },
          inner,
        ),
      part(s, `shoal${group}`, [some, state.from, s.fraction, state.layers, state.front], () =>
        some.map(swims),
      ),
    );
  };
  const crumbs = (a: Accent): NativeElement[] =>
    feast(a, wide * a.fraction).map((c, i) => {
      const [from, to] = c.bubble ? [31, 4] : [-1, 27];
      const size = (c.bubble ? 8 : 2.4) * c.size;
      const el = div()
        .id(`crumb${i}-${a.id}`)
        .absolute()
        .left((c.x - size / 2) * z)
        .top(((a.first ? from : to) - size / 2) * z)
        .w(size * z)
        .h((c.bubble ? size : size * 0.8) * z)
        .transition("top", { delay: c.at, duration: 1500, easing: "linear" });
      return shine(
        a,
        `crumb${i}`,
        { at: c.at, rise: 80, stay: 760, fall: 620 },
        c.bubble
          ? el.child(svg(fileOf("bubble", "bubble")).text_color(air).size_full())
          : el.rounded(size * z).bg(i % 2 === 0 ? "#ecba78" : "#d99250"),
      );
    });

  // It comes from the left; when it leaves, it fades first, and is back there after that.
  const comes = div()
    .id("shark-comes")
    .absolute()
    .top(0)
    .left(chased ? 0 : -(x + 40) * z)
    .size_full()
    .children(
      layers(
        s,
        "chase",
        (look) =>
          look.level === "crit"
            ? [
                wander(
                  s,
                  look,
                  { places: HUNTS, beat: BEAT, grain: 0.5 },
                  film(s, "shark", {
                    look,
                    x: -SHARK,
                    y: DEEP,
                    beat: BEAT,
                    order: BITES,
                    tint: () => p.crit,
                  }),
                ),
              ]
            : [],
        [],
      ),
    );
  const leader = follow(
    div()
      .id("leader")
      .absolute()
      .top(0)
      .left(x * z)
      .w(z)
      .h(h)
      .children([p.glide > 0 ? comes.transition("left", chased ? COMES : LEAVES) : comes])
      .child(
        state.accents.reduce(
          (inner, a) => leap(a, "leads", { at: 0, out: 220, back: 700, left: 4 * z }, inner),
          div()
            .absolute()
            .top(0)
            .left(0)
            .size_full()
            .children(
              layers(
                s,
                "leads",
                (look) => {
                  const scared = look.level === "crit";
                  const color = scared ? p.warn : tint(p, look.level);
                  return [
                    wander(
                      s,
                      look,
                      { places: BOBS, beat: BEAT, grain: 0.5 },
                      film(s, "leader", {
                        look,
                        x: -8,
                        y: DEEP,
                        beat: BEAT,
                        order: wag(0).map((way) => way + (scared ? TAILS : 0)),
                        tint: (_, piece) =>
                          piece === "fins" ? mix(color, "#181d24", 0.28) : color,
                      }),
                    ),
                  ];
                },
                [],
              ),
            ),
        ),
      ),
    "left",
    p,
  );

  return band(s, [
    ...layers(s, "water", (look) => [
      softly(s, "water-lit", (x + 16) * z, tint(p, look.level), day ? "38" : "42"),
    ]),
    ...goesBy(
      "rays",
      () => rays(s),
      () => (day ? "#ffffff80" : "#ffffff0d"),
      {
        period: RAYS,
        beat: sunny,
      },
    ),
    ...goesBy(
      "rocks",
      () => hills(s, 36, 17, 2),
      (look) => alpha(tint(p, look.level), "2e"),
      {},
    ),
    ...layers(s, "shadow", (look, side) =>
      look.level === "warn"
        ? [
            follow(
              div()
                .id("shadow-at")
                .absolute()
                .top(0)
                .left(x * 0.5 * z)
                .w(z)
                .h(h)
                .child(
                  part(s, `prowls-${side}`, [look], () => [
                    wander(
                      s,
                      look,
                      { places: PROWLS, beat: BEAT },
                      film(s, "shadow", {
                        look,
                        x: 0,
                        y: DEEP - 1,
                        size: 0.86,
                        beat: BEAT,
                        order: PROWLING,
                        tint: () => (day ? "#181d2466" : "#0b0e1299"),
                      }),
                    ),
                  ]),
                ),
              "left",
              p,
            ),
          ]
        : [],
    ),
    ...bottom("reef", (look, i) =>
      film(s, "reef", { id: `reef${i}`, look, x: REEF * i, y: 0, beat: swaying }),
    ),
    veil(s, awake ? x * z : 0),
    layer(s, "asleep", !awake).child(
      part(s, "asleep", [], () => [
        film(s, "leader", {
          look: STILL,
          x: 26,
          y: 28.4,
          size: 0.85,
          order: [TAILS * 2],
          tint: (_, piece) => (piece === "fins" ? mix(p.accent, "#181d24", 0.28) : p.accent),
        }),
        film(s, "zz", { look: STILL, x: 36, y: 21, tint: () => p.muted }),
      ]),
    ),
    layer(s, "awake", awake)
      .children(
        bottom("air", (look, i) =>
          film(s, "bubbles", {
            id: `air${i}`,
            look,
            x: REEF * i + 73,
            y: 25,
            beat: BEAT,
            tint: () => alpha(air, "b0"),
          }),
        ),
      )
      .children([0, 1, 2].map(dashing))
      .child(leader)
      .children(forEach(s, "crumbs", crumbs)),
  ]);
}
