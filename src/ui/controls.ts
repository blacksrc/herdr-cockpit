// The panel's controls: what a click on one does, and what a screen reader says
// of it. Herdr passes a name on only from gpui-base's own controls, so each of
// ours has one of those over it, unseen, with its name on it.

import type { Context, NativeElement } from "gpui-kit";
import { Button, Checkbox, Radio } from "gpui-base";
import { spoken } from "../core/spoken.ts";

/** What a screen reader says of a control: its name, and what kind of thing it is. */
export interface Said {
  name: string;
  /** One that shows a page is a tab, one that leads elsewhere a link; the rest are buttons. */
  role?: "tab" | "link";
  /** For a switch: whether it's on. */
  on?: boolean;
  /** For a box to tick: whether it's ticked. */
  ticked?: boolean;
  /** For one of several choices: whether it's the picked one. */
  picked?: boolean;
}

/** What a press on the controls being built now does besides. */
let pressed: (() => void) | null = null;

/** Runs `build`; a press on any control it makes calls `onPress` too, which won't see it otherwise. */
export function withPresses<T>(onPress: () => void, build: () => T): T {
  pressed = onPress;
  try {
    return build();
  } finally {
    pressed = null;
  }
}

/** A press with any mouse button would take the keyboard from the terminal. */
const stop = (_e: unknown, cx: Context): void => cx.stop_propagation();

/** The unseen control for one of ours: it has the name, and takes the clicks. */
function layer(id: string, said: Said, onClick: (cx: Context) => void): NativeElement {
  const onPress = pressed;
  const { name, role, on, ticked, picked } = said;
  const key = `key-${id}`;
  const changed = (_now: boolean, cx: Context) => onClick(cx);
  const el =
    on !== undefined
      ? Checkbox.new(key).role("switch").checked(on).on_change(changed)
      : ticked !== undefined
        ? Checkbox.new(key).checked(ticked).on_change(changed)
        : picked !== undefined
          ? Radio.new(key).checked(picked).on_change(changed)
          : Button.new(key)
              .role(role ?? "button")
              .on_click((_e, cx) => {
                cx.stop_propagation();
                onClick(cx);
              });
  return el
    .absolute()
    .cursor_pointer()
    .tab_stop(false)
    .accessibility_label(spoken(name))
    .on_mouse_down("left", (_e, cx) => {
      cx.stop_propagation();
      onPress?.();
    })
    .on_mouse_down("right", stop)
    .on_mouse_down("middle", stop);
}

/**
 * Takes the clicks on `el` and stops the presses, so a press on it inside the
 * panel window clicks rather than drags the window.
 */
export function catches(el: NativeElement, onClick?: (cx: Context) => void): NativeElement {
  const onPress = pressed;
  return el
    .cursor_pointer()
    .on_mouse_down("left", (_e, cx) => {
      cx.stop_propagation();
      onPress?.();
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
  const named = typeof said === "string" ? { name: said } : said;
  // Its own line around it isn't under what's over it, so it takes clicks too.
  return catches(el.id(id).relative(), onClick).child(layer(id, named, onClick).inset_0());
}

/** Where a press on `controlAt` was; a click tells only that there was one. */
let pressedAt: { id: string; x: number; y: number } | null = null;

/** A control made of many small parts: its click tells where in it the press was, 0–1 both ways. */
export function controlAt(
  id: string,
  el: NativeElement,
  onClick: (x: number, y: number, cx: Context) => void,
): NativeElement {
  const onPress = pressed;
  return el
    .id(id)
    .on_mouse_down("left", (e, cx) => {
      cx.stop_propagation();
      onPress?.();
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
