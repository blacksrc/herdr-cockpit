// The Dates page: the next four weeks of the calendars picked in Settings, a
// lane each, and the next dates in a list. Like the Network page it isn't about
// Claude, and it has its own group in Settings.

import { div, type Context, type NativeElement } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { CHART_DAYS, type DatesLane, type DatesRow, type DatesView } from "../core/dates.ts";
import { button, control, sectionTitle } from "./parts.ts";
import { alpha, type Palette } from "./theme.ts";
import { SPACE, TEXT } from "./tokens.ts";

export interface DatesActions {
  /** Looks a date up on the web. */
  open(url: string): void;
  /** Opens Settings on its Dates group. */
  settings(cx: Context): void;
}

/** The lanes' labels: "Persian", "Swedish". */
const LABEL_W = 56;
const LANE_H = 18;
/** A date's mark; two or three on a day stack up. */
const DOT = 5;
/** The least a day takes of a lane. */
const DAY_MIN = 6;
/** The list's dates: "Tomorrow", "Thu 31 Dec". */
const DATE_W = 74;

/** Where a day starts in lanes this wide: whole pixels, and no room left over at the end. */
function dayLeft(index: number, across: number): number {
  return Math.round((index * across) / CHART_DAYS);
}

function lane(
  l: DatesLane,
  across: number,
  weekends: ReadonlySet<number>,
  p: Palette,
): NativeElement {
  const marks = new Map(l.marks.map((m) => [m.index, m]));
  const days = Array.from({ length: CHART_DAYS }, (_, i) => {
    const m = marks.get(i);
    const tint =
      i === 0 ? alpha(p.accent, "26") : weekends.has(i) ? alpha(p.foreground, "0a") : null;
    let col = v_flex()
      .id(`dates-${l.id}-${i}`)
      .flex_none()
      .w(dayLeft(i + 1, across) - dayLeft(i, across))
      .h(LANE_H)
      .items_center()
      .justify_center()
      .gap(1);
    if (tint !== null) col = col.bg(tint);
    if (!m) return col;
    // Days off stand out; the rest are quieter.
    const color = m.dayOff ? p.accent : alpha(p.foreground, "b3");
    return col.tooltip(m.tip).children(
      Array.from({ length: Math.min(3, m.count) }, () =>
        div()
          .size(DOT)
          .rounded(DOT / 2)
          .bg(color),
      ),
    );
  });
  return h_flex()
    .id(`dates-lane-${l.id}`)
    .h(LANE_H)
    .items_center()
    .gap(SPACE.md)
    .child(
      div()
        .id(`dates-label-${l.id}`)
        .flex_none()
        .w(LABEL_W)
        .truncate()
        .text_size(TEXT.meta)
        .text_color(p.muted)
        .tooltip(l.tip)
        .child(l.label),
    )
    .child(
      h_flex()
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
        .children(days),
    );
}

function chart(v: DatesView, width: number, p: Palette): NativeElement {
  const left = LABEL_W + SPACE.md;
  const across = Math.max(DAY_MIN * CHART_DAYS, width - left);
  const weekends = new Set(v.weekends);
  return v_flex()
    .id("dates-chart")
    .gap(SPACE.sm)
    .child(sectionTitle("Next four weeks", p))
    .child(v_flex().children(v.lanes.map((l) => lane(l, across, weekends, p))))
    .child(
      // A date each week under the lanes, today's brighter.
      div()
        .relative()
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
  const line = h_flex()
    .id(`dates-row-${i}`)
    .h(22)
    .gap(SPACE.md)
    .items_center()
    .text_size(TEXT.body)
    .tooltip(r.tip)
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
    ? line
    : control(
        line.hover((st) => st.opacity(0.8)),
        () => a.open(url),
      );
}

function list(v: DatesView, p: Palette, a: DatesActions): NativeElement {
  return v_flex()
    .id("dates-list")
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
    .child(div().text_size(TEXT.body).text_color(p.muted).whitespace_normal().child(text))
    .child(button("dates-settings", "Open Settings", "solid", p, (cx) => a.settings(cx)));
}

/** The Dates page's body. */
export function renderDates(
  v: DatesView,
  width: number,
  p: Palette,
  a: DatesActions,
): NativeElement {
  if (v.noCalendars) {
    return empty(
      "Pick the calendars you follow in Settings → Dates, or add dates of your own there. Their days off, flag days and people's days show here, four weeks ahead.",
      p,
      a,
    );
  }
  if (v.noKinds) {
    return empty("Every kind of date is turned off in Settings → Dates.", p, a);
  }
  return v_flex()
    .id("dates-body")
    .gap(20)
    .child(chart(v, width, p))
    .child(list(v, p, a));
}
