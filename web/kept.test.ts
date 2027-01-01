// The speed bar's looks are drawn in parts that Herdr keeps, and a part is drawn
// again only when something it says it depends on has changed. If it forgets to
// name something, it goes on showing how that was before. So here every part is
// drawn each time: as long as what it names is the same, it has to be as well.

import { runInThisContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { dice } from "../src/core/dice.ts";
import type { Level } from "../src/core/model.ts";
import { SceneMemory, SPEED_STYLES, type SceneState } from "../src/core/scenes.ts";

// The stand-ins for Herdr's modules want a page, but these tests only look at descriptions.
vi.hoisted(() => {
  Object.assign(globalThis, {
    document: Object.assign(new EventTarget(), { body: null }),
    window: new EventTarget(),
  });
});
import { Kept, type Child, type Keep } from "../src/ui/kept.ts";
import { scene } from "../src/ui/scenes.ts";
import { palette } from "../src/ui/theme.ts";
import { El, Kept as View } from "./herdr/elements.ts";
import { Focus, type Context } from "./herdr/view.ts";

const LOOKS = SPEED_STYLES.map((s) => s.id).filter((id) => id !== "bar");
type Look = (typeof LOOKS)[number];

/** Draws every part right where it is. */
const inOneGo: Keep = (_id, _on, draw) => draw();

/** What a description says, all of it, as plain data. */
function plain(v: unknown): unknown {
  if (v instanceof View) return plain(v.draw());
  if (v instanceof Map) return [...v].map(plain);
  if (Array.isArray(v)) return v.map(plain);
  if (typeof v !== "object" || v === null) return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
}
const told = (el: Child): string => JSON.stringify(plain(el));

const LEVELS: readonly Level[] = ["ok", "ok", "warn", "crit"];
const GROUND = "#1d1f23";

interface Moment {
  energy: number;
  fraction: number;
  limitFraction: number | null;
  state: SceneState;
  width: number;
  glide: number;
}

/** A few minutes in a look's life: the speed goes up and down, requests finish, the window changes its size. */
function life(look: Look, count: number): Moment[] {
  const chance = dice(LOOKS.indexOf(look) + 3);
  const memory = new SceneMemory();
  const recent: { t: number; tokens: number }[] = [];
  const moments: Moment[] = [];
  let [now, energy, width, glide, moves] = [1_798_000_000_000, 0.5, 432, 600, true];
  let level: Level = "ok";
  for (let i = 0; i < count; i++) {
    now += 20 + 1400 * chance() ** 2;
    if (chance() < 0.3) energy = Math.max(0, 1.4 * chance() - 0.15);
    if (chance() < 0.25) level = LEVELS[Math.floor(LEVELS.length * chance())] ?? "ok";
    if (chance() < 0.3)
      recent.push({ t: Math.round(now), tokens: Math.round(200_000 ** chance()) });
    if (chance() < 0.03) width = 300 + Math.round(200 * chance());
    if (chance() < 0.03) glide = glide === 0 ? 600 : 0;
    if (chance() < 0.05) moves = !moves;
    memory.see([...recent], "new", now);
    if (chance() < 0.5) memory.start();
    const fraction = Math.min(1, energy * 0.8);
    const limitFraction = chance() < 0.1 ? null : 0.8;
    const state = memory.show({ energy, fraction, level }, moves, now, look);
    moments.push({ energy, fraction, limitFraction, state, width, glide });
  }
  return moments;
}

const draw = (look: Look, { glide, ...m }: Moment, keep: Keep): Child =>
  scene(look, { id: "look", height: 36, behind: GROUND, p: palette(glide), ...m }, keep) ??
  new El();

describe("a look in parts", () => {
  it.each(LOOKS)("%s names all that its parts depend on", (look) => {
    const known = new Map<string, string>();
    const wrong = new Set<string>();
    const keep: Keep = (id, on, body) => {
      const el = body();
      const [key, now] = [`${id} ${JSON.stringify(on)}`, told(el)];
      if ((known.get(key) ?? now) !== now) wrong.add(id);
      known.set(key, now);
      return el;
    };
    for (const moment of life(look, 60)) draw(look, moment, keep);
    expect([...wrong]).toEqual([]);
  });
});

/** Where a view is in a description. */
class Place extends El {
  constructor(readonly view: View) {
    super();
  }
}
/** Runs `body`, which never ends, and stops it after `ms`, as Herdr does: no `catch` or `finally` in it hears of that. */
function cutShort(body: () => void, ms: number): void {
  Object.assign(globalThis, { cutShort: body });
  try {
    runInThisContext("cutShort()", { timeout: ms });
  } catch (error) {
    if (!String(error).includes("timed out")) throw error;
  }
}

/**
 * Herdr, as far as its views go. It draws one that's new in its place, and after
 * that only in the next frame once it was asked to. It misses what's asked while
 * it still draws a frame, and a drawing can be stopped halfway. No view can be
 * in a drawing twice, and only the panel's start and its timer can make any.
 */
class Herdr {
  drawings = 0;
  views = 0;
  /** How often a part was asked for. */
  asks = 0;
  /** The panel can't be seen, so nothing is drawn. */
  hidden = false;
  /** How likely it is that a part's drawing is stopped. */
  stops = 0;
  private stopping = false;
  /** That drawing has come to where it's stopped. */
  private halfway = false;
  private readonly chance = dice(7);
  private readonly drawn = new Map<View, { render: () => El; shown: El | null }>();
  private readonly asked = new Set<View>();
  /** The views in the drawing that's being made; null between two. */
  private inside: Set<View> | null = null;
  private phase: "panel" | "frame" | "between" | "other" = "panel";
  private readonly panel: View;
  private readonly kept: Kept;

  /** With a panel in it that `build` makes, out of parts; `twice` in one drawing, as when the keyboard moves. */
  constructor(
    private readonly build: (keep: Keep) => El,
    twice = false,
  ) {
    this.panel = this.add(() => {
      this.kept.start();
      const el = build(this.keep);
      if (!twice) return el;
      this.kept.start(true);
      return build(this.keep);
    });
    this.kept = new Kept(this.cx);
  }

  private readonly keep: Keep = (id, on, body) =>
    this.kept.keep(id, on, () => {
      const el = body();
      while (this.stopping && this.inside !== null) this.halfway = true;
      return el;
    });

  /** What the panel gets to work with. */
  private readonly cx: Context = {
    notify: (view = this.panel) => {
      if (this.inside !== null) throw new Error("a drawing can't ask for another one");
      if (this.phase === "other" && view !== this.panel) throw new Error("not from this copy");
      if (view !== this.panel) this.asks += 1;
      if (this.phase !== "frame") this.asked.add(view);
    },
    new: (Inner, props) => {
      if (this.phase !== "panel") throw new Error("this view wouldn't stay");
      this.views += 1;
      const view = new Inner();
      view.init(props, this.cx);
      return this.add(() => view.render(this.cx));
    },
    spawn: () => ({ cancel() {} }),
    sleep: () => Promise.resolve(),
    timer: { every: () => ({ cancel() {} }) },
    stop_propagation() {},
    write_to_clipboard() {},
    focus_handle: () => new Focus(),
    bind_keys: () => 0,
  };

  private add(render: () => El): View {
    const view: View = new View(() => {
      if (this.inside?.has(view)) throw new Error("a view is in one drawing twice");
      this.inside?.add(view);
      return new Place(view);
    });
    this.drawn.set(view, { render, shown: null });
    return view;
  }

  private show(view: View): void {
    const known = this.drawn.get(view);
    if (known === undefined) return;
    if (known.shown === null || this.asked.has(view)) {
      this.asked.delete(view);
      this.drawings += 1;
      let shown = new El();
      const make = (): void => {
        this.inside = new Set();
        shown = known.render();
      };
      this.stopping = view !== this.panel && this.chance() < this.stops;
      this.halfway = false;
      if (!this.stopping) make();
      // When the computer is busy, the time can be up before it's halfway. Then it's made once more.
      for (let ms = 2; this.stopping && !this.halfway; ms *= 2) cutShort(make, ms);
      known.shown = shown;
      this.inside = null;
    }
    const look = (el: El): void => {
      if (el instanceof Place) this.show(el.view);
      for (const kid of el.kids) if (kid instanceof El) look(kid);
    };
    if (known.shown !== null) look(known.shown);
  }

  /** One frame, and what's put off until after each drawing in it. */
  async frame(): Promise<void> {
    if (this.hidden) return;
    this.phase = "frame";
    this.show(this.panel);
    for (let turn = 0; turn < 4; turn++) await Promise.resolve();
    this.phase = "between";
  }

  /** Something has changed: the panel works that out, asks for its drawing, and gets it. `from` whose task? */
  async redraw(from: "panel" | "other" = "panel"): Promise<void> {
    this.phase = from;
    this.kept.ahead(() => this.build(this.keep));
    this.cx.notify();
    await this.frame();
  }
  /** Herdr draws the panel by itself. */
  async itself(): Promise<void> {
    this.cx.notify();
    await this.frame();
  }
  /** Herdr draws everything by itself: it has another theme. */
  async all(): Promise<void> {
    for (const view of this.drawn.keys()) this.asked.add(view);
    await this.frame();
  }
  /** The panel's timer, and the frame after it. */
  async tick(): Promise<void> {
    this.phase = "panel";
    this.kept.tick();
    await this.frame();
  }

  /** What's to be seen. */
  get screen(): string {
    const seen = (v: unknown): unknown => {
      if (v instanceof Place) return seen(this.drawn.get(v.view)?.shown);
      if (v instanceof Map) return [...v].map(seen);
      if (Array.isArray(v)) return v.map(seen);
      if (typeof v !== "object" || v === null) return v;
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, seen(x)]));
    };
    return JSON.stringify(seen(new Place(this.panel)));
  }
}

/** Names parts apart that are on a page more than once. */
const named =
  (keep: Keep, n: number): Keep =>
  (id, on, body) =>
    keep(`${n} ${id}`, on, body);
/** A page with these looks on it. */
const page = (looks: readonly (readonly [Look, Moment])[], keep: Keep): El =>
  new El().children(looks.map(([look, moment]) => draw(look, moment, keep)));

describe("the parts that Herdr keeps", () => {
  const all = LOOKS.flatMap((look) => life(look, 1).map((moment) => [look, moment] as const));

  it.each(LOOKS)("draw the whole %s in the same frame as the panel", async (look) => {
    let shown: [Look, Moment][] = [];
    const herdr = new Herdr((keep) => page(shown, keep));
    for (const moment of life(look, 30)) {
      shown = [[look, moment]];
      await herdr.redraw();
      expect(herdr.screen).toBe(told(page(shown, inOneGo)));
    }
  });

  it.each(LOOKS)(
    "draw the whole %s one tick later when another copy has the news",
    async (look) => {
      let shown: [Look, Moment][] = [];
      const herdr = new Herdr((keep) => page(shown, keep));
      for (const moment of life(look, 20)) {
        shown = [[look, moment]];
        await herdr.redraw("other");
        await herdr.tick();
        expect(herdr.screen).toBe(told(page(shown, inOneGo)));
      }
    },
  );

  it("aren't drawn again when nothing in them has changed", async () => {
    const herdr = new Herdr((keep) => page(all, keep));
    await herdr.redraw();
    const { drawings } = herdr;
    await herdr.redraw();
    await herdr.tick();
    expect(herdr.drawings).toBe(drawings + 1);
  });

  it("are right one tick after drawings that were stopped, or that Herdr made itself", async () => {
    let shown = all;
    const herdr = new Herdr((keep) => page(shown, keep));
    await herdr.redraw();
    const right = (): void => expect(herdr.screen).toBe(told(page(shown, inOneGo)));
    for (const time of [1, 2, 3, 4, 5]) {
      shown = LOOKS.flatMap((look) =>
        life(look, 9)
          .slice(time, time + 1)
          .map((m) => [look, m] as const),
      );
      herdr.stops = 0.15;
      await herdr.redraw();
      await herdr.all();
      herdr.stops = 0;
      await herdr.tick();
      right();
    }
    shown = all;
    await herdr.itself();
    await herdr.tick();
    right();
  });

  it("are all there again when their page comes back", async () => {
    let shown: typeof all = all;
    const herdr = new Herdr((keep) => page(shown, keep));
    await herdr.redraw();
    shown = [];
    await herdr.redraw();
    shown = LOOKS.flatMap((look) =>
      life(look, 5)
        .slice(4)
        .map((m) => [look, m] as const),
    );
    await herdr.redraw();
    expect(herdr.screen).toBe(told(page(shown, inOneGo)));
  });

  it("aren't asked for on and on while nobody sees the panel", async () => {
    let shown: typeof all = all;
    const herdr = new Herdr((keep) => page(shown, keep));
    await herdr.redraw();
    herdr.hidden = true;
    shown = LOOKS.flatMap((look) =>
      life(look, 5)
        .slice(4)
        .map((m) => [look, m] as const),
    );
    await herdr.redraw();
    for (let i = 0; i < 10; i++) await herdr.tick();
    const { asks } = herdr;
    for (let i = 0; i < 10; i++) await herdr.tick();
    expect(herdr.asks).toBe(asks);
    herdr.hidden = false;
    await herdr.itself();
    await herdr.tick();
    expect(herdr.screen).toBe(told(page(shown, inOneGo)));
  });

  it("can be on a panel that's built twice in one drawing", async () => {
    const herdr = new Herdr((keep) => page(all, keep), true);
    await herdr.redraw();
    expect(herdr.screen).toBe(told(page(all, inOneGo)));
  });

  it("are drawn right on the page when there are no views left", async () => {
    const many = Array.from({ length: 4 }, () => all).flat();
    const build = (keep: Keep): El =>
      new El().children(many.map(([look, moment], i) => draw(look, moment, named(keep, i))));
    const herdr = new Herdr(build);
    await herdr.redraw();
    expect(herdr.screen).toBe(told(build(inOneGo)));
  });

  it("never use more than so many views, whatever their names", async () => {
    let n = 0;
    const herdr = new Herdr((keep) => page(all, named(keep, n)));
    for (n = 1; n < 60; n++) {
      await herdr.redraw();
      await herdr.tick();
    }
    expect(herdr.views).toBeLessThan(2500);
    expect(herdr.screen).toBe(told(page(all, inOneGo)));
  });
});
