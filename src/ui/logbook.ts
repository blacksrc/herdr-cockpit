// The Logbook page: the year, then "Where it went", by project or by
// conversation, and the habit whose change would save the most. What it says
// is worked out in core/logbook-view.ts.

import { div, type Context, type NativeElement } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { hoverText } from "../core/format.ts";
import {
  BY_CHOICES,
  HOW_WEIGHED,
  SPAN_CHOICES,
  type Ask,
  type Go,
  type LogbookModel,
  type LogbookRow,
  type LogbookView,
} from "../core/logbook-view.ts";
import { logSaid } from "../core/spoken.ts";
import { aloud, control } from "./controls.ts";
import { bar, icon, listOf, sectionTitle, segmented, titleText } from "./parts.ts";
import { alpha, type Palette } from "./theme.ts";
import { RADIUS, SIZE, SPACE, TEXT } from "./tokens.ts";
import { renderYear } from "./year.ts";

/** A line's bar takes this much of the page's width; its share ("100%") stands beside it. */
const BAR_SHARE = 0.34;
const LABEL_W = 36;

export interface LogbookActions {
  /** One of the page's switches, or a project on its way in or out. */
  ask(change: Partial<Ask>, cx: Context): void;
  /** A click on a line. */
  go(go: Go, cx: Context): void;
}

/** How far back it looks, or the one day picked in the year: a click lets go of that. */
function spans(v: LogbookView, ask: Ask, p: Palette, a: LogbookActions): NativeElement {
  if (v.day === null) {
    return segmented("log-span", "Look back", SPAN_CHOICES, ask.span, p, (value, cx) => {
      const span = SPAN_CHOICES.find((c) => c.value === value)?.value;
      if (span) a.ask({ span, all: false }, cx);
    });
  }
  const back = SPAN_CHOICES.find((c) => c.value === ask.span)?.label ?? "";
  return control(
    "log-day",
    h_flex()
      .flex_none()
      .h(28)
      .px(SPACE.lg)
      .gap(SPACE.sm)
      .items_center()
      .rounded(RADIUS.md + 1)
      .bg(p.raised)
      .border_1()
      .border_color(p.border)
      .text_size(TEXT.meta + 0.5)
      .font_medium()
      .hover((s) => s.bg(p.hover))
      .tooltip(`Back to "${back}"`)
      .child(v.day)
      .child(icon("close", 11, p.muted)),
    `Only ${v.day}. Back to "${back}"`,
    (cx) => a.ask({ day: null, all: false }, cx),
  );
}

/** "Where it went", or the way back from one project; and when it looks at. */
function head(v: LogbookView, ask: Ask, p: Palette, a: LogbookActions): NativeElement {
  const title =
    v.project === null
      ? sectionTitle("Where it went", p)
          .id("log-title")
          .flex_1()
          .min_w(0)
          .tooltip(hoverText(HOW_WEIGHED))
      : h_flex()
          .flex_1()
          .min_w(0)
          .gap(SPACE.xs)
          .child(
            control(
              "log-back",
              titleText("All projects", p)
                .flex_none()
                .text_color(p.accent)
                .hover((s) => s.opacity(0.8)),
              "Back to all projects",
              (cx) => a.ask({ project: null, all: false }, cx),
            ),
          )
          .child(
            titleText(`› ${v.project}`, p)
              .min_w(0)
              .truncate()
              .child(aloud("title", "heading", v.project)),
          );
  return h_flex()
    .flex_none()
    .gap(SPACE.md)
    .items_center()
    .child(title)
    .child(spans(v, ask, p, a));
}

/** A project's line, or a conversation's with its second one. The last one has no bar: it shows the rest. */
function line(r: LogbookRow, width: number, p: Palette, a: LogbookActions): NativeElement {
  const { go } = r;
  const rest = go?.kind === "all";
  const id = `log-row-${r.id}`;
  const el = h_flex()
    .id(id)
    .flex_none()
    .h(r.note === null ? SIZE.row : SIZE.row2)
    .px(SPACE.md)
    .gap(SPACE.lg)
    .items_center()
    .rounded(RADIUS.lg)
    .tooltip(hoverText(r.tip))
    .child(
      v_flex()
        .flex_1()
        .min_w(0)
        .child(
          div()
            .truncate()
            .text_size(TEXT.body)
            .text_color(rest ? p.muted : p.foreground)
            .child(r.name),
        )
        .when(r.note !== null, (it) =>
          it.child(
            h_flex()
              .gap(SPACE.xs)
              .min_w(0)
              .text_size(TEXT.meta)
              .text_color(p.dim)
              .when(r.note !== "", (note) =>
                note.child(
                  div()
                    .min_w(0)
                    .truncate()
                    .child(r.warn === null ? (r.note ?? "") : `${r.note ?? ""} ·`),
                ),
              )
              .when(r.warn !== null, (note) =>
                note.child(
                  div()
                    .flex_none()
                    .whitespace_nowrap()
                    .text_color(p.warn)
                    .child(r.warn ?? ""),
                ),
              ),
          ),
        ),
    )
    .when(!rest, (it) =>
      it.child(bar(`log-bar-${r.id}`, Math.round(width * BAR_SHARE), 5, r.fraction, p.accent, p)),
    )
    .child(
      div()
        .flex_none()
        .w(LABEL_W)
        .text_right()
        .whitespace_nowrap()
        .text_size(TEXT.body)
        .text_color(rest ? p.muted : p.foreground)
        .child(r.label),
    );
  return go === null
    ? el.child(aloud(id, "list_item", logSaid(r)))
    : control(
        id,
        el.hover((s) => s.bg(p.hover)),
        go.kind === "focus" ? { name: logSaid(r), role: "link" } : logSaid(r),
        (cx) => a.go(go, cx),
      );
}

function rows(
  v: LogbookView,
  width: number,
  p: Palette,
  most: number | null,
  a: LogbookActions,
): NativeElement {
  if (v.rows.length === 0)
    return div()
      .flex_none()
      .text_size(TEXT.body)
      .text_color(p.muted)
      .child(v.empty)
      .child(aloud("empty", "paragraph", v.empty));
  const used = v.rows.filter((r) => r.go?.kind !== "all");
  const rest = v.rows.filter((r) => r.go?.kind === "all");
  const high = used[0]?.note === null ? SIZE.row : SIZE.row2;
  return (
    v_flex()
      .when(most === null, (el) => el.flex_none())
      .when(most !== null, (el) => el.flex_initial().min_h(0))
      // Room around a line's highlight, with its text in line with the page's.
      .mx(-SPACE.md)
      .child(
        listOf(
          "log-rows",
          used.map((r) => line(r, width, p, a)),
          high,
          most,
        ),
      )
      .children(rest.map((r) => line(r, width, p, a)))
  );
}

/** What would save the most, on the fuel saver's ground. */
function advice(tip: { save: string; how: string }, p: Palette): NativeElement {
  return v_flex()
    .id("log-tip")
    .flex_none()
    .gap(2)
    .px(SPACE.lg)
    .py(SPACE.md)
    .rounded(RADIUS.lg)
    .bg(alpha(p.warn, "14"))
    .border_1()
    .border_color(alpha(p.warn, "40"))
    .child(aloud("tip", "paragraph", `${tip.save}. ${tip.how}`))
    .child(div().text_size(TEXT.body).font_medium().text_color(p.warn).child(tip.save))
    .child(div().text_size(TEXT.meta).text_color(p.foreground).whitespace_normal().child(tip.how));
}

/** The Logbook page's body. */
export function renderLogbook(
  m: LogbookModel,
  ask: Ask,
  width: number,
  p: Palette,
  most: number | null,
  a: LogbookActions,
): NativeElement {
  if (m.view === null) {
    const text =
      m.state === "counting"
        ? "Reading the last month of Claude Code's transcripts, once. That can take a few minutes; where your use went shows here when it's done."
        : "There's nothing in it yet. Once Claude Code has answered you, it shows here where your use went.";
    return div()
      .id("log-empty")
      .text_size(TEXT.body)
      .text_color(p.muted)
      .whitespace_normal()
      .child(text)
      .child(aloud("empty", "paragraph", text));
  }
  const v = m.view;
  // In a window the list of rows gives way on a short screen, and all around it.
  const give = (el: NativeElement): NativeElement =>
    most === null ? el.flex_none() : el.flex_initial().min_h(0);
  const went = give(v_flex())
    .gap(SPACE.md)
    .child(head(v, ask, p, a))
    .when(v.choice, (el) =>
      el.child(
        h_flex().child(
          segmented("log-by", "List", BY_CHOICES, ask.by, p, (value, cx) => {
            const by = BY_CHOICES.find((c) => c.value === value)?.value;
            if (by) a.ask({ by, all: false }, cx);
          }),
        ),
      ),
    )
    .child(rows(v, width, p, most, a))
    .when(v.tip !== null, (el) =>
      el.child(
        div()
          .flex_none()
          .pt(SPACE.md)
          .child(advice(v.tip ?? { save: "", how: "" }, p)),
      ),
    );
  return give(v_flex().id("log-body"))
    .gap(20)
    .child(
      renderYear(v.year, v.wider ? ask.whole : null, width, p, (change, cx) =>
        a.ask(change.day === undefined ? change : { ...change, all: false }, cx),
      ),
    )
    .child(went);
}
