// Draws a view's elements as web elements. A web element stays from one
// drawing to the next, found by its id or else by its place, so glides and
// loops carry on, as they do in Herdr.

import back from "../../mods/cockpit/icons/back.svg";
import close from "../../mods/cockpit/icons/close.svg";
import copy from "../../mods/cockpit/icons/copy.svg";
import forward from "../../mods/cockpit/icons/forward.svg";
import gauge from "../../mods/cockpit/icons/gauge.svg";
import gear from "../../mods/cockpit/icons/gear.svg";
import plug from "../../mods/cockpit/icons/plug.svg";
import question from "../../mods/cockpit/icons/question.svg";
import refresh from "../../mods/cockpit/icons/refresh.svg";
import {
  Control,
  El,
  MOUSE,
  undrawn,
  type KeyEventIn,
  type PointerEventIn,
  type Size,
  type Styles,
} from "./elements.ts";
import { drawPath } from "./shapes.ts";

const ICONS: Record<string, string> = {
  back,
  close,
  copy,
  forward,
  gauge,
  gear,
  plug,
  question,
  refresh,
};

/** The controls that are buttons on the web, and what each says it is there. The others are read out only. */
const ROLES: Record<string, string> = {
  button: "button",
  checkbox: "checkbox",
  link: "link",
  radio: "radio",
  switch: "switch",
  tab: "button",
};
const isButton = (el: El): boolean => el instanceof Control && el.kind in ROLES;

/** Who hears an element's events: the running copy of the view it belongs to. */
export interface Listener {
  clicked(then: NonNullable<El["handlers"]["click"]>, event: MouseEvent, on: HTMLElement): void;
  typed(then: NonNullable<El["handlers"]["keydown"]>, event: KeyboardEvent): void;
  sized(then: NonNullable<El["sized"]>, size: Size): void;
}

/** What a web element was drawn from. */
interface Drawn {
  el: El;
  styles: Styles;
  swing: { key: string; animation: Animation } | null;
  size: string | null;
}
const drawn = new WeakMap<Node, Drawn>();
/** Which of its parent's elements a web element stands for. */
const places = new WeakMap<Node, string>();

// ---- frames -------------------------------------------------------------------

/** Every element that plays frames; they share one clock, as in Herdr. */
const reels = new Set<HTMLElement>();
let playing = false;
function play(now: number): void {
  for (const node of reels) {
    const reel = drawn.get(node)?.el.reel;
    if (!node.isConnected || !reel) {
      reels.delete(node);
      continue;
    }
    const text = reel.list[Math.floor(now / reel.ms) % reel.list.length] ?? "";
    if (node.textContent !== text) node.textContent = text;
  }
  playing = reels.size > 0;
  if (playing) requestAnimationFrame(play);
}

// ---- looks --------------------------------------------------------------------

/** A class for each look under the pointer, made once. */
const overs = new Map<string, string>();
let sheet: HTMLStyleElement | null = null;
function overClass(styles: Styles): string {
  const css = Object.entries(styles)
    .map(([k, v]) => `${k}:${v} !important`)
    .join(";");
  let name = overs.get(css);
  if (name === undefined) {
    name = `over-${overs.size}`;
    overs.set(css, name);
    sheet ??= document.head.appendChild(document.createElement("style"));
    sheet.append(`@media (hover:hover){.${name}:hover{${css}}}\n`);
  }
  return name;
}

function stylesOf(el: El): Styles {
  const styles = { ...el.styles };
  // There for a screen reader, not to be seen.
  if (el instanceof Control && !isButton(el)) styles["clip-path"] = "inset(50%)";
  if (el.glides.size > 0) styles.transition = [...el.glides.values()].join(", ");
  if (el.icon !== null) {
    const icon = `url("data:image/svg+xml,${encodeURIComponent(ICONS[el.icon] ?? "")}")`;
    styles["background-color"] = "currentColor";
    styles.mask = `${icon} center / contain no-repeat`;
  }
  return styles;
}

/** A side on its way to a new place: where it is, px, and how fast it goes, px a second. */
interface Spring {
  at: number;
  speed: number;
  to: number;
  response: number;
}
const springs = new Map<HTMLElement, Map<string, Spring>>();
let sprungAt = 0;
/** Moves every spring on. A new place on its way only bends it, as in Herdr. */
function spring(now: number): void {
  const t = Math.min(0.1, (now - sprungAt) / 1000);
  sprungAt = now;
  for (const [node, sides] of springs) {
    for (const [side, s] of sides) {
      // Damping 1, worked out exactly for a step of any length.
      const w = (2 * Math.PI * 1000) / s.response;
      const left = s.at - s.to;
      const pull = s.speed + w * left;
      const less = Math.exp(-w * t);
      s.at = s.to + (left + pull * t) * less;
      s.speed = (s.speed - w * pull * t) * less;
      const there = Math.abs(s.at - s.to) < 0.05 && Math.abs(s.speed) < 0.5;
      node.style.setProperty(side, `${there ? s.to : s.at}px`);
      if (there || !node.isConnected) sides.delete(side);
    }
    if (sides.size === 0) springs.delete(node);
  }
  if (springs.size > 0) requestAnimationFrame(spring);
}

/** Sends the element's sides that spring to where they're now, from where they are. */
function sendTo(node: HTMLElement, el: El, was: Styles, now: Styles): void {
  for (const [side, response] of el.springs) {
    const [from, to] = [was[side], now[side]].map((v) => Number.parseFloat(v ?? ""));
    if (from === undefined || to === undefined || Number.isNaN(from - to) || from === to) continue;
    if (springs.size === 0) {
      sprungAt = performance.now();
      requestAnimationFrame(spring);
    }
    const sides = springs.get(node) ?? new Map<string, Spring>();
    springs.set(node, sides);
    const { at, speed } = sides.get(side) ?? { at: from, speed: 0 };
    sides.set(side, { at, speed, to, response });
  }
}

function wear(node: HTMLElement, was: Styles, now: Styles): void {
  for (const k of Object.keys(was)) if (!(k in now)) node.style.removeProperty(k);
  for (const [k, v] of Object.entries(now)) if (was[k] !== v) node.style.setProperty(k, v);
}

/** Starts, changes or ends an endless swing. It starts over only when it changes, as in Herdr. */
function swing(node: HTMLElement, me: Drawn): void {
  const s = me.el.swing;
  const key = s === null ? "" : JSON.stringify(s);
  if ((me.swing?.key ?? "") === key) return;
  me.swing?.animation.cancel();
  me.swing = null;
  if (s === null) return;
  const unit = s.property === "opacity" ? "" : "px";
  const from = { [s.property]: `${s.from}${unit}`, easing: "ease-in-out" };
  const to = { [s.property]: `${s.to}${unit}`, easing: "ease-in-out" };
  const animation = node.animate([from, to, from], { duration: s.period, iterations: Infinity });
  me.swing = { key, animation };
}

function watchSize(node: HTMLElement, me: Drawn, listener: Listener): void {
  me.size = "";
  new ResizeObserver(([entry]) => {
    // To a fraction of a pixel, since the lines of a page are added up.
    const { inlineSize: width = 0, blockSize: height = 0 } = entry?.borderBoxSize[0] ?? {};
    const now = `${width} ${height}`;
    if (now === me.size || !node.isConnected) return;
    me.size = now;
    // After this round of measuring: the answer may change sizes itself.
    setTimeout(() => {
      if (me.el.sized !== null && node.isConnected) listener.sized(me.el.sized, { width, height });
    });
  }).observe(node);
}

/** `data-id` and `data-tip`: what the page and the check (scripts/check-web.ts) know it by. */
function mark(node: HTMLElement, name: string, was: string | null, now: string | null): void {
  if (now === was) return;
  if (now === null) delete node.dataset[name];
  else node.dataset[name] = now;
}

/** Says what a control is, its name and whether it's on, or the text of one that's only read out. */
function tell(node: HTMLElement, el: Control): void {
  undrawn.delete(el);
  const role = ROLES[el.kind];
  if (role === undefined) {
    if (el.kind === "heading") node.role = "heading";
    if (node.textContent !== el.label) node.textContent = el.label;
    return;
  }
  node.role = role;
  node.ariaLabel = el.label;
  node.ariaChecked = el.on === null ? null : String(el.on);
}

// ---- presses elsewhere ----------------------------------------------------------

/** The elements that hear of a press anywhere but on them, and who listens for each. */
const outside = new Map<HTMLElement, Listener>();
const pressed = (e: PointerEvent): void => {
  for (const [node, listener] of outside) {
    const then = drawn.get(node)?.el.pressedOut;
    if (!node.isConnected || !then) outside.delete(node);
    else if (!(e.target instanceof Node && node.contains(e.target)))
      listener.clicked(then, e, node);
  }
};
document.addEventListener("pointerdown", pressed, { capture: true });

// ---- elements -----------------------------------------------------------------

function create(el: El, listener: Listener): HTMLElement {
  // A button gets Tab, Enter and Space from the browser.
  const node: HTMLElement = document.createElement(isButton(el) ? "button" : "div");
  const now = (): El | undefined => drawn.get(node)?.el;
  for (const type of ["click", "pointerup", "pointermove"] as const)
    node.addEventListener(type, (e) => {
      const then = now()?.handlers[type];
      if (then) listener.clicked(then, e, node);
    });
  node.addEventListener("pointerdown", (e) => {
    const button = MOUSE[e.button];
    const then = button && now()?.presses[button];
    if (then) listener.clicked(then, e, node);
  });
  // As in Herdr, a click with the mouse leaves the keyboard where it is.
  if (isButton(el)) node.addEventListener("mousedown", (e) => e.preventDefault());
  // The other keys are the browser's: Tab goes from button to button, and leaves the demo too.
  node.addEventListener("keydown", (e) => {
    const then = now()?.handlers.keydown;
    if (then && e.key === "Escape") listener.typed(then, e);
  });
  return node;
}

/** Draws `el` on the web element it had before, or on a new one, and returns that. */
export function draw(before: HTMLElement | null, el: El, listener: Listener): HTMLElement {
  const node = before ?? create(el, listener);
  const me = drawn.get(node) ?? { el: new El(), styles: {}, swing: null, size: null };
  const old = me.el;
  me.el = el;
  drawn.set(node, me);

  const styles = stylesOf(el);
  sendTo(node, el, me.styles, styles);
  wear(node, me.styles, styles);
  me.styles = styles;
  const look = el.over === null ? "k" : `k ${overClass(el.over)}`;
  if (node.className !== look) node.className = look;
  mark(node, "id", old.name, el.name);
  mark(node, "tip", old.tip, el.tip);
  if (el.keys !== null) {
    node.tabIndex = -1;
    el.keys.node = node;
  }
  swing(node, me);
  if (el.sized !== null && me.size === null) watchSize(node, me, listener);
  if (el.pressedOut !== null) outside.set(node, listener);

  if (el.painted !== null) drawPath(node, el.painted.path, el.painted.paint);
  else if (el.reel !== null) {
    reels.add(node);
    if (!playing) {
      playing = true;
      requestAnimationFrame(play);
    }
  } else if (el instanceof Control) tell(node, el);
  else if (el.icon === null) drawKids(node, el, listener);
  return node;
}

/** An element's name among its parent's: another kind of element gets a web element of its own. */
function placeOf(kid: El | string, i: number): string {
  if (typeof kid === "string") return `text ${i}`;
  const kind =
    kid.icon !== null
      ? "icon"
      : kid.painted !== null
        ? "paint"
        : kid instanceof Control
          ? kid.kind
          : "box";
  return `${kind} ${kid.name ?? `at ${i}`}`;
}

/** A place for a text. Screen readers get the controls' names instead, as in Herdr. */
function written(): HTMLElement {
  const node = document.createElement("span");
  node.ariaHidden = "true";
  return node;
}

function drawKids(node: HTMLElement, el: El, listener: Listener): void {
  const old = new Map<string, ChildNode>();
  for (const c of node.childNodes) old.set(places.get(c) ?? "", c);
  let at: ChildNode | null = node.firstChild;
  for (const [i, kid] of el.kids.entries()) {
    const place = placeOf(kid, i);
    const had = old.get(place) ?? null;
    old.delete(place);
    let now: ChildNode;
    if (typeof kid === "string") {
      now = had ?? written();
      if (now.textContent !== kid) now.textContent = kid;
    } else now = draw(had instanceof HTMLElement ? had : null, kid, listener);
    places.set(now, place);
    if (now === at) at = at.nextSibling;
    else node.insertBefore(now, at);
  }
  for (const c of old.values()) c.remove();
}

/** A web event on `node` in Herdr's words. `screen` stands for Herdr's window, drawn at `scale`. */
export function pointerEvent(
  e: MouseEvent,
  node: HTMLElement,
  screen: HTMLElement,
  scale: number,
): PointerEventIn {
  const box = node.getBoundingClientRect();
  const around = screen.getBoundingClientRect();
  const from = (r: DOMRect) => ({
    x: (e.clientX - r.left) / scale,
    y: (e.clientY - r.top) / scale,
  });
  return {
    position: from(around),
    local_position: from(box),
    bounds: { width: box.width / scale, height: box.height / scale },
    pressed_button: e.buttons & 1 ? "left" : undefined,
  };
}
export const keyEvent = (e: KeyboardEvent): KeyEventIn => ({ keystroke: e.key.toLowerCase() });
