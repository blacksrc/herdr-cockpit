// Parts of the panel that Herdr keeps. It gives a view 50 ms to draw itself, on
// the clock, and shows an error over one that isn't done by then, also when
// that's only because the computer is busy. So what takes long is drawn in
// parts. Each is a view of its own, with 50 ms of its own, and it's drawn again
// only when something in it has changed. (The engine's own pauses count as well:
// src/core/memory.ts keeps them out of the drawings.)
//
// Herdr's rules for such views, as far as they aren't in its types:
// - It misses a request that comes while it still draws a frame, which is more
//   than the drawing itself. So a part is asked for together with the panel.
// - It takes one only from the panel's own clicks, timers and tasks, not from a
//   task that was woken by another copy: the status bar's, when that reads for
//   both. What can't be asked for then waits for the panel's timer.
// - What's made in a drawing, or right after it, goes when a part leaves the
//   page, tasks as well. So they're made at the panel's start, or by its timer.
// - One that's let go still counts, and at 10,000 of them Herdr itself ends. So
//   they're all used again, and it's good to see that their names don't run on.

import {
  div,
  View,
  type AsyncContext,
  type Entity,
  type NativeElement,
  type ViewClass,
} from "gpui-kit";

/** What goes into an element: another one, or a part. */
export type Child = NativeElement | Entity;

/**
 * A part `id`, as `draw` draws it. That's only done again when something in
 * `on` has changed, so all it depends on has to be in there.
 */
export type Keep = (id: string, on: readonly unknown[], draw: () => NativeElement) => Child;

/** For a copy that nobody sees: its parts stay empty. */
export const unseen: Keep = () => div();

/** So many times a drawing that was stopped is tried again at once. */
const TRIES = 3;
/** So often the panel's timer looks for parts that weren't drawn yet, and for so many times in a row. */
export const TICK_MS = 200;
const ASKS = 5;
/** So many views wait to become parts, and there are never more than that of them in all. */
const STORE = 300;
const MOST = 2000;

/** A view that's being drawn, or was. */
export class Drawing {
  /** False while Herdr has stopped it halfway. */
  complete = true;
  private tries = 0;

  /** Draws it; `again` asks for another drawing, if this one is stopped. */
  draw(body: () => NativeElement, again: () => void): NativeElement {
    this.complete = false;
    // Nothing after a drawing runs once it's stopped, but this does.
    void Promise.resolve().then(() => {
      if (this.complete) this.tries = 0;
      else if (this.tries++ < TRIES) again();
    });
    try {
      return body();
    } finally {
      // That's not run when Herdr stops it. When it fails by itself, trying again won't help.
      this.complete = true;
    }
  }
}

interface Maker {
  new: (view: ViewClass, props: { part: number }) => Entity;
}
/** Herdr's types take `cx.new` for something to call as `new cx(…)`. */
const isMaker = (cx: object): cx is Maker => "new" in cx && typeof cx.new === "function";

/** How each view draws itself. They only get a copy of their props, so that waits here for them. */
const waiting = new Map<number, () => NativeElement>();
let last = 0;

class Picture extends View {
  private draw = (): NativeElement => div();

  override init(props?: { part?: number }): void {
    const n = props?.part ?? 0;
    this.draw = waiting.get(n) ?? this.draw;
    waiting.delete(n);
  }
  override render(): NativeElement {
    return this.draw();
  }
}

interface Part {
  view: Entity;
  /** What it depends on, and how it's drawn. */
  key: string | null;
  draw: () => NativeElement;
  /** What it depended on when it was last drawn; null while that isn't done. */
  drawn: string | null;
  /** The parts in it. */
  inside: Part[];
}

/** The parts of one copy of the panel. */
export class Kept {
  private readonly parts = new Map<string, Part>();
  private readonly store: Part[] = [];
  /** The part that's being drawn; null for the panel itself. */
  private now: Part | null = null;
  /** Nothing is drawn: it only goes through the parts, and asks for those that change. */
  private asking = false;
  /** The parts on the panel itself. It takes them from one of two sets. */
  private inside: Part[] = [];
  private set = 0;
  /** How many ticks ago anything was drawn. */
  private idle = 0;

  /** `cx` is the one of `init`. */
  constructor(private readonly cx: AsyncContext) {
    this.fill();
  }

  /** The panel is drawn. `again`: for the second time in one drawing, where the same view can't be. */
  start(again = false): void {
    this.idle = 0;
    this.asking = false;
    this.now = null;
    this.inside = [];
    if (again) this.set = 1 - this.set;
  }

  readonly keep: Keep = (id, on, draw) => {
    const { now } = this;
    const name = now === null ? `${this.set} ${id}` : id;
    const part = this.parts.get(name) ?? (this.asking ? undefined : this.store.pop());
    // While it's asking, one that isn't there yet is drawn with what it's in.
    if (part === undefined) return this.asking ? div() : draw();
    const key = JSON.stringify(on);
    if (part.key !== key) Object.assign(part, { key, draw });
    if (this.asking) {
      if (part.drawn !== key) this.ask(part);
      return div();
    }
    this.parts.set(name, part);
    (now === null ? this.inside : now.inside).push(part);
    return part.view;
  };

  /** Asks for the parts that change with the panel's next drawing: `build` makes them as that will. */
  ahead(build: () => void): void {
    this.now = null;
    this.asking = true;
    build();
    this.asking = false;
  }

  /** Every `TICK_MS`, by the panel's timer: asks for what isn't drawn yet, and makes new views. */
  tick(): void {
    this.fill();
    // Nothing is drawn while the panel is out of sight. When it's back, it's drawn itself.
    this.idle += 1;
    if (this.idle > ASKS) return;
    this.asking = true;
    const look = (parts: readonly Part[]): void => {
      for (const part of parts) {
        if (part.drawn !== part.key) this.ask(part);
        look(part.inside);
      }
    };
    look(this.inside);
    this.asking = false;
  }

  /** Asks for this part, and for those in it that change with that. */
  private ask(part: Part): void {
    if (!this.told(part) || part.inside.length === 0) return;
    const around = this.now;
    this.now = part;
    part.draw();
    this.now = around;
  }

  /** Has Herdr draw this part again. False when it doesn't take that from here. */
  private told(part: Part): boolean {
    try {
      this.cx.notify(part.view);
      return true;
    } catch {
      return false;
    }
  }

  private show(part: Part): NativeElement {
    const { key } = part;
    const around = this.now;
    this.idle = 0;
    this.asking = false;
    this.now = part;
    part.inside = [];
    try {
      return part.draw();
    } finally {
      // Herdr hasn't stopped it: see `Drawing`.
      part.drawn = key;
      this.now = around;
    }
  }

  private fill(): void {
    const { cx } = this;
    const count = Math.min(STORE, MOST - this.parts.size);
    while (isMaker(cx) && this.store.length < count) {
      const drawing = new Drawing();
      last += 1;
      waiting.set(last, () => {
        // First of all: wherever Herdr stops it after this, that's known.
        part.drawn = null;
        return drawing.draw(
          () => this.show(part),
          () => this.told(part),
        );
      });
      const part: Part = {
        view: cx.new(Picture, { part: last }),
        key: null,
        draw: () => div(),
        drawn: null,
        inside: [],
      };
      this.store.push(part);
    }
  }
}
