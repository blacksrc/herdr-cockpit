// The keyboard in the panel. Herdr's own way from one control to the next runs
// into its tab bar when it starts beside a terminal, so the panel keeps track
// by itself: the controls tell the board that they're there while they're
// built, and one handle goes with the keyboard from one of them to the next.

import {
  div,
  type AsyncContext,
  type Color,
  type Context,
  type FocusHandle,
  type NativeElement,
} from "gpui-kit";
import { ScrollHandle } from "gpui-base";
import { arrowFrom, isArrow, settle, tabFrom, type Place, type Stop } from "../core/focus.ts";
import { SIZE } from "./tokens.ts";

const KEYS = "CockpitKeys";
const NEXT = "cockpit_next";
const PREVIOUS = "cockpit_previous";
/** Herdr asks again this soon, ms, when the keyboard should come in and nothing took it. */
const AGAIN_MS = 300;
/** When it should go elsewhere, how often Herdr is asked for that, ms, and how many times. */
const LEAVE_MS = 50;
const LEAVE_TRIES = 10;
/** Page Up and Page Down go by this much of what's in sight. */
const PAGE_SHARE = 0.85;
/** How long after a key the names stay in a screen reader's sight, ms: see `awake`. */
const AWAKE_MS = 60_000;
/** Far enough for something to move that long, px. */
const AWAKE_WAY = 1000;
/** Where it does that: on the bare ground at the top bar's left end, px from the top. */
const AWAKE_AT = SIZE.header / 2;

/** What the board draws with. */
interface Look {
  ring: Color;
  ground: Color;
}

/** A control as it was built, and the line it's in of what scrolls, if it's in there. */
interface Built extends Stop {
  line: number | null;
}

/** What goes along when another copy of the panel takes over: from a window to the next, or to the side. */
export type Memory = Pick<Board, "place" | "last" | "stops">;

/** The board of the copy that's being drawn; null for the status bar, which takes no keys. */
let drawing: Board | null = null;
export const boardNow = (): Board | null => drawing;
/**
 * Every copy says this first when it's drawn. (Not once it's done: Herdr stops
 * a drawing that takes too long wherever it is, without a word.)
 */
export function drawFor(board: Board | null): void {
  drawing = board;
}

/** Tab is Herdr's own, so the panel has to ask for it. Once is enough for every copy. */
let bound = false;
function bindTab(cx: AsyncContext): void {
  if (bound) return;
  bound = true;
  cx.bind_keys([
    { keystroke: "tab", action: NEXT, context: KEYS },
    { keystroke: "shift-tab", action: PREVIOUS, context: KEYS },
  ]);
}

/** Follows the keyboard through one copy of the panel. */
export class Board {
  /** Has the keyboard while this copy does: tracked by the control it's on, or by the whole panel. */
  readonly keys: FocusHandle;
  /** What scrolls on the page. */
  private readonly scroll: ScrollHandle;
  /** The control with the keyboard. Null while that's elsewhere, or on a window as a whole. */
  place: Place | null = null;
  /** The one it was on before that, or that was clicked last. */
  last: Place | null = null;
  /** The controls of the last complete drawing, in its order, and those of the one that's being made. */
  stops: Built[] = [];
  private sheet: Built[] = [];
  /** How many of these know their line. */
  private lined = 0;
  look: Look = { ring: "#000", ground: "#000" };
  /** Goes up when the names start over, and is in their ids: see `awake`. */
  round = 0;
  /** The keyboard goes to `place` once that's drawn. */
  private coming = false;
  private cameAt = 0;
  /** It goes elsewhere in a moment: see `leave`. */
  private leaving = false;
  /** A list is open over the page, and it's what the keyboard came in for: it goes back when that closes. */
  private listing = false;
  private lent = false;
  /** Where Page Up or Page Down goes, from the page's top, px. */
  private edge: number | null = null;
  /** Which end `awake` moves to, when that changed last, and whether Herdr's window is the active one. */
  private far = false;
  private keyAt = 0;
  private active = true;

  /**
   * `cx` is the one of `init`: Herdr makes handles only there. A click in a
   * window brings the keyboard in. `onEscape` tells whether it did something;
   * `onLeave` has Herdr send the keyboard elsewhere.
   */
  constructor(
    private readonly cx: AsyncContext,
    private readonly inWindow: boolean,
    private readonly onEscape: (cx: Context) => boolean,
    private readonly onLeave: () => void,
  ) {
    this.keys = cx.focus_handle();
    this.scroll = ScrollHandle.new();
    bindTab(cx);
  }

  // ---- drawing ----------------------------------------------------------------

  /**
   * Draws the panel, whose controls `build` makes. When the one with the
   * keyboard is gone, that goes on to another, and it's built `again`.
   */
  draw(look: Look, build: (again: boolean) => NativeElement): NativeElement {
    this.look = look;
    const before = this.stops;
    const listed = this.listing;
    let el = this.built(() => build(false));
    if (this.place !== null) {
      const { at } = this.place;
      this.place = settle(before, this.stops, this.place);
      if (this.place.at !== at) {
        this.reveal();
        el = this.built(() => build(true));
      }
    }
    this.edge = null;
    if (this.listing && !listed && (this.leaving || !this.keys.is_focused())) {
      this.leaving = false;
      this.lent = this.coming = true;
    }
    if (this.leaving) return this.held(el);
    if (this.coming) void Promise.resolve().then(() => this.arrive());
    if (this.lent && !this.listing) void Promise.resolve().then(() => this.giveBack());
    return el
      .when(this.whole, (it) => it.track_focus(this.keys))
      .when(this.place !== null, (it) => it.child(this.awake()))
      .key_context(KEYS)
      .on_action(NEXT, () => this.tab(1))
      .on_action(PREVIOUS, () => this.tab(-1))
      .on_key_down(({ keystroke }, cx) => {
        if (keystroke === "escape" ? this.onEscape(cx) : this.key(keystroke)) cx.stop_propagation();
      });
  }

  /** Holds the keyboard in `el`, which doesn't hear it: at a speck of it, so a press on it doesn't count. */
  held(el: NativeElement): NativeElement {
    return el.child(div().absolute().top(0).left(0).size(1).track_focus(this.keys));
  }

  private built(build: () => NativeElement): NativeElement {
    this.start();
    this.listing = false;
    const el = build();
    this.stops = this.sheet;
    return el;
  }
  private start(): void {
    this.sheet = [];
    this.lined = 0;
  }

  /**
   * The controls built from now on are a list's, open over the page: the only
   * ones. It gets the keyboard too, if a click opened it, so Escape closes it.
   */
  list(): void {
    this.start();
    this.listing = true;
  }

  /** A control is there. Returns whether the keyboard is on it. */
  add(stop: Stop): boolean {
    this.sheet.push({ ...stop, line: null });
    return stop.id === this.place?.at;
  }

  /** The controls built since the last call are in this line of what scrolls, or in none of it. */
  line(line: number | null): void {
    for (const stop of this.sheet.slice(this.lined)) stop.line = line;
    this.lined = this.sheet.length;
  }

  /** Has the keyboard scroll `el`, which has this many lines in it. */
  scrolls(el: NativeElement, lines: number): NativeElement {
    const { edge, scroll } = this;
    if (edge === null) return el.track_scroll(scroll);
    // It can only be told to bring one of its children into sight.
    scroll.scroll_to_item(lines);
    return el.track_scroll(scroll).child(div().absolute().left(0).top(edge).size(1));
  }

  /** Has the control its line in what scrolls? Brings that into sight. */
  private reveal(): void {
    const line = this.stops.find((s) => s.id === this.place?.at)?.line;
    if (typeof line === "number") this.scroll.scroll_to_item(line);
  }

  /** The control that gets the keyboard is drawn. Another drawing sets `awake` going. */
  private arrive(): void {
    if (!this.coming) return;
    this.coming = false;
    this.keys.focus();
    this.stayAwake();
    this.cx.notify();
  }

  /** The list that the keyboard came in for has closed. A click elsewhere may have taken it along. */
  private giveBack(): void {
    if (!this.lent || this.listing) return;
    this.lent = false;
    if (this.keys.is_focused()) this.leave();
  }

  /** The keyboard is here, but not on a control: it's on the panel as a whole. */
  private get whole(): boolean {
    const { place, stops } = this;
    return place === null ? this.inWindow || this.lent : !stops.some((s) => s.id === place.at);
  }

  /**
   * Keeps the panel's names in a screen reader's sight while the keyboard is
   * here. Herdr drops a mod's names in every frame that doesn't draw the mod
   * (a terminal that prints is enough), and a screen reader ignores a name that
   * comes back. So something unseen moves for a minute after every key, and
   * the names start over, by `round`, once that has stopped.
   */
  private awake(): NativeElement {
    return div()
      .absolute()
      .top(AWAKE_AT)
      .left(1)
      .size(1)
      .overflow_hidden()
      .when(this.active, (el) =>
        el.child(
          div()
            .id("awake")
            .absolute()
            .top(0)
            .left(this.far ? AWAKE_WAY : 0)
            .size(1)
            .bg(this.look.ground)
            .transition("left", { duration: AWAKE_MS, easing: "linear" }),
        ),
      );
  }
  private stayAwake(): void {
    const now = Date.now();
    if (now - this.keyAt > AWAKE_MS) this.round += 1;
    this.keyAt = now;
    this.far = !this.far;
  }

  // ---- where the keyboard is ------------------------------------------------------

  /** What another copy needs to take over the keyboard; null while it's elsewhere. */
  get memory(): Memory | null {
    const { place, last, stops } = this;
    return this.keys.is_focused() ? { place, last, stops } : null;
  }

  /** Takes over the keyboard. */
  take({ place, last, stops }: Memory): void {
    this.place = place;
    this.last = last;
    this.stops = stops;
    this.leaving = false;
    this.coming = place !== null;
    if (this.inWindow) this.keys.focus();
    this.cx.notify();
  }

  /** The keyboard comes in: to the control it was on last, or else to `door`. */
  come(door: string): void {
    const { at, trail } = this.from ?? { at: door, trail: [] };
    const now = Date.now();
    const again = now - this.cameAt < AGAIN_MS;
    this.cameAt = now;
    this.place = { at: !again && this.stops.some((s) => s.id === at) ? at : door, trail };
    this.leaving = false;
    this.coming = true;
    this.round += 1;
    this.reveal();
    this.cx.notify();
  }

  /**
   * Sends it elsewhere. Herdr takes a moment for that, and stays when the panel
   * is drawn again meanwhile, as any key it hears has it do. So it stops to
   * hear them first, and asks until the keyboard is gone.
   */
  leave(): void {
    if (this.leaving) return;
    this.last = this.from;
    this.place = null;
    this.coming = false;
    this.leaving = true;
    this.cx.notify();
    const ask = async (cx: AsyncContext): Promise<void> => {
      for (let i = 0; i < LEAVE_TRIES && this.leaving && this.keys.is_focused(); i++) {
        this.onLeave();
        await cx.sleep(LEAVE_MS);
      }
      if (!this.leaving) return;
      this.leaving = false;
      // There's nowhere else for it.
      if (this.keys.is_focused()) this.place = this.last;
      this.cx.notify();
    };
    // After a drawing it would end with the part of the panel that was drawn last (see src/ui/kept.ts).
    this.cx.spawn(ask, { owner: null });
  }

  /** The panel closes, and there's nothing left to ask for. */
  close(): void {
    this.leaving = false;
  }

  /** Every second: has the keyboard gone elsewhere? Has Herdr's window become the `active` one, or another? */
  tick(active: boolean): void {
    if (this.place === null || this.coming) return;
    if (!this.keys.is_focused()) {
      this.last = this.place;
      this.place = null;
    } else if (active === this.active) return;
    this.active = active;
    this.round += 1;
    this.cx.notify();
  }

  /** A press with the mouse: on a control, or somewhere else. The ring, if there's one, goes along. */
  press(id: string | null): void {
    if (id !== null) {
      const to = { at: id, trail: this.from?.trail ?? [] };
      if (this.place === null) this.last = to;
      else this.place = to;
      this.cx.notify();
    }
    if (this.inWindow) this.keys.focus();
  }

  /** The panel shows another page: from its top, and the keyboard comes in at its name again. */
  turn(): void {
    this.scroll.scroll_to_item(0);
    this.last = null;
    if (!this.keys.is_focused()) this.place = null;
  }

  /** The control the keyboard is on, or comes from. */
  private get from(): Place | null {
    return this.place ?? this.last;
  }

  private go(to: string | null): void {
    if (to === null) return;
    // In a list that a click opened, the first key goes to where the keyboard comes in: see `settle`.
    const first = this.listing && this.place === null ? this.last : null;
    this.place = first ?? { at: to, trail: this.from?.trail ?? [] };
    this.stayAwake();
    this.reveal();
    this.cx.notify();
  }
  private tab(by: 1 | -1): void {
    this.go(tabFrom(this.stops, this.from?.at ?? null, by));
  }

  /** Any key but Escape. Returns whether it was one of the panel's: Enter and Space click by themselves. */
  private key(keystroke: string): boolean {
    if (isArrow(keystroke)) this.go(arrowFrom(this.stops, this.from?.at ?? null, keystroke));
    // They get here once Herdr has read keys.json again, and forgotten what `bindTab` asked for.
    else if (keystroke === "tab") this.tab(1);
    else if (keystroke === "shift-tab") this.tab(-1);
    else if (keystroke === "pagedown") this.page(1);
    else if (keystroke === "pageup") this.page(-1);
    else {
      if (this.place !== null) this.stayAwake();
      this.cx.notify();
      return false;
    }
    return true;
  }

  /** Page Down (1) or Page Up (-1): what's in sight moves, the keyboard stays where it is. */
  private page(by: 1 | -1): void {
    const top = this.scroll.offset().y;
    const seen = this.scroll.viewport_size().height;
    const most = this.scroll.content_size().height - 1;
    const edge = by > 0 ? top + seen * (1 + PAGE_SHARE) : top - seen * PAGE_SHARE;
    this.edge = Math.max(0, Math.min(most, edge));
    this.stayAwake();
    this.cx.notify();
  }
}
