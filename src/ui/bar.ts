// Settings → Status bar: a picture of the bar as it is now, and its ready sizes.

import { div, type Context, type NativeElement } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { BAR_SIZES, type BarSize } from "../core/bar.ts";
import { fieldFor } from "../core/config.ts";
import { told } from "../core/spoken.ts";
import { aloud } from "./controls.ts";
import { segmented } from "./parts.ts";
import type { Shown } from "./strip.ts";
import type { Palette } from "./theme.ts";
import { RADIUS, SPACE, TEXT } from "./tokens.ts";

/** A ready size, or the person's own bar. */
export type BarChoice = BarSize | "own";

export interface BarInfo {
  /** What's in it now. */
  shown: Shown;
  /** How wide it is, px. */
  width: number;
  picked: BarChoice;
  /** There's a bar of the person's own, now or from before a size was picked. */
  own: boolean;
}

const HIDES = "A right click on something in the bar hides it.";

/** About as wide as everything in it together. */
const FULL = 860;
const LINE = 18;
const GAP = 10;

/** As tall as the picture ever gets, so that nothing under it moves with a click on a switch. */
function pictureHeight(bar: number, room: number): number {
  const lines = Math.ceil(Math.min(bar, FULL) / room + 0.3);
  return lines * LINE + (lines - 1) * GAP + 2 * SPACE.md + 2;
}

export function barCard(
  info: BarInfo,
  inner: number,
  p: Palette,
  pick: (size: BarChoice, cx: Context) => void,
): NativeElement {
  const names = info.shown.left.flatMap((path) => fieldFor(path)?.label ?? []);
  const left = names.length > 0 ? `No room in the bar for: ${names.join(", ")}.` : null;
  return v_flex()
    .id("bar-card")
    .gap(SPACE.md)
    .child(
      v_flex()
        .id("bar-picture")
        .min_h(pictureHeight(info.width, inner - 2 * SPACE.lg - 2))
        .justify_center()
        .px(SPACE.lg)
        .py(SPACE.md)
        .rounded(RADIUS.md)
        .border_1()
        .border_color(p.border)
        .bg(p.chrome)
        .text_size(TEXT.strip)
        .text_color(p.muted)
        .child(h_flex().flex_wrap().gap(GAP).items_center().children(info.shown.items)),
    )
    .child(
      h_flex()
        .gap(SPACE.md)
        .items_center()
        .child(
          div().flex_1().min_w(0).text_size(TEXT.body).text_color(p.foreground).child("How much"),
        )
        .child(
          segmented(
            "bar-size",
            "How much the status bar shows",
            [...BAR_SIZES, ...(info.own ? [{ value: "own", label: "My own" }] : [])],
            info.picked,
            p,
            (value, cx) => {
              const size = BAR_SIZES.find((s) => s.value === value)?.value;
              pick(size ?? "own", cx);
            },
          ),
        ),
    )
    .child(
      div()
        .text_size(TEXT.meta)
        .text_color(p.muted)
        .whitespace_normal()
        // One or the other: a line more would move the switches under it.
        .child(left ?? HIDES)
        .child(aloud("bar", "paragraph", told(HIDES, left))),
    );
}
