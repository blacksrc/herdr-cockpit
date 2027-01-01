// Connecting Claude Code: what changes, in plain words, and the exact change for
// who wants to see it. On Claude's page while setting up, and in Settings.

import { div, type Color, type Context, type NativeElement } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { hoverText } from "../core/format.ts";
import { told } from "../core/spoken.ts";
import type { ConnectState } from "../host/hub.ts";
import { aloud } from "./controls.ts";
import { button, mono } from "./parts.ts";
import type { Palette } from "./theme.ts";
import { RADIUS, SPACE, TEXT } from "./tokens.ts";

export interface ConnectActions {
  /** Connects at once: what that changes stands right beside the button. */
  connect(cx: Context): void;
  /** Shows the exact change, or Disconnect's before it happens. */
  prepare(cx: Context, action: "connect" | "disconnect"): void;
  /** Hides that again. */
  cancel(cx: Context): void;
}

export const CONNECT_WHY =
  "This changes one line in Claude Code's settings. The old file is kept as a copy.";

const NO_LINE = "no status line";
/** A command can be a whole script: the tooltip has the rest. */
const MOST_LETTERS = 320;

function small(text: string, color: Color): NativeElement {
  return div().text_size(TEXT.meta).text_color(color).whitespace_normal().child(text);
}

/** A box with what it's like now, and what it's like after. */
export function changeBox(
  state: ConnectState,
  own: boolean,
  ground: Color,
  p: Palette,
): NativeElement {
  const exact = state.shown ? state.pending : null;
  const line = (tag: string, text: string, color: Color) =>
    h_flex()
      .gap(SPACE.md)
      .items_start()
      .child(small(tag, p.dim).w(34).flex_none())
      .child(
        exact === null || text === NO_LINE
          ? small(text, color).flex_1().min_w(0)
          : mono(text.slice(0, MOST_LETTERS) + (text.length > MOST_LETTERS ? "…" : ""), 10, color)
              .id(`change-${tag}`)
              .flex_1()
              .min_w(0)
              .whitespace_normal()
              .tooltip(hoverText(text)),
      );
  const [now, after] =
    exact !== null
      ? [exact.before ?? NO_LINE, exact.after ?? NO_LINE]
      : own
        ? ["your own status line", "The same one, and Cockpit listens in. It looks just as before."]
        : [NO_LINE, "Cockpit listens in. Nothing new shows in your terminal."];
  const where = exact === null ? null : `statusLine in ${exact.path}`;
  return v_flex()
    .id("connect-change")
    .gap(SPACE.xs)
    .p(SPACE.md + 2)
    .rounded(RADIUS.md)
    .bg(ground)
    .child(aloud("change", "paragraph", told(where, `Now: ${now}`, `After: ${after}`)))
    .when(where !== null, (el) => el.child(small(where ?? "", p.muted).pb(2)))
    .child(line("now", now, p.muted))
    .child(line("after", after, p.foreground));
}

/** The change, its buttons, and what went wrong if it did. */
export function connectParts(
  state: ConnectState,
  own: boolean,
  solid: boolean,
  ground: Color,
  p: Palette,
  a: ConnectActions,
): NativeElement[] {
  const exact = state.shown && state.pending?.action === "connect";
  return [
    changeBox(state, own, ground, p),
    h_flex()
      .flex_wrap()
      .gap(SPACE.md)
      .items_center()
      .child(
        button(
          "connect",
          state.busy ? "Connecting…" : "Connect",
          solid ? "solid" : "quiet",
          p,
          (cx) => {
            if (!state.busy) a.connect(cx);
          },
          state.busy ? "Connecting Claude Code" : "Connect Claude Code",
        ),
      )
      .child(
        button(
          "connect-exact",
          exact ? "Hide the exact change" : "Show the exact change",
          "quiet",
          p,
          (cx) => (exact ? a.cancel(cx) : a.prepare(cx, "connect")),
        ),
      ),
    ...(state.message !== null && state.error ? [connectMessage(state, p)] : []),
  ];
}

/** What came of it. */
export function connectMessage(state: ConnectState, p: Palette): NativeElement {
  return small(state.message ?? "", state.error ? p.crit : p.ok).child(
    aloud("claude-message", "paragraph", state.message ?? ""),
  );
}
