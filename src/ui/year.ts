// The year on top of the Logbook page: a small calendar for each month, four
// in a row, a day the brighter the more it used. What each says is worked out
// in core/logbook-year.ts.

import { div, type Color, type Context, type NativeElement } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { hoverText } from "../core/format.ts";
import type { YearAsk, YearDay, YearMonth, YearView } from "../core/logbook-year.ts";
import { aloud, controlAt } from "./controls.ts";
import { button, sectionTitle } from "./parts.ts";
import { mix, type Palette } from "./theme.ts";
import { SPACE, TEXT } from "./tokens.ts";

/** Months beside each other. */
const IN_ROW = 4;
/** Between two days, and at the least between two months, px. */
const DAY_GAP = 2;
const MONTH_GAP = 14;
/** The biggest a day gets, px, in a wide column. */
const MOST = 16;

type OnAsk = (change: Partial<YearAsk>, cx: Context) => void;

/** How everything is drawn: the size of a day, px, and its color without use and at each step. */
interface Look {
  size: number;
  steps: readonly Color[];
  /** Before the logbook began. */
  unknown: Color;
  p: Palette;
  onAsk: OnAsk;
}

/** One color, more of it for more use, so it reads the same on a dark theme and a light one. */
function lookOf(width: number, p: Palette, onAsk: OnAsk): Look {
  const room = width - (IN_ROW - 1) * MONTH_GAP - IN_ROW * 6 * DAY_GAP;
  return {
    size: Math.min(MOST, Math.floor(room / (IN_ROW * 7))),
    steps: [
      mix(p.popover, p.muted, 0.18),
      ...[0.3, 0.52, 0.76, 1].map((t) => mix(p.popover, p.accent, t)),
    ],
    unknown: mix(p.popover, p.muted, 0.08),
    p,
    onAsk,
  };
}

function day(d: YearDay, { size, steps, unknown, p }: Look): NativeElement {
  const square = div()
    .id(`log-day-${d.key}`)
    .size(size)
    .rounded(3)
    .bg((d.known ? steps[d.level] : null) ?? unknown)
    .tooltip(hoverText(d.tip));
  const ringed =
    d.today || d.picked
      ? square.border_1().border_color(d.picked ? p.foreground : p.muted)
      : square;
  return opens(d) ? ringed.cursor_pointer() : ringed;
}

/** Whether a click on a day does something: one without use has nothing more to show. */
const opens = (d: YearDay): boolean => d.level > 0 || d.picked;

/** A month: its name, and its days in weeks. The whole takes the clicks, since a handler for each day is slow. */
function month(m: YearMonth, look: Look): NativeElement {
  const { size, p, onAsk } = look;
  const step = size + DAY_GAP;
  // A pixel more than seven days, so rounding never moves one to the next line.
  const wide = 7 * step - DAY_GAP + 1;
  const high = Math.ceil((m.lead + m.days.length) / 7) * step - DAY_GAP;
  const days = m.days.map((d) => day(d, look));
  if (m.lead > 0)
    days.unshift(
      div()
        .w(m.lead * step - DAY_GAP)
        .h(size),
    );
  const weeks = h_flex().flex_wrap().w(wide).h(high).gap(DAY_GAP).children(days);
  return v_flex()
    .flex_none()
    .gap(SPACE.xs)
    .child(aloud(m.key, "image", m.sum))
    .child(div().text_size(TEXT.meta).text_color(p.dim).child(m.name))
    .child(
      controlAt(`log-month-${m.key}`, weeks, (x, y, cx) => {
        const at = Math.floor((y * high) / step) * 7 + Math.floor((x * wide) / step) - m.lead;
        const d = m.days[at];
        if (d && opens(d)) onAsk({ day: d.picked ? null : d.key }, cx);
      }),
    );
}

/** The calendars under their title, with a button for all twelve months or only four; `whole` is null without that choice. */
export function renderYear(
  v: YearView,
  whole: boolean | null,
  width: number,
  p: Palette,
  onAsk: OnAsk,
): NativeElement {
  const look = lookOf(width, p, onAsk);
  const rows: YearMonth[][] = [];
  for (let i = 0; i < v.months.length; i += IN_ROW) rows.push(v.months.slice(i, i + IN_ROW));
  return v_flex()
    .id("log-year")
    .flex_none()
    .gap(SPACE.md)
    .child(
      h_flex()
        .gap(SPACE.md)
        .items_center()
        .child(sectionTitle(v.title, p).flex_1().min_w(0).truncate())
        .when(whole !== null, (el) =>
          el.child(
            button(
              "log-whole",
              whole ? "4 months" : "Whole year",
              "quiet",
              p,
              (cx) => onAsk({ whole: !whole }, cx),
              whole ? "Show the last 4 months" : "Show the whole year",
            ),
          ),
        ),
    )
    .children(
      rows.map((months) =>
        h_flex()
          .items_start()
          .justify_between()
          .children(months.map((m) => month(m, look))),
      ),
    );
}
