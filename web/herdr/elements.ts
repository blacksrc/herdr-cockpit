// Herdr's elements for a browser: a view describes what to show with the same
// calls as in Herdr, and draw.ts makes web elements of the description. Only
// what Cockpit uses is here; the type check and `El` itself name what's missing.

import type { Context, Focus } from "./view.ts";
import type { Background, Color, Path } from "./shapes.ts";

export type Styles = Record<string, string>;
type Length = number | string;

export interface Point {
  x: number;
  y: number;
}
export interface Size {
  width: number;
  height: number;
}
/** A pointer event in Herdr's words: over the window, and over the element that hears it. */
export interface PointerEventIn {
  position: Point;
  local_position: Point;
  bounds: Size;
  pressed_button: "left" | undefined;
}
export interface KeyEventIn {
  keystroke: string;
}
export type Handler<E> = (event: E, cx: Context) => void;

/** The mouse's buttons, in the order a browser numbers them. */
export const MOUSE = ["left", "middle", "right"] as const;

/** The web events a view can listen to, by the name of the call that asks for them. */
interface Handlers {
  click: Handler<PointerEventIn>;
  pointerup: Handler<PointerEventIn>;
  pointermove: Handler<PointerEventIn>;
  keydown: Handler<KeyEventIn>;
}

export interface Swing {
  property: string;
  from: number;
  to: number;
  period: number;
}

const px = (v: Length): string => (typeof v === "number" ? `${v}px` : v);

/** A view inside another one. A browser is quick: it's simply drawn with that one. */
export class Kept {
  constructor(readonly draw: () => El) {}
}

/* oxlint-disable typescript/no-unsafe-declaration-merging -- the loops at the end add what the interface says */
export class El {
  name: string | null = null;
  styles: Styles = {};
  /** Its look under the pointer. */
  over: Styles | null = null;
  kids: (El | string)[] = [];
  handlers: Partial<Handlers> = {};
  /** What a press with each of the mouse's buttons does, and one anywhere else with any of them. */
  presses: Partial<Record<(typeof MOUSE)[number], Handler<PointerEventIn>>> = {};
  pressedOut: Handler<PointerEventIn> | null = null;
  glides = new Map<string, string>();
  /** Sides that spring to a new place, and how long that about takes, ms. */
  springs = new Map<string, number>();
  swing: Swing | null = null;
  reel: { list: readonly string[]; ms: number } | null = null;
  tip: string | null = null;
  sized: Handler<Size> | null = null;
  keys: Focus | null = null;
  painted: { path: Path; paint: Background } | null = null;

  constructor(
    /** An icon's file name; null for a box. */
    readonly icon: string | null = null,
  ) {}

  id(name: string | number): this {
    this.name = String(name);
    return this;
  }
  child(kid: El | Kept | string | number): this {
    this.kids.push(kid instanceof Kept ? kid.draw() : typeof kid === "number" ? String(kid) : kid);
    return this;
  }
  children(kids: Iterable<El | Kept | string>): this {
    for (const kid of kids) this.child(kid);
    return this;
  }
  when(yes: boolean, then: (el: this) => this): this {
    return yes ? then(this) : this;
  }
  map<T>(then: (el: this) => T): T {
    return then(this);
  }
  hover(declare: (el: El) => El): this {
    this.over = { ...this.over, ...declare(new El()).styles };
    return this;
  }
  tooltip(text: string): this {
    this.tip = text;
    return this;
  }
  transition(
    property: string,
    how: number | { duration: number; delay?: number; easing?: string },
  ): this {
    const {
      duration,
      delay = 0,
      easing = "ease",
    } = typeof how === "number" ? { duration: how } : how;
    this.glides.set(property, `${property} ${duration}ms ${easing} ${delay}ms`);
    return this;
  }
  /** `damping` 1 has no overshoot, the only kind there is here. */
  spring(
    property: "left" | "top" | "width" | "height",
    how: { response: number; damping: 1 },
  ): this {
    this.springs.set(property, how.response);
    return this;
  }
  loop(property: string, how: Omit<Swing, "property">): this {
    this.swing = { property, ...how };
    return this;
  }
  frames(list: readonly string[], ms: number): this {
    this.reel = { list, ms };
    return this;
  }
  on_click(then: Handler<PointerEventIn>): this {
    this.handlers.click = then;
    return this;
  }
  on_mouse_down(button: (typeof MOUSE)[number], then: Handler<PointerEventIn>): this {
    this.presses[button] = then;
    return this;
  }
  on_mouse_down_out(then: Handler<PointerEventIn>): this {
    this.pressedOut = then;
    return this;
  }
  on_mouse_up(_button: "left", then: Handler<PointerEventIn>): this {
    this.handlers.pointerup = then;
    return this;
  }
  on_mouse_move(then: Handler<PointerEventIn>): this {
    this.handlers.pointermove = then;
    return this;
  }
  on_key_down(then: Handler<KeyEventIn>): this {
    this.handlers.keydown = then;
    return this;
  }
  on_size_change(then: Handler<Size>): this {
    this.sized = then;
    return this;
  }
  track_focus(keys: Focus): this {
    this.keys = keys;
    return this;
  }

  // The browser has its own Tab, ring and way to scroll there: these do nothing here.
  key_context(_name: string): this {
    return this;
  }
  on_action(_name: string, _then: Handler<unknown>): this {
    return this;
  }
  focus(_declare: (el: El) => El): this {
    return this;
  }
  track_scroll(_handle: ScrollHandle): this {
    return this;
  }
}

/** Where something scrolls to. */
export interface ScrollHandle {
  scroll_to_item(line: number): void;
  offset(): Point;
  viewport_size(): Size;
  content_size(): Size;
}

/** Calls that set one length on one or more CSS properties. */
const LENGTHS = {
  w: ["width"],
  h: ["height"],
  size: ["width", "height"],
  min_w: ["min-width"],
  min_h: ["min-height"],
  max_w: ["max-width"],
  max_h: ["max-height"],
  top: ["top"],
  left: ["left"],
  right: ["right"],
  bottom: ["bottom"],
  gap: ["gap"],
  p: ["padding"],
  px: ["padding-left", "padding-right"],
  py: ["padding-top", "padding-bottom"],
  pt: ["padding-top"],
  pb: ["padding-bottom"],
  pl: ["padding-left"],
  pr: ["padding-right"],
  mx: ["margin-left", "margin-right"],
  ml: ["margin-left"],
  mt: ["margin-top"],
  rounded: ["border-radius"],
  rounded_t: ["border-top-left-radius", "border-top-right-radius"],
  rounded_b: ["border-bottom-left-radius", "border-bottom-right-radius"],
  rounded_bl: ["border-bottom-left-radius"],
  rounded_br: ["border-bottom-right-radius"],
  border: ["border-width"],
  border_t: ["border-top-width"],
  border_b: ["border-bottom-width"],
  border_l: ["border-left-width"],
  text_size: ["font-size"],
} satisfies Record<string, string[]>;

/** Calls without a value. */
const FIXED = {
  absolute: { position: "absolute" },
  relative: { position: "relative" },
  inset_0: { inset: "0" },
  size_full: { width: "100%", height: "100%" },
  w_full: { width: "100%" },
  h_full: { height: "100%" },
  flex_1: { flex: "1 1 0%" },
  flex_none: { flex: "none" },
  flex_initial: { flex: "0 1 auto" },
  flex_wrap: { "flex-wrap": "wrap" },
  items_center: { "align-items": "center" },
  items_start: { "align-items": "flex-start" },
  items_end: { "align-items": "flex-end" },
  self_start: { "align-self": "flex-start" },
  justify_center: { "justify-content": "center" },
  justify_end: { "justify-content": "flex-end" },
  justify_between: { "justify-content": "space-between" },
  border_1: { "border-width": "1px" },
  border_2: { "border-width": "2px" },
  font_medium: { "font-weight": "500" },
  font_semibold: { "font-weight": "600" },
  text_center: { "text-align": "center" },
  text_right: { "text-align": "right" },
  // As in Herdr, spaces stay as they are.
  whitespace_nowrap: { "white-space": "pre" },
  whitespace_normal: { "white-space": "pre-wrap" },
  truncate: { overflow: "hidden", "white-space": "pre", "text-overflow": "ellipsis" },
  overflow_hidden: { overflow: "hidden" },
  overflow_y_scroll: { "overflow-x": "hidden", "overflow-y": "auto" },
  overflow_y_scrollbar: { "overflow-x": "hidden", "overflow-y": "auto" },
  cursor_pointer: { cursor: "pointer" },
  invisible: { visibility: "hidden" },
  shadow_lg: { "box-shadow": "0 10px 15px -3px #0000001a, 0 4px 6px -4px #0000001a" },
} satisfies Record<string, Styles>;

/** Calls that set one CSS property as it is. */
const PLAIN = {
  bg: "background-color",
  text_color: "color",
  border_color: "border-color",
  opacity: "opacity",
  font_family: "font-family",
  line_height: "line-height",
} satisfies Record<string, string>;

type Looks = Record<keyof typeof LENGTHS, <E>(this: E, value: Length) => E> &
  Record<keyof typeof FIXED, <E>(this: E) => E> &
  Record<keyof typeof PLAIN, <E>(this: E, value: string | number) => E>;
export interface El extends Looks {}

function add(call: string, then: (el: El, value: Length) => void): void {
  Object.defineProperty(El.prototype, call, {
    value(this: El, value: Length): El {
      then(this, value);
      return this;
    },
  });
}
for (const [call, properties] of Object.entries(LENGTHS))
  add(call, (el, value) => {
    for (const property of properties) el.styles[property] = px(value);
  });
for (const [call, styles] of Object.entries(FIXED))
  add(call, (el) => Object.assign(el.styles, styles));
for (const [call, property] of Object.entries(PLAIN))
  add(call, (el, value) => (el.styles[property] = String(value)));

// A call that isn't here says so, instead of an unclear "not a function".
Object.setPrototypeOf(
  El.prototype,
  new Proxy(Object.prototype, {
    get(base, name, me) {
      if (typeof name === "symbol" || name in base || name === "then")
        return Reflect.get(base, name, me) as unknown;
      throw new Error(`the web demo lacks Herdr's "${name}": add it to web/herdr/elements.ts`);
    },
  }),
);

/** The controls built for the drawing that's being made, until they're drawn. */
export const undrawn = new Set<Control>();
/** One of `gpui-base`'s own controls: only those have a name that gets to a screen reader. */
export class Control extends El {
  label = "";
  /** Whether it's on, for one that can be. */
  on: boolean | null = null;

  constructor(
    /** What it is: Herdr's word for it. */
    public kind: string,
  ) {
    super();
    undrawn.add(this);
  }

  role(kind: string): this {
    this.kind = kind;
    return this;
  }
  accessibility_label(text: string): this {
    this.label = text;
    return this;
  }
  checked(on: boolean): this {
    this.on = on;
    return this;
  }
  on_change(then: (on: boolean, cx: Context) => void): this {
    return this.on_click((_e, cx) => then(this.on !== true, cx));
  }
  /** The browser's own Tab goes to every control. */
  tab_stop(_is: boolean): this {
    return this;
  }
}

const styled = (styles: Styles): El => {
  const el = new El();
  Object.assign(el.styles, styles);
  return el;
};
export const div = (): El => new El();
export const h_flex = (): El =>
  styled({ display: "flex", "flex-direction": "row", "align-items": "center" });
export const v_flex = (): El => styled({ display: "flex", "flex-direction": "column" });
const nameOf = (path: string): string => path.slice(path.lastIndexOf("/") + 1, -4);
/** A drawing of the speed bar's looks: looks.css has them all, for when one is shown. */
const drawing = (path: string): string => `var(--look-${nameOf(path)}) center / contain no-repeat`;
/** A drawing in its own colors. */
export const image = (path: string): El => styled({ background: drawing(path) });
/** One of the mod's icons or drawings, in the text's color. */
export const svg = (path: string): El =>
  path.includes("/looks/")
    ? styled({ "background-color": "currentColor", mask: drawing(path) })
    : new El(nameOf(path));
/** `window.paint_path()`. */
export function paintPath(path: Path, paint: Background | Color): El {
  const el = new El();
  el.painted = { path, paint: typeof paint === "string" ? { kind: "solid", color: paint } : paint };
  return el;
}
