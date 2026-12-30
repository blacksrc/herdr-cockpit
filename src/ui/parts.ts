// Small pieces every view uses, sized from tokens.ts. Moving parts animate
// natively (a transition on width or left), never with a timer.

import {
  div,
  PathBuilder,
  svg,
  type Background,
  type Color,
  type Context,
  type NativeElement,
  type Path,
} from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { fillWidth, markLeft } from "../core/bars.ts";
import type { Choice } from "../core/config.ts";
import { hoverText } from "../core/format.ts";
import type { Level, Light } from "../core/model.ts";
import { MENU, PAGE_NAMES, type MenuPage } from "../core/pages.ts";
import { alpha, levelColor, MONO, type Palette } from "./theme.ts";
import { RADIUS, SIZE, SPACE, TEXT } from "./tokens.ts";

/** A native glide on `property` for the palette's animation setting; none when it's off. */
export function glide<E extends NativeElement>(
  el: E,
  property: "width" | "left" | "top",
  p: Palette,
): E {
  return p.glide > 0 ? el.transition(property, { duration: p.glide, easing: "ease-out" }) : el;
}

/** How long the spring of `follow` takes for one swing, ms, if it could swing. */
export const responseOf = (p: Palette): number => 4 * p.glide;

/**
 * A softer glide, for what follows the speed: it sets off slowly, and a new
 * speed on the way only bends it.
 */
export function follow<E extends NativeElement>(
  el: E,
  property: "width" | "height" | "left" | "top",
  p: Palette,
): E {
  return p.glide > 0 ? el.spring(property, { response: responseOf(p), damping: 1 }) : el;
}

export type IconName =
  | "gauge"
  | "back"
  | "forward"
  | "plug"
  | "close"
  | "refresh"
  | "question"
  | "gear";

export function icon(name: IconName, size: number, color: Color): NativeElement {
  return svg(`mods/cockpit/icons/${name}.svg`).size(size).flex_none().text_color(color);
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

/**
 * Makes an element a control: it takes the click and stops the press, so a
 * press on it inside the panel window clicks rather than drags the window.
 */
export function control(el: NativeElement, onClick: (cx: Context) => void): NativeElement {
  const onPress = pressed;
  return el
    .cursor_pointer()
    .on_mouse_down("left", (_e, cx) => {
      cx.stop_propagation();
      onPress?.();
    })
    .on_click((_e, cx) => {
      cx.stop_propagation();
      onClick(cx);
    });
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

/** A square icon button, dim until hovered, as in Herdr's own lists. */
export function iconButton(
  id: string,
  name: IconName,
  tip: string,
  p: Palette,
  onClick: (cx: Context) => void,
): NativeElement {
  return control(
    h_flex()
      .id(id)
      .flex_none()
      .size(SIZE.iconButton)
      .items_center()
      .justify_center()
      .rounded(RADIUS.md)
      .text_color(p.muted)
      .hover((s) => s.bg(p.hover).text_color(p.foreground))
      .tooltip(hoverText(tip))
      .child(svg(`mods/cockpit/icons/${name}.svg`).size(SIZE.icon).flex_none()),
    onClick,
  );
}

export function sectionTitle(text: string, p: Palette): NativeElement {
  return div().text_size(TEXT.section).font_medium().text_color(p.dim).child(text);
}

export function mono(text: string, size: number, color: Color): NativeElement {
  return div().font_family(MONO).text_size(size).text_color(color).whitespace_nowrap().child(text);
}

export interface TapeSpec {
  id: string;
  width: number;
  height: number;
  fraction: number;
  level: Level;
  p: Palette;
}

/** The speed tape: a plain bar filled to the speed. */
export function tape({ id, width, height, fraction, level, p }: TapeSpec): NativeElement {
  const r = height / 2;
  return (
    div()
      // Another width is another bar: nothing glides along while the column is resized.
      .id(`${id}-${width}`)
      .relative()
      .flex_none()
      .w(width)
      .h(height)
      .rounded(r)
      .bg(p.input)
      .child(
        follow(
          div()
            .id("tape-fill")
            .absolute()
            .top(0)
            .left(0)
            .h(height)
            .w(fillWidth(width, height, fraction))
            .rounded(r)
            .bg(levelColor(p, level === "idle" ? "ok" : level)),
          "width",
          p,
        ),
      )
  );
}

/** An arrow that points up, as large as what it's in. */
const ARROW = PathBuilder.fill()
  .move_to("50%", "0%")
  .line_to("100%", "100%")
  .line_to("0%", "100%")
  .close()
  .build();

/**
 * The speed limit: a small arrow under a bar `width` wide, that points at its
 * place on the scale from `top` px down whatever it's put in.
 */
export function limitArrow(
  id: string,
  width: number,
  fraction: number,
  size: { width: number; height: number },
  top: number,
  p: Palette,
): NativeElement {
  return follow(
    window
      .paint_path(ARROW, p.crit)
      .id(`${id}-${width}`)
      .absolute()
      .top(top)
      .left(markLeft(width, size.width, fraction))
      .w(size.width)
      .h(size.height),
    "left",
    p,
  );
}

const TICK_LABEL = 44;

/**
 * The tape's scale: a tick at each quarter with its label centred under it,
 * the first flush left and the last flush right, so nothing hangs past the tape.
 */
export function tapeTicks(
  id: string,
  width: number,
  labels: readonly string[],
  p: Palette,
): NativeElement {
  const last = labels.length - 1;
  let el = div().id(id).relative().flex_none().w(width).h(18);
  labels.forEach((label, i) => {
    const x = last > 0 ? Math.round((width * i) / last) : 0;
    el = el.child(
      div()
        .absolute()
        .top(0)
        .left(Math.min(width - 1, Math.max(0, x - (i === last ? 1 : 0))))
        .w(1)
        .h(4)
        .bg(p.input),
    );
    const text = div()
      .absolute()
      .top(6)
      .font_family(MONO)
      .text_size(TEXT.micro)
      .text_color(p.dim)
      .whitespace_nowrap()
      .child(label);
    el = el.child(
      i === 0
        ? text.left(0)
        : i === last
          ? text.right(0)
          : text
              .left(x - TICK_LABEL / 2)
              .w(TICK_LABEL)
              .text_center(),
    );
  });
  return el;
}

/** A plain level bar for fuel and context. */
export function bar(
  id: string,
  width: number,
  height: number,
  fraction: number,
  color: Color,
  p: Palette,
): NativeElement {
  return div()
    .id(id)
    .relative()
    .flex_none()
    .w(width)
    .h(height)
    .rounded(height / 2)
    .bg(p.input)
    .child(
      glide(
        div()
          .absolute()
          .top(0)
          .left(0)
          .h(height)
          .w(fillWidth(width, height, fraction))
          .rounded(height / 2)
          .bg(color),
        "width",
        p,
      ),
    );
}

/** A day of a chart: `fraction` is against the tallest day's. */
export interface DayBar {
  label: string;
  fraction: number;
  today: boolean;
  tip: string;
}

/** Between two days' bars. */
const DAY_GAP = 4;

/** A bar a day, today's brightest, with its date under it and its numbers on hover. */
export function dayBars(
  id: string,
  days: readonly DayBar[],
  width: number,
  height: number,
  p: Palette,
): NativeElement {
  const n = Math.max(1, days.length);
  const barW = Math.max(2, Math.floor((width - DAY_GAP * (n - 1)) / n));
  // What's left over, split either side.
  const pad = Math.max(0, Math.floor((width - n * barW - (n - 1) * DAY_GAP) / 2));
  const row = (h: number) => h_flex().w(width).h(h).pl(pad).gap(DAY_GAP);
  return v_flex()
    .gap(SPACE.sm)
    .child(
      row(height)
        .id(`${id}-chart`)
        .items_end()
        .children(
          days.map((d, i) =>
            v_flex()
              .id(`${id}-bar-${i}`)
              .flex_none()
              .w(barW)
              .h(height)
              .justify_end()
              .tooltip(hoverText(d.tip))
              .child(
                div()
                  .w(barW)
                  .h(d.fraction > 0 ? Math.max(2, Math.round(d.fraction * height)) : 1)
                  .rounded_t(2)
                  .bg(d.today ? p.accent : d.fraction > 0 ? alpha(p.accent, "73") : p.border),
              ),
          ),
        ),
    )
    .child(
      row(14)
        .text_size(TEXT.micro)
        .text_color(p.dim)
        .children(
          days.map((d) =>
            div()
              .flex_none()
              .w(barW)
              .text_center()
              .when(d.today, (el) => el.text_color(p.foreground).font_medium())
              .child(d.label),
          ),
        ),
    );
}

/** A warning light, lit or dark; a lit one with something to do is a button. */
export function lightPill(l: Light, p: Palette, act?: (cx: Context) => void): NativeElement {
  const color = levelColor(p, l.level);
  const box = h_flex()
    .id(`light-${l.id}`)
    .flex_none()
    .h(20)
    .px(SPACE.xs + 1)
    .items_center()
    .rounded(RADIUS.sm + 1)
    .border_1()
    .border_color(l.on ? alpha(color, "99") : p.border)
    .when(l.on, (el) => el.bg(alpha(color, "22")))
    .text_size(TEXT.micro)
    .font_semibold()
    .text_color(l.on ? color : p.dim)
    .tooltip(hoverText(l.detail))
    .child(l.label);
  return act && l.on
    ? control(
        box.hover((st) => st.opacity(0.8)),
        act,
      )
    : box;
}

export type ButtonKind = "solid" | "quiet" | "danger";

/** Solid for the one thing to do, quiet (outlined) for the rest, danger for undoing. */
export function button(
  id: string,
  label: string,
  kind: ButtonKind,
  p: Palette,
  onClick: (cx: Context) => void,
): NativeElement {
  let el = h_flex()
    .id(id)
    .flex_none()
    .h(SIZE.button)
    .px(SPACE.lg)
    .items_center()
    .rounded(RADIUS.md)
    .border_1()
    .text_size(12)
    .font_medium();
  if (kind === "solid") {
    el = el
      .bg(p.solid)
      .border_color(p.solid)
      .text_color(p.solidForeground)
      .hover((s) => s.opacity(0.88));
  } else if (kind === "danger") {
    el = el
      .bg(alpha(p.crit, "1f"))
      .border_color(alpha(p.crit, "66"))
      .text_color(p.crit)
      .hover((s) => s.bg(alpha(p.crit, "33")));
  } else {
    el = el
      .border_color(p.input)
      .text_color(p.foreground)
      .hover((s) => s.bg(p.hover));
  }
  return control(el.child(label), onClick);
}

/** An on/off switch; its knob slides natively. */
export function toggle(
  id: string,
  on: boolean,
  p: Palette,
  onClick: (cx: Context) => void,
): NativeElement {
  return control(
    div()
      .id(id)
      .relative()
      .flex_none()
      .w(30)
      .h(18)
      .rounded(9)
      .bg(on ? p.accent : p.raised)
      .border_1()
      .border_color(on ? p.accent : p.input),
    onClick,
  ).child(
    div()
      .absolute()
      .top(1)
      .left(on ? 13 : 1)
      .size(14)
      .rounded(7)
      .bg(on ? p.accentForeground : p.muted)
      .when(p.glide > 0, (el) => el.transition("left", { duration: 140, easing: "ease-out" })),
  );
}

/** A row of choices, one of them picked. */
export function segmented(
  id: string,
  choices: readonly Choice[],
  value: unknown,
  p: Palette,
  onPick: (value: Choice["value"], cx: Context) => void,
): NativeElement {
  return h_flex()
    .id(id)
    .flex_none()
    .p(2)
    .gap(2)
    .rounded(RADIUS.md + 1)
    .bg(p.raised)
    .border_1()
    .border_color(p.border)
    .children(
      choices.map((c, i) => {
        const on = c.value === value;
        return control(
          h_flex()
            .id(`${id}-${i}`)
            .h(22)
            .px(SPACE.md + 1)
            .items_center()
            .rounded(RADIUS.sm + 1)
            .text_size(TEXT.meta + 0.5)
            .when(on, (el) => el.bg(p.popover).text_color(p.foreground).font_medium())
            .when(!on, (el) => el.text_color(p.muted).hover((s) => s.text_color(p.foreground)))
            .child(c.label),
          (cx) => onPick(c.value, cx),
        );
      }),
    );
}

/** The box of a page: a window's, or one that `fills` the column at the side. */
export function pageBox(id: string, fills: boolean, p: Palette): NativeElement {
  return v_flex()
    .id(id)
    .w_full()
    .when(fills, (el) => el.h_full())
    .when(!fills, (el) => el.rounded(RADIUS.window))
    .bg(p.popover)
    .text_color(p.foreground);
}

/**
 * A page's list, with lines this high: as tall as its lines up to `most`, or
 * less on a short screen, and then only the list scrolls. Null shows it whole.
 */
export function listOf(
  id: string,
  lines: NativeElement[],
  height: number,
  most: number | null,
): NativeElement {
  const list = v_flex().id(id).children(lines);
  if (most === null) return list.flex_none();
  // A scroll area needs a set height: with none it lays out at zero.
  return list
    .flex_initial()
    .min_h(0)
    .h(Math.min(lines.length, most) * height)
    .overflow_y_scrollbar();
}

/**
 * A page's top bar: what it's about, what goes with that, then the page's
 * buttons and × (null in a dialog, which closes with Esc).
 */
export function topBar(
  id: string,
  title: NativeElement,
  rest: readonly NativeElement[],
  close: ((cx: Context) => void) | null,
  p: Palette,
): NativeElement {
  return h_flex()
    .id(id)
    .flex_none()
    .h(SIZE.header)
    .pl(SIZE.pad)
    .pr(SPACE.md + 2)
    .gap(SPACE.md)
    .items_center()
    .border_b(1)
    .border_color(p.border)
    .child(title)
    .children([...rest])
    .when(close !== null, (el) =>
      el.child(iconButton("close-panel", "close", "Close", p, (cx) => close?.(cx))),
    );
}

/** A top bar's title: the page's name, or on Claude's page the agent's. */
export function pageTitle(text: string): NativeElement {
  return div().text_size(TEXT.title).font_semibold().whitespace_nowrap().child(text);
}

/** A top bar's small print at its right end: when a page last looked, or today's date. */
export function aside(text: string, p: Palette): NativeElement {
  return div().min_w(0).truncate().text_size(TEXT.meta).text_color(p.dim).child(text);
}

/** Why there's a dot on Settings in the menu, and on General in its list. */
export const UPDATE_WAITS = "A Cockpit update is waiting";

/** The dot that leads to an update that waits for a click, or failed. */
export function updateDot(p: Palette): NativeElement {
  return div().flex_none().size(6).rounded(3).bg(p.warn);
}

/** Settings in the menu: no page of numbers like the others, so a gear, with a dot while an update waits. */
function gear(updateWaiting: boolean, p: Palette): NativeElement {
  return div()
    .relative()
    .flex_none()
    .size(SIZE.menuIcon)
    .child(svg("mods/cockpit/icons/gear.svg").size(SIZE.menuIcon))
    .when(updateWaiting, (el) => el.child(updateDot(p).absolute().top(-3).right(-5)));
}

/**
 * The menu along the panel's bottom edge, just above the status bar. Pages
 * differ in height, and that's the edge that stays in place, so its items are
 * always in the same spot. `updateWaiting` marks Settings with a dot.
 */
export function pageMenu(
  shown: MenuPage,
  updateWaiting: boolean,
  p: Palette,
  onPick: (page: MenuPage, cx: Context) => void,
): NativeElement {
  const item = (page: MenuPage): NativeElement => {
    const on = page === shown;
    const settings = page === "settings";
    const name = PAGE_NAMES[page];
    const el = h_flex()
      .id(`menu-${page}`)
      .relative()
      .h_full()
      .items_center()
      .justify_center()
      .text_size(TEXT.body)
      .when(!settings, (it) => it.flex_1().child(name))
      .when(settings, (it) =>
        it
          .flex_none()
          .w(SIZE.menuGear)
          .border_l(1)
          .border_color(p.border)
          .rounded_br(RADIUS.window)
          .tooltip(hoverText(updateWaiting ? `${name}. ${UPDATE_WAITS}` : name))
          .child(gear(updateWaiting, p)),
      )
      .when(page === MENU[0], (it) => it.rounded_bl(RADIUS.window))
      .when(on, (it) => it.text_color(p.accent).font_medium())
      .when(!on, (it) =>
        it.text_color(p.muted).hover((s) => s.bg(p.hover).text_color(p.foreground)),
      )
      .when(on, (it) =>
        // Over the menu's top border.
        it.child(div().absolute().top(-1).left(0).w_full().h(2).bg(p.accent)),
      );
    return control(el, (cx) => onPick(page, cx));
  };
  return h_flex()
    .id("panel-menu")
    .flex_none()
    .w_full()
    .h(SIZE.menu)
    .bg(p.chrome)
    .rounded_b(RADIUS.window)
    .border_t(1)
    .border_color(p.border)
    .children(MENU.map(item));
}

/**
 * A small dropdown: a title, its rows, and a line underneath saying what
 * picking one does. `disabled` says why nothing can be picked right now instead.
 */
export function dropdown(
  id: string,
  width: number,
  title: string,
  rows: readonly NativeElement[],
  footer: string,
  disabled: string | null,
  p: Palette,
): NativeElement {
  return control(
    v_flex()
      .id(id)
      .w(width)
      .p(SPACE.xs)
      .gap(1)
      .rounded(RADIUS.lg)
      .bg(p.popover)
      .border_1()
      .border_color(p.input)
      .shadow_lg()
      .child(
        div()
          .px(SPACE.md)
          .pt(SPACE.xs)
          .pb(SPACE.xs)
          .text_size(TEXT.meta)
          .text_color(p.dim)
          .child(title),
      )
      .children([...rows])
      .child(
        div()
          .px(SPACE.md)
          .pt(SPACE.xs + 2)
          .pb(SPACE.xs)
          .mt(2)
          .border_t(1)
          .border_color(p.border)
          .text_size(TEXT.micro)
          .text_color(disabled ? p.warn : p.dim)
          .whitespace_normal()
          .child(disabled ?? footer),
      ),
    () => undefined,
  );
}

/** A dropdown's row, ticked when it's the current one; it can't be picked without `onPick`. */
export function dropdownRow(
  id: string,
  label: string,
  current: boolean,
  p: Palette,
  onPick: ((cx: Context) => void) | null,
): NativeElement {
  const row = h_flex()
    .id(id)
    .h(SIZE.row - 2)
    .px(SPACE.md)
    .gap(SPACE.md)
    .items_center()
    .rounded(RADIUS.md)
    .text_size(TEXT.body)
    .text_color(onPick === null ? p.dim : p.foreground)
    .when(current, (el) => el.bg(p.selected))
    .child(div().flex_1().min_w(0).truncate().child(label))
    .child(
      div()
        .w(12)
        .flex_none()
        .text_color(p.accent)
        .child(current ? "✓" : ""),
    );
  return onPick === null
    ? row
    : control(
        row.hover((st) => st.bg(p.hover)),
        onPick,
      );
}

/** A polyline through `pts`, in pixels: open, or closed down to `baseY` for a fill. */
function line(
  pts: ReadonlyArray<readonly [number, number]>,
  stroke: number | null,
  baseY?: number,
): Path {
  let b = stroke === null ? PathBuilder.fill() : PathBuilder.stroke(stroke);
  const first = pts[0];
  if (!first) return b.build();
  if (baseY !== undefined) {
    b = b.move_to(first[0], baseY).line_to(first[0], first[1]);
  } else {
    b = b.move_to(first[0], first[1]);
  }
  for (const [x, y] of pts.slice(1)) b = b.line_to(x, y);
  const last = pts[pts.length - 1] ?? first;
  if (baseY !== undefined) b = b.line_to(last[0], baseY).close();
  return b.build();
}

function dashed(
  from: readonly [number, number],
  to: readonly [number, number],
  width: number,
): Path {
  return PathBuilder.stroke(width)
    .dash_array([3, 3])
    .move_to(from[0], from[1])
    .line_to(to[0], to[1])
    .build();
}

export interface ChartSpec {
  id: string;
  width: number;
  height: number;
  opened: number;
  resetsAt: number;
  now: number;
  usedPct: number;
  curve: ReadonlyArray<{ t: number; pct: number }>;
  projection: { t: number; pct: number } | null;
  /** Your usual window, drawn faintly under the rest; null to leave it out. */
  ghost?: ReadonlyArray<{ t: number; pct: number }> | null;
  /** Unix seconds to mark with a faint upright line: the weekly chart's midnights. */
  days?: readonly number[];
  /** The curve's color. */
  color: Color;
  /** The projection's color. */
  ahead: Color;
  p: Palette;
}

/**
 * The glide path chart: the window from its opening (left) to its reset
 * (right), empty at the bottom and used up at the top. A dashed line is the
 * glide path; the solid one, real use; a dot, now; a dashed one from the dot,
 * where this speed is heading; a faint one, your usual window. The weekly one
 * has a faint line at each midnight.
 */
export function glideChart(c: ChartSpec): NativeElement {
  const { width: w, height: h, p } = c;
  const span = Math.max(1, c.resetsAt - c.opened);
  const x = (t: number) => Math.round(((t - c.opened) / span) * (w - 2)) + 1;
  const y = (pct: number) => Math.round((1 - Math.min(100, Math.max(0, pct)) / 100) * (h - 2)) + 1;
  const pts = c.curve.map((q) => [x(q.t), y(q.pct)] as const);
  const now = [x(c.now), y(c.usedPct)] as const;
  if (pts.length === 0 || (pts[pts.length - 1]?.[0] ?? -1) < now[0]) pts.push(now);
  const layer = (path: Path, paint: Color | ReturnType<typeof Background.solid>) =>
    window.paint_path(path, paint).absolute().top(0).left(0).w(w).h(h);

  let el = div()
    .id(c.id)
    .relative()
    .flex_none()
    .w(w)
    .h(h)
    .rounded(RADIUS.md)
    .border_1()
    .border_color(p.border)
    // Half full, faintly: a reference for the eye.
    .child(
      div()
        .absolute()
        .left(1)
        .top(Math.round(h / 2))
        .w(w - 2)
        .h(1)
        .bg(alpha(p.border, "80")),
    );
  for (const t of c.days ?? []) {
    el = el.child(
      div()
        .absolute()
        .left(x(t))
        .top(1)
        .w(1)
        .h(h - 2)
        .bg(alpha(p.border, "80")),
    );
  }
  el = el.child(layer(dashed([1, h - 1], [w - 1, 1], 1), p.dim));
  const ghost = (c.ghost ?? []).map((q) => [x(q.t), y(q.pct)] as const);
  if (ghost.length > 1) el = el.child(layer(line(ghost, 1), alpha(p.muted, "70")));
  if (pts.length > 1) {
    el = el
      .child(layer(line(pts, null, h - 1), alpha(c.color, "22")))
      .child(layer(line(pts, 1.5), c.color));
  }
  if (c.projection) {
    el = el.child(layer(dashed(now, [x(c.projection.t), y(c.projection.pct)], 1.5), c.ahead));
  }
  return el.child(
    div()
      .absolute()
      .left(now[0] - 4)
      .top(now[1] - 4)
      .size(8)
      .rounded(4)
      .bg(c.color)
      .border_2()
      .border_color(p.popover),
  );
}

export interface PingChartSpec {
  id: string;
  width: number;
  height: number;
  /** Oldest first; the newest sits at the right edge. */
  samples: ReadonlyArray<{ router: number | null | undefined; internet: number | null }>;
  /** Samples the width holds. */
  slots: number;
  /** The round trip at the top, ms. */
  top: number;
  router: Color;
  internet: Color;
  p: Palette;
}

/**
 * The ping chart: round trips to your router and to the internet, newest on
 * the right. A gap in a line is a ping lost, marked red at the bottom.
 */
export function pingChart(c: PingChartSpec): NativeElement {
  const { width: w, height: h, p } = c;
  const n = c.samples.length;
  const step = (w - 2) / Math.max(1, c.slots - 1);
  const x = (i: number) => Math.round(1 + (c.slots - n + i) * step);
  const y = (ms: number) => Math.round((1 - Math.min(1, ms / c.top)) * (h - 4)) + 2;
  const layer = (path: Path, paint: Color) =>
    window.paint_path(path, paint).absolute().top(0).left(0).w(w).h(h);
  /** A line's runs between lost pings. */
  const runs = (pick: (s: PingChartSpec["samples"][number]) => number | null | undefined) => {
    const out: Array<Array<readonly [number, number]>> = [];
    let cur: Array<readonly [number, number]> = [];
    c.samples.forEach((s, i) => {
      const v = pick(s);
      if (typeof v === "number") {
        cur.push([x(i), y(v)]);
      } else if (cur.length > 0) {
        out.push(cur);
        cur = [];
      }
    });
    if (cur.length > 0) out.push(cur);
    return out;
  };

  let el = div()
    .id(c.id)
    .relative()
    .flex_none()
    .w(w)
    .h(h)
    .rounded(RADIUS.md)
    .border_1()
    .border_color(p.border)
    .child(
      div()
        .absolute()
        .left(1)
        .top(Math.round(h / 2))
        .w(w - 2)
        .h(1)
        .bg(alpha(p.border, "80")),
    )
    .child(
      div()
        .absolute()
        .top(2)
        .left(SPACE.xs)
        .text_size(TEXT.micro)
        .text_color(p.dim)
        .child(`${c.top} ms`),
    );
  for (const [pick, color] of [
    [(s: PingChartSpec["samples"][number]) => s.router, c.router],
    [(s: PingChartSpec["samples"][number]) => s.internet, c.internet],
  ] as const) {
    for (const run of runs(pick)) {
      const [first] = run;
      if (run.length > 1) el = el.child(layer(line(run, 1.5), color));
      else if (first)
        el = el.child(
          div()
            .absolute()
            .left(first[0] - 1)
            .top(first[1] - 1)
            .size(3)
            .rounded(1.5)
            .bg(color),
        );
    }
  }
  c.samples.forEach((s, i) => {
    if (s.internet === null || s.router === null)
      el = el.child(
        div()
          .absolute()
          .left(x(i) - 1)
          .bottom(1)
          .w(2)
          .h(5)
          .bg(p.crit),
      );
  });
  return el;
}
