// Pictures that Herdr keeps. The looks in Settings take nearly all the time
// that page needs, and it's drawn again at each key.

import {
  div,
  View,
  type AsyncContext,
  type Entity,
  type NativeElement,
  type ViewClass,
} from "gpui-kit";

interface Still {
  /** Names all that the picture depends on. */
  key: string;
  draw: () => NativeElement;
  /** Its key when it was last drawn. */
  drawn: string | null;
}

interface Maker {
  new: (view: ViewClass, props: { still: number }) => Entity;
}
/** Herdr's types take `cx.new` for something to call as `new cx(…)`. */
const isMaker = (cx: object): cx is Maker => "new" in cx && typeof cx.new === "function";

/** What the views that start next show. They only get a copy of their props, so it waits here for them. */
const waiting = new Map<number, Still>();
let last = 0;

/** A view of its own: Herdr draws it once, and again when it's told to. */
class Picture extends View {
  private still: Still | undefined;

  override init(props?: { still?: number }): void {
    const n = props?.still ?? 0;
    this.still = waiting.get(n);
    waiting.delete(n);
  }
  override render(): NativeElement {
    if (this.still === undefined) return div();
    this.still.drawn = this.still.key;
    return this.still.draw();
  }
}

/** A copy's pictures, one for each of `ids`. Only its start can make them. */
export class Stills {
  private readonly kept = new Map<string, { still: Still; view: Entity }>();

  constructor(
    private readonly cx: AsyncContext,
    ids: readonly string[],
  ) {
    if (!isMaker(cx)) return;
    for (const id of ids) {
      const still: Still = { key: "", draw: () => div(), drawn: null };
      last += 1;
      waiting.set(last, still);
      this.kept.set(id, { still, view: cx.new(Picture, { still: last }) });
    }
  }

  /** The picture `id`. It's drawn again only when `key` changes. */
  picture(id: string, key: string, draw: () => NativeElement): NativeElement | Entity {
    const kept = this.kept.get(id);
    if (kept === undefined) return draw();
    const { still, view } = kept;
    if (still.key !== key) {
      still.key = key;
      still.draw = draw;
      // A drawing can't ask for another one.
      void Promise.resolve().then(() => {
        if (still.drawn !== still.key) this.cx.notify(view);
      });
    }
    return view;
  }
}
