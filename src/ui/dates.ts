// The Dates page: the next four weeks of the calendars picked in Settings, a
// lane each, and the next dates in a list. Like the Network page it isn't about
// Claude, and it has its own group in Settings.

import { div, type Color, type Context, type NativeElement } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import {
  CHART_DAYS,
  type DatesLane,
  type DatesMark,
  type DatesRow,
  type DatesView,
} from "../core/dates.ts";
import { hoverText } from "../core/format.ts";
import { dateSaid, laneSaid } from "../core/spoken.ts";
import { aloud, control } from "./controls.ts";
import { button, listOf, sectionTitle } from "./parts.ts";
import { alpha, type Palette } from "./theme.ts";
import { SPACE, TEXT } from "./tokens.ts";

export interface DatesActions {
  /** Looks a date up on the web. */
  open(url: string): void;
  /** Opens Settings on its Dates group. */
  settings(cx: Context): void;
}

/** The lanes' labels take as much as the longest needs, "Swedish" or "Latin American": this, or this much a letter. */
const LABEL_MIN = 56;
const LETTER_W = 6;
const LANE_H = 18;
/** A date's mark; two or three on a day stack up. */
const DOT = 5;
/** In a window, this many lanes show at once, and more scroll. */
const MOST_LANES = 14;
/** The least a day takes of a lane. */
const DAY_MIN = 6;
/** The list's dates: "Tomorrow", "Thu 31 Dec". */
const DATE_W = 74;

/** Where a day starts in lanes this wide: whole pixels, and no room left over at the end. */
function dayLeft(index: number, across: number): number {
  return Math.round((index * across) / CHART_DAYS);
}

/** Behind the lanes, which start at `left`: today's column in the accent, weekends faintly shaded. */
function backdrop(
  weekends: readonly number[],
  left: number,
  across: number,
  p: Palette,
): NativeElement[] {
  const column = (i: number, color: Color) =>
    div()
      .absolute()
      .top(0)
      .bottom(0)
      .left(left + dayLeft(i, across))
      .w(dayLeft(i + 1, across) - dayLeft(i, across))
      .bg(color);
  const shaded = weekends.filter((i) => i > 0).map((i) => column(i, alpha(p.foreground, "0a")));
  return [column(0, alpha(p.accent, "26")), ...shaded];
}

/** A day with dates: a dot each, and what they are on hover. */
function mark(m: DatesMark, id: string, across: number, p: Palette): NativeElement {
  // Days off stand out; the rest are quieter.
  const color = m.dayOff ? p.accent : alpha(p.foreground, "b3");
  return v_flex()
    .id(`dates-${id}-${m.index}`)
    .absolute()
    .top(0)
    .left(dayLeft(m.index, across))
    .w(dayLeft(m.index + 1, across) - dayLeft(m.index, across))
    .h(LANE_H)
    .items_center()
    .justify_center()
    .gap(1)
    .tooltip(hoverText(m.tip))
    .children(
      Array.from({ length: Math.min(3, m.count) }, () =>
        div()
          .size(DOT)
          .rounded(DOT / 2)
          .bg(color),
      ),
    );
}

function lane(l: DatesLane, labelled: number, across: number, p: Palette): NativeElement {
  return h_flex()
    .id(`dates-lane-${l.id}`)
    .flex_none()
    .h(LANE_H)
    .items_center()
    .gap(SPACE.md)
    .child(aloud(l.id, "image", laneSaid(l)))
    .child(
      div()
        .id(`dates-label-${l.id}`)
        .flex_none()
        .w(labelled)
        .truncate()
        .text_size(TEXT.meta)
        .text_color(p.muted)
        .tooltip(l.tip)
        .child(l.label),
    )
    .child(
      div()
        .relative()
        .flex_none()
        .w(across)
        .h(LANE_H)
        // A hairline along the lane, so one with nothing coming still shows.
        .child(
          div()
            .absolute()
            .left(0)
            .top(LANE_H / 2)
            .w(across)
            .h(1)
            .bg(p.border),
        )
        .children(l.marks.map((m) => mark(m, l.id, across, p))),
    );
}

function chart(v: DatesView, width: number, most: number | null, p: Palette): NativeElement {
  const labelled = Math.max(LABEL_MIN, ...v.lanes.map((l) => l.label.length * LETTER_W));
  const left = labelled + SPACE.md;
  const across = Math.max(DAY_MIN * CHART_DAYS, width - left);
  const lanes = v.lanes.map((l) => lane(l, labelled, across, p));
  return v_flex()
    .id("dates-chart")
    .flex_initial()
    .min_h(0)
    .gap(SPACE.sm)
    .child(sectionTitle("Next four weeks", p).flex_none())
    .child(
      v_flex()
        .relative()
        .flex_initial()
        .min_h(0)
        .children(backdrop(v.weekends, left, across, p))
        .child(listOf("dates-lanes", lanes, LANE_H, most)),
    )
    .child(
      // A date each week under the lanes, today's brighter.
      div()
        .relative()
        .flex_none()
        .w(width)
        .h(14)
        .text_size(TEXT.micro)
        .text_color(p.dim)
        .children(
          v.ticks.map((t) =>
            div()
              .absolute()
              .top(0)
              .left(left + dayLeft(t.index, across))
              .whitespace_nowrap()
              .when(t.index === 0, (el) => el.text_color(p.foreground).font_medium())
              .child(t.label),
          ),
        ),
    );
}

/** A date in the list; clicking one looks it up, unless it's one of your own that names no search. */
function row(r: DatesRow, i: number, p: Palette, a: DatesActions): NativeElement {
  const id = `dates-row-${i}`;
  const said = dateSaid(r);
  const line = h_flex()
    .id(id)
    .h(22)
    .gap(SPACE.md)
    .items_center()
    .text_size(TEXT.body)
    .tooltip(hoverText(r.tip))
    .child(
      div()
        .flex_none()
        .w(DATE_W)
        .text_size(TEXT.meta)
        .text_color(r.today ? p.accent : p.muted)
        .when(r.today, (el) => el.font_medium())
        .child(r.date),
    )
    .child(
      h_flex()
        .flex_1()
        .min_w(0)
        .gap(SPACE.xs)
        .items_center()
        .child(
          div()
            .min_w(0)
            .truncate()
            .text_color(p.foreground)
            .when(r.dayOff, (el) => el.font_medium())
            .child(r.name),
        )
        .when(r.about !== null, (el) =>
          el.child(
            div()
              .flex_1()
              .min_w(0)
              .truncate()
              .text_color(p.muted)
              .child(`· ${r.about ?? ""}`),
          ),
        ),
    )
    .child(div().flex_none().text_size(TEXT.meta).text_color(p.dim).child(r.aside));
  const url = r.url;
  return url === null
    ? line.child(aloud(id, "list_item", said))
    : control(
        id,
        line.hover((st) => st.opacity(0.8)),
        { name: `${said} Search the web for it`, role: "link" },
        () => a.open(url),
      );
}

function list(v: DatesView, p: Palette, a: DatesActions): NativeElement {
  return v_flex()
    .id("dates-list")
    .flex_none()
    .gap(2)
    .child(div().pb(SPACE.xs).child(sectionTitle("Next dates", p)))
    .children(v.list.map((r, i) => row(r, i, p, a)));
}

/** What to say, and a way to Settings, when there's nothing to show. */
function empty(text: string, p: Palette, a: DatesActions): NativeElement {
  return v_flex()
    .id("dates-empty")
    .gap(SPACE.lg)
    .items_start()
    .child(
      div()
        .text_size(TEXT.body)
        .text_color(p.muted)
        .whitespace_normal()
        .child(text)
        .child(aloud("empty", "paragraph", text)),
    )
    .child(button("dates-settings", "Open Settings", "solid", p, (cx) => a.settings(cx)));
}

/** The Dates page's body. At the side (`fills`) it's as long as it needs to be. */
export function renderDates(
  v: DatesView,
  width: number,
  fills: boolean,
  p: Palette,
  a: DatesActions,
): NativeElement {
  if (v.noCalendars) {
    return empty(
      "Pick the calendars you follow in Settings → Dates, or add dates of your own there. Birthdays of writers and artists, days off and flag days show here, four weeks ahead.",
      p,
      a,
    );
  }
  if (v.noKinds) {
    return empty("Every kind of date is turned off in Settings → Dates.", p, a);
  }
  return v_flex()
    .id("dates-body")
    .when(!fills, (el) => el.flex_initial().min_h(0))
    .gap(20)
    .child(chart(v, width, fills ? null : MOST_LANES, p))
    .child(list(v, p, a));
}
