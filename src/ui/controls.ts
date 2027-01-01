// The panel's controls: what a click on one does, what a screen reader says of
// it, and that the keyboard can go to it. Herdr passes a name on only from
// gpui-base's own controls, so each of ours has one of those over it, unseen.

import type { Context, NativeElement } from "gpui-kit";
import { Button, Checkbox, Radio } from "gpui-base";
import type { Stop } from "../core/focus.ts";
import { spoken } from "../core/spoken.ts";
import { boardNow } from "./keyboard.ts";
import { RADIUS } from "./tokens.ts";

/** What a screen reader says of a control, and how the keyboard gets to it. */
export interface Said extends Omit<Stop, "id"> {
  name: string;
  /** One that shows a page is a tab, one that leads elsewhere a link; the rest are buttons. */
  role?: "tab" | "link";
  /** For a switch: whether it's on. */
  on?: boolean;
  /** For a box to tick: whether it's ticked. */
  ticked?: boolean;
  /** For one of several choices, and the menu's pages: whether it's the picked one, where the keyboard comes in. */
  picked?: boolean;
  /** It's a bare text or a small thing: the ring for the keyboard goes around it, not inside. */
  bare?: boolean;
  /** What a right click on it does. */
  aside?: (cx: Context) => void;
}

/** A press with any mouse button that gets to Herdr takes the keyboard from where it is. */
const stop = (_e: unknown, cx: Context): void => cx.stop_propagation();
/** Keeps the presses on `el` to itself, so the keyboard stays where it is. */
export function calm(el: NativeElement): NativeElement {
  return el.on_mouse_down("left", stop).on_mouse_down("right", stop).on_mouse_down("middle", stop);
}

/** How far around a bare control the ring for the keyboard is, px. */
const AROUND = 4;

/** The unseen control for one of ours: it has the name, takes the clicks, and shows when the keyboard is on it. */
function layer(id: string, said: Said, onClick: (cx: Context) => void): NativeElement {
  const { name, role, on, ticked, picked, group, across, back, aside, door = picked } = said;
  const board = boardNow();
  const here = board?.add({ id, group, across, back, door }) ?? false;
  const key = `key-${id}-${board?.round ?? 0}`;
  const changed = (_now: boolean, cx: Context) => onClick(cx);
  const el =
    on !== undefined
      ? Checkbox.new(key).role("switch").checked(on).on_change(changed)
      : ticked !== undefined
        ? Checkbox.new(key).checked(ticked).on_change(changed)
        : picked !== undefined && role === undefined
          ? Radio.new(key).checked(picked).on_change(changed)
          : Button.new(key)
              .role(role ?? "button")
              .on_click((_e, cx) => {
                cx.stop_propagation();
                onClick(cx);
              });
  const named = el
    .absolute()
    .cursor_pointer()
    // Herdr's own Tab passes them by: the board has its own.
    .tab_stop(false)
    .accessibility_label(spoken(name))
    .on_mouse_down("left", (_e, cx) => {
      cx.stop_propagation();
      board?.press(id);
    })
    .on_mouse_down("right", (_e, cx) => {
      cx.stop_propagation();
      aside?.(cx);
    })
    .on_mouse_down("middle", stop);
  if (board === null || !here) return named;
  const { ring } = board.look;
  return named
    .track_focus(board.keys)
    .focus((s) => s.border_2().border_color(ring).rounded(RADIUS.md));
}

/**
 * Takes the clicks on `el` and stops the presses, so a press on it inside the
 * panel window clicks rather than drags the window.
 */
export function catches(el: NativeElement, onClick?: (cx: Context) => void): NativeElement {
  const board = boardNow();
  return el
    .cursor_pointer()
    .on_mouse_down("left", (_e, cx) => {
      cx.stop_propagation();
      board?.press(null);
    })
    .on_click((_e, cx) => {
      cx.stop_propagation();
      onClick?.(cx);
    });
}

/** Makes `el` a control, known by `id`: a click on it does something, and it has a name. */
export function control(
  id: string,
  el: NativeElement,
  said: Said | string,
  onClick: (cx: Context) => void,
): NativeElement {
  const all = typeof said === "string" ? { name: said } : said;
  // Its own line around it isn't under the layer, so it takes clicks too.
  return withLayer(id, catches(el.id(id), onClick), all, onClick);
}

function withLayer(
  id: string,
  el: NativeElement,
  said: Said,
  onClick: (cx: Context) => void,
): NativeElement {
  const out = said.bare && boardNow()?.place?.at === id ? -AROUND : 0;
  return el.relative().child(layer(id, said, onClick).top(out).right(out).bottom(out).left(out));
}

/**
 * Makes `el` one of very many small controls, whose clicks their parent takes
 * (`controlAt`). A layer on each would be slow: only the door to them has one,
 * and the one with the keyboard.
 */
export function oneOfMany(
  id: string,
  el: NativeElement,
  said: Said,
  onClick: (cx: Context) => void,
): NativeElement {
  const board = boardNow();
  if (said.door || board?.place?.at === id) return withLayer(id, el, said, onClick);
  board?.add({ id, group: said.group, across: said.across });
  return el;
}

/** Where a press on `controlAt` was; a click tells only that there was one. */
let pressedAt: { id: string; x: number; y: number } | null = null;

/** A control made of many small parts: its click tells where in it the press was, 0–1 both ways. */
export function controlAt(
  id: string,
  el: NativeElement,
  onClick: (x: number, y: number, cx: Context) => void,
): NativeElement {
  const board = boardNow();
  return el
    .id(id)
    .on_mouse_down("left", (e, cx) => {
      cx.stop_propagation();
      board?.press(null);
      const { local_position: at, bounds } = e;
      pressedAt = at && bounds ? { id, x: at.x / bounds.width, y: at.y / bounds.height } : null;
    })
    .on_click((_e, cx) => {
      cx.stop_propagation();
      if (pressedAt?.id === id) onClick(pressedAt.x, pressedAt.y, cx);
      pressedAt = null;
    });
}

/** A button for screen readers only, in the corner of something that takes clicks as a whole. */
export function unseen(id: string, name: string, onClick: (cx: Context) => void): NativeElement {
  return layer(id, { name }, onClick).top(0).left(0).size(1);
}

/** What isn't a control but is there to be read: a title, a text, a chart or a gauge in words, one of a list. */
export type Told = "heading" | "paragraph" | "image" | "list_item";

/**
 * Says `text` for the element it's put into. It's unseen, in that one's corner:
 * a plain element's own name never gets to a screen reader.
 */
export function aloud(id: string, as: Told, text: string): NativeElement {
  return Button.new(`said-${id}`)
    .role(as)
    .absolute()
    .top(0)
    .left(0)
    .size(1)
    .tab_stop(false)
    .accessibility_label(spoken(text));
}
