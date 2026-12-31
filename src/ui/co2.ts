// The CO₂ page: today's estimate in large, the last two weeks, what it adds up
// to and compares with, and today by agent. Everything it says is worked out
// in core/co2.ts; the sources of its numbers show on hover.

import { div, type NativeElement } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import type { Co2Agent, Co2Model, Co2View, Figure } from "../core/co2.ts";
import { hoverText } from "../core/format.ts";
import { aloud, control } from "./controls.ts";
import { bar, dayBars, listOf, sectionTitle } from "./parts.ts";
import type { Palette } from "./theme.ts";
import { HERO_LIFT, RADIUS, SPACE, TEXT } from "./tokens.ts";

const CHART_H = 64;
const ROW_H = 26;
/** An agent's bar, and its grams beside it ("<0.1 g" is the widest). */
const BAR_W = 150;
const GRAMS_W = 44;

function hero(v: Co2View, p: Palette): NativeElement {
  return h_flex()
    .id("co2-today")
    .flex_none()
    .items_end()
    .gap(SPACE.sm)
    .tooltip(hoverText(v.todayTip))
    .child(aloud("today", "paragraph", `Today: ≈ ${v.today}. ${v.todayTip}`))
    .child(div().text_size(TEXT.hero).font_semibold().child(`≈ ${v.today}`))
    .child(div().pb(HERO_LIFT).text_size(TEXT.meta).text_color(p.muted).child("today"));
}

function days(v: Co2View, width: number, p: Palette): NativeElement {
  const { average } = v;
  return v_flex()
    .id("co2-days")
    .flex_none()
    .gap(SPACE.sm)
    .child(
      h_flex()
        .items_end()
        .justify_between()
        .child(sectionTitle("Last 14 days", p))
        .when(average !== null, (el) =>
          el.child(
            div()
              .id("co2-average")
              .text_size(TEXT.meta)
              .text_color(p.muted)
              .tooltip(hoverText(average?.tip ?? ""))
              .child(average?.text ?? "")
              .child(
                aloud("average", "paragraph", `${average?.text ?? ""}. ${average?.tip ?? ""}`),
              ),
          ),
        ),
    )
    .child(
      dayBars(
        "co2",
        v.bars.map((b) => ({ ...b, fraction: b.grams / v.max })),
        width,
        CHART_H,
        p,
      ),
    );
}

/** Numbers side by side over the page's width, each with its words above or below it. */
function figures(
  id: string,
  list: readonly Figure[],
  wordsFirst: boolean,
  p: Palette,
): NativeElement {
  return h_flex()
    .id(id)
    .flex_none()
    .justify_between()
    .gap(SPACE.md)
    .children(
      list.map((f, i) => {
        const words = div()
          .text_size(TEXT.meta)
          .text_color(p.muted)
          .whitespace_nowrap()
          .child(f.label);
        const value = div().text_size(TEXT.body).font_medium().whitespace_nowrap().child(f.value);
        return v_flex()
          .id(`${id}-${i}`)
          .flex_none()
          .gap(1)
          .tooltip(hoverText(f.tip))
          .children(wordsFirst ? [words, value] : [value, words])
          .child(
            aloud(
              `${id}-${i}`,
              "list_item",
              `${wordsFirst ? `${f.label}: ${f.value}` : `${f.value} ${f.label}`}. ${f.tip}`,
            ),
          );
      }),
    );
}

/** A line of the list; clicking an agent's jumps to it, as on Claude's page. */
function agentLine(a: Co2Agent, p: Palette, focus: (pane: string) => void): NativeElement {
  const { pane } = a;
  const color = pane === null ? p.muted : p.foreground;
  const id = `co2-agent-${a.address ?? "rest"}`;
  const said = `${a.name}: ${a.value}. ${a.tip}`;
  const line = h_flex()
    .id(id)
    .flex_none()
    .h(ROW_H)
    .px(SPACE.md)
    .gap(SPACE.lg)
    .items_center()
    .rounded(RADIUS.lg)
    .tooltip(hoverText(a.tip))
    .child(div().flex_1().min_w(0).truncate().text_size(TEXT.body).text_color(color).child(a.name))
    .child(
      bar(
        `co2-bar-${a.address ?? "rest"}`,
        BAR_W,
        5,
        a.fraction,
        pane === null ? p.dim : p.accent,
        p,
      ),
    )
    .child(
      div()
        .flex_none()
        .w(GRAMS_W)
        .text_right()
        .whitespace_nowrap()
        .text_size(TEXT.body)
        .text_color(color)
        .child(a.value),
    );
  return pane === null
    ? line.child(aloud(id, "list_item", said))
    : control(
        id,
        line.hover((s) => s.bg(p.hover)),
        { name: `${said} Go to it`, role: "link" },
        () => focus(pane),
      );
}

/** Today's agents, up to `most` in sight, with the ones that are closed under them. */
function agents(
  list: readonly Co2Agent[],
  p: Palette,
  most: number | null,
  focus: (pane: string) => void,
): NativeElement {
  const open = list.filter((a) => a.pane !== null);
  const rest = list.filter((a) => a.pane === null);
  return (
    v_flex()
      .id("co2-agents")
      .when(most === null, (el) => el.flex_none())
      .when(most !== null, (el) => el.flex_initial().min_h(0))
      // Room around a line's highlight, with its text in line with the page's.
      .mx(-SPACE.md)
      .child(div().flex_none().px(SPACE.md).pb(SPACE.xs).child(sectionTitle("Agents today", p)))
      .child(
        listOf(
          "co2-agent-rows",
          open.map((a) => agentLine(a, p, focus)),
          ROW_H,
          most,
        ),
      )
      .children(rest.map((a) => agentLine(a, p, focus)))
  );
}

/** The CO₂ page's body. */
export function renderCo2(
  m: Co2Model,
  width: number,
  p: Palette,
  most: number | null,
  focus: (pane: string) => void,
): NativeElement {
  const v = m.view;
  if (v === null) {
    const text =
      m.state === "counting"
        ? "Reading the last month of Claude Code's transcripts, once. That can take a few minutes; your numbers show here when it's done."
        : "There's nothing to count yet. Once Claude Code has answered you, its CO₂ shows here.";
    return div()
      .id("co2-empty")
      .text_size(TEXT.body)
      .text_color(p.muted)
      .whitespace_normal()
      .child(text)
      .child(aloud("empty", "paragraph", text));
  }
  return v_flex()
    .id("co2-body")
    .when(most === null, (el) => el.flex_none())
    .when(most !== null, (el) => el.flex_initial().min_h(0))
    .gap(20)
    .child(hero(v, p))
    .child(days(v, width, p))
    .child(figures("co2-totals", v.totals, true, p))
    .when(v.comparisons.length > 0, (el) =>
      el.child(
        v_flex()
          .flex_none()
          .gap(SPACE.sm)
          .child(sectionTitle("Today is about the same as", p))
          .child(figures("co2-same", v.comparisons, false, p)),
      ),
    )
    .when(v.agents.length > 0, (el) => el.child(agents(v.agents, p, most, focus)))
    .child(
      div()
        .id("co2-note")
        .flex_none()
        .pt(SPACE.lg)
        .border_t(1)
        .border_color(p.border)
        .text_size(TEXT.meta)
        .text_color(p.dim)
        .whitespace_normal()
        .child(v.note)
        .child(aloud("note", "paragraph", v.note)),
    );
}
