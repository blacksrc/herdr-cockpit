// The panel: every instrument at full size, in a small window above the strip
// (or a dialog from the palette). A header bar, a body, and the warning lights
// in a footer. Each section can be switched off in Settings, and the panel is
// only as tall as what it shows.

import { div, type Color, type Context, type NativeElement } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import type { Choice, CockpitConfig } from "../core/config.ts";
import { formatDuration, formatTokens } from "../core/format.ts";
import { MAX_ROWS } from "../core/place.ts";
import type {
  AgentRow,
  AgentStatus,
  DailyChart,
  FuelModel,
  HeaderTarget,
  Level,
  Light,
  LightAction,
  Model,
  SaverModel,
} from "../core/model.ts";
import {
  bar,
  button,
  control,
  glideChart,
  icon,
  iconButton,
  lightPill,
  menu,
  mono,
  sectionTitle,
  segmented,
  tape,
  tapeTicks,
  type MenuItem,
} from "./parts.ts";
import type { DatesView } from "../core/dates.ts";
import { renderDates, type DatesActions } from "./dates.ts";
import { renderNetwork, type NetworkActions, type NetworkInfo } from "./network.ts";
import { alpha, levelColor, MONO, type Palette } from "./theme.ts";
import { baselineLift, RADIUS, SIZE, SPACE, TEXT } from "./tokens.ts";

/**
 * The height an open dropdown needs from the panel's top, so a short panel
 * grows for it rather than cutting it off (six choices, a title and a note).
 */
const MENU_ROOM = 300;

/** The readout's small words on the big number's baseline. */
const HERO_LIFT = baselineLift(TEXT.hero, TEXT.meta);

const CHART_HEIGHT = 64;
/** The note toast's height. */
const NOTE_HEIGHT = 30;

export type MenuKind = "model" | "effort";
/** The panel's tabs: Claude's instruments, the network tool, and the calendars' dates. */
export type PanelTab = "claude" | "network" | "dates";
/** What the chart under the fuel gauges shows: a limit's glide path, or daily use. */
export type GlideSpan = "fiveHour" | "sevenDay" | "days";

export interface PanelActions {
  settings(cx: Context): void;
  tab(tab: PanelTab, cx: Context): void;
  /** The chart's switch: the 5-hour limit, the weekly one, or daily use. */
  glideSpan(span: GlideSpan, cx: Context): void;
  /** The fuel saver's ×: hides it until that limit resets. */
  hideSaver(key: string, cx: Context): void;
  /** The Network tab's ↻: check again now. */
  refresh(cx: Context): void;
  /** Null when the panel isn't a window (a dialog closes with Esc). */
  close: (() => void) | null;
  focusAgent(pane: string): void;
  /** Opens a dropdown, or closes the open one (null). */
  toggleMenu(kind: MenuKind | null, cx: Context): void;
  /** Types /model or /effort into the header's agent. */
  pick(kind: MenuKind, value: string, target: HeaderTarget, cx: Context): void;
  /** What a lit warning light does when clicked. */
  act(action: LightAction): void;
  /** The setup card's buttons. */
  addToStatusBar(cx: Context): void;
  connect(cx: Context): void;
  hideSetup(cx: Context): void;
}

export interface SetupState {
  /** Cockpit's strip is in the layout showing now. */
  placed: boolean;
  /** What the last Add did, or why it couldn't. */
  note: { text: string; ok: boolean } | null;
  busy: boolean;
}

export interface PanelState {
  width: number;
  /** The tallest the panel may be on this screen; beyond it, the agent list gives way. */
  maxHeight: number;
  menu: MenuKind | null;
  /** Under the header for a few seconds: what was typed into an agent, or why it couldn't be. */
  note: { text: string; error: boolean } | null;
  /** The setup card, while there's something left to set up; null hides it. */
  setup: SetupState | null;
  tab: PanelTab;
  /** What the chart shows, when there's more than one to pick from. */
  glideSpan: GlideSpan;
  /** The fuel saver hidden with its ×, by its key, until that limit resets. */
  hiddenSaver: string | null;
  /** A Cockpit update waits for a click, or failed: a dot on the Settings icon. */
  updateWaiting: boolean;
  /** The Network tab's facts and controls, and when it last checked; null on the other tabs. */
  network: { info: NetworkInfo; actions: NetworkActions; checked: string | null } | null;
  /** The Dates tab's view and controls; null on the other tabs. */
  dates: { view: DatesView; actions: DatesActions } | null;
}

/** Claude Code's model aliases: each picks that family's latest model. */
const MODELS: ReadonlyArray<readonly [string, string]> = [
  ["fable", "Fable"],
  ["opus", "Opus"],
  ["sonnet", "Sonnet"],
  ["haiku", "Haiku"],
];
const EFFORTS = ["auto", "low", "medium", "high", "xhigh", "max"] as const;

/** About how wide a run of text is, for placing a dropdown under it. */
function textWidth(text: string, size: number, em = 0.56): number {
  return Math.ceil(text.length * size * em);
}

function levelText(p: Palette, level: Level): Color {
  return level === "ok" ? p.muted : level === "idle" ? p.dim : levelColor(p, level);
}

// ---- header ------------------------------------------------------------------

/** A word in the header that opens a dropdown, on the title's baseline. */
function chip(
  id: string,
  text: string,
  open: boolean,
  tip: string,
  p: Palette,
  onClick: (cx: Context) => void,
): NativeElement {
  return control(
    h_flex()
      .id(id)
      .flex_none()
      .px(5)
      .py(2)
      .gap(3)
      .items_center()
      .rounded(RADIUS.sm)
      .text_size(TEXT.meta)
      .text_color(open ? p.foreground : p.muted)
      .when(open, (el) => el.bg(p.selected))
      .hover((s) => s.bg(p.hover).text_color(p.foreground))
      .tooltip(tip)
      .child(text)
      .child(
        div()
          .text_size(TEXT.micro - 2)
          .text_color(p.dim)
          .child("▼"),
      ),
    onClick,
  );
}

interface HeaderLayout {
  modelLeft: number;
  effortLeft: number;
}

const TABS: readonly Choice[] = [
  { value: "claude", label: "Claude" },
  { value: "network", label: "Network" },
  { value: "dates", label: "Dates" },
];

/** About how wide the tabs are: their labels, padding and the gaps between. */
function tabsWidth(): number {
  const labels = TABS.reduce(
    (w, t) => w + textWidth(t.label, TEXT.meta + 0.5) + 2 * (SPACE.md + 1),
    0,
  );
  return labels + 2 * (TABS.length - 1) + 2 * 2 + 2;
}

function header(
  m: Model,
  p: Palette,
  state: PanelState,
  a: PanelActions,
): { el: NativeElement; layout: HeaderLayout } {
  const claude = state.tab === "claude";
  const t = m.header.target;
  const modelText = m.header.model;
  const effortText = m.header.effort ? `effort ${m.header.effort}` : null;
  const who = t ? t.name : "";
  const modelLeft = SIZE.pad + SIZE.icon + SPACE.md + tabsWidth() + SPACE.md;
  const effortLeft =
    modelLeft + (modelText ? textWidth(modelText, TEXT.meta) + 10 + 3 + 6 + SPACE.xs : 0);

  let group = h_flex()
    .flex_1()
    .min_w(0)
    .items_center()
    .gap(SPACE.md)
    .child(
      segmented("panel-tabs", TABS, state.tab, p, (v, cx) =>
        a.tab(v === "network" ? "network" : v === "dates" ? "dates" : "claude", cx),
      ),
    );
  const small = (text: string) =>
    div().min_w(0).truncate().text_size(TEXT.meta).text_color(p.muted).child(text);

  const chips = claude && t !== null && (modelText !== null || effortText !== null);
  if (chips) {
    group = group.child(
      h_flex()
        .flex_none()
        .items_center()
        .gap(SPACE.xs)
        .when(modelText !== null, (el) =>
          el.child(
            chip(
              "header-model",
              modelText ?? "",
              state.menu === "model",
              `${who}'s model: click to change it`,
              p,
              (cx) => a.toggleMenu(state.menu === "model" ? null : "model", cx),
            ),
          ),
        )
        .when(effortText !== null, (el) =>
          el.child(
            chip(
              "header-effort",
              effortText ?? "",
              state.menu === "effort",
              `${who}'s effort: click to change it`,
              p,
              (cx) => a.toggleMenu(state.menu === "effort" ? null : "effort", cx),
            ),
          ),
        ),
    );
  } else if (claude) {
    const sub = [modelText, effortText].filter(Boolean).join(" · ");
    if (sub !== "") group = group.child(small(sub));
  }
  group = group.child(div().flex_1());
  // Beside the tabs and the dropdowns there's no room for when it updated.
  const aside = claude
    ? m.header.updated === null || chips
      ? null
      : `updated ${m.header.updated}`
    : state.tab === "network"
      ? (state.network?.checked ?? null)
      : (state.dates?.view.today ?? null);
  if (aside !== null) {
    group = group.child(
      div().min_w(0).truncate().text_size(TEXT.meta).text_color(p.dim).child(aside),
    );
  }

  const headerBar = h_flex()
    .id("panel-header")
    .flex_none()
    .h(SIZE.header)
    .pl(SIZE.pad)
    .pr(SPACE.md + 2)
    .gap(SPACE.md)
    .items_center()
    .border_b(1)
    .border_color(p.border)
    .child(icon("gauge", SIZE.icon, p.foreground))
    .child(group)
    .child(
      h_flex()
        .flex_none()
        .gap(2)
        .when(state.tab === "network", (el) =>
          el.child(iconButton("net-refresh", "refresh", "Check again", p, (cx) => a.refresh(cx))),
        )
        .child(
          iconButton(
            "open-settings",
            "sliders",
            state.updateWaiting ? "Settings: a Cockpit update is waiting" : "Settings",
            p,
            (cx) => a.settings(cx),
            state.updateWaiting ? p.warn : null,
          ),
        )
        .when(a.close !== null, (el) =>
          el.child(iconButton("close-panel", "close", "Close", p, () => a.close?.())),
        ),
    );
  return { el: headerBar, layout: { modelLeft, effortLeft } };
}

/** The open dropdown, under its word in the header. */
function headerMenu(
  kind: MenuKind,
  t: HeaderTarget,
  layout: HeaderLayout,
  width: number,
  p: Palette,
  a: PanelActions,
): NativeElement {
  const items: MenuItem[] =
    kind === "model"
      ? MODELS.map(([value, label]) => ({ value, label, checked: t.modelKey === value }))
      : EFFORTS.map((value) => ({ value, label: value, checked: t.effort === value }));
  const blocked: AgentStatus = "blocked";
  const disabled =
    t.status === blocked
      ? `${t.name} is waiting for you. Answer it first: Enter there would answer its question.`
      : null;
  const left = Math.max(
    SPACE.md,
    Math.min(
      width - SIZE.menuWidth - SPACE.md,
      kind === "model" ? layout.modelLeft : layout.effortLeft,
    ),
  );
  return div()
    .absolute()
    .top(SIZE.header - 4)
    .left(left)
    .child(
      menu(
        `menu-${kind}`,
        kind === "model" ? `Model for ${t.name}` : `Effort for ${t.name}`,
        items,
        `Types /${kind} <choice> into ${t.name}, as if you had. It takes effect from its next reply.`,
        disabled,
        p,
        (value, cx) => a.pick(kind, value, t, cx),
      ),
    );
}

// ---- setup -------------------------------------------------------------------

function setupStep(
  id: string,
  done: boolean,
  doneText: string,
  title: string,
  hint: string,
  action: NativeElement,
  p: Palette,
): NativeElement {
  return h_flex()
    .id(id)
    .gap(SPACE.md)
    .items_center()
    .child(
      div()
        .size(16)
        .flex_none()
        .rounded(8)
        .text_size(TEXT.micro)
        .text_center()
        .when(done, (el) => el.bg(alpha(p.ok, "33")).text_color(p.ok).child("✓"))
        .when(!done, (el) => el.border_1().border_color(p.input)),
    )
    .child(
      v_flex()
        .flex_1()
        .min_w(0)
        .gap(1)
        .child(
          div()
            .text_size(TEXT.body)
            .text_color(done ? p.muted : p.foreground)
            .child(title),
        )
        .child(
          div()
            .text_size(TEXT.meta)
            .text_color(p.dim)
            .whitespace_normal()
            .child(done ? doneText : hint),
        ),
    )
    .when(!done, (el) => el.child(action));
}

function setupCard(m: Model, s: SetupState, p: Palette, a: PanelActions): NativeElement {
  const connected = m.connected === true;
  return v_flex()
    .id("panel-setup")
    .gap(SPACE.md)
    .p(SPACE.lg)
    .rounded(RADIUS.lg)
    .bg(p.raised)
    .child(
      h_flex()
        .items_center()
        .child(div().flex_1().text_size(TEXT.body).font_medium().child("Set up Cockpit"))
        .child(
          iconButton(
            "hide-setup",
            "close",
            "Hide this card (Settings → Panel → Setup card)",
            p,
            (cx) => a.hideSetup(cx),
          ),
        ),
    )
    .child(
      setupStep(
        "setup-strip",
        s.placed,
        "In your status bar.",
        "Put Cockpit in your status bar",
        "At its right end, next to Herdr's own. On one of Herdr's layouts, in a copy of it.",
        button("setup-add", s.busy ? "Adding…" : "Add", "solid", p, (cx) => {
          if (!s.busy) a.addToStatusBar(cx);
        }),
        p,
      ),
    )
    .child(
      setupStep(
        "setup-connect",
        connected,
        "Claude Code reports to Cockpit.",
        "Connect Claude Code",
        "So Cockpit sees your limits and context. It shows the change to settings.json first.",
        button("setup-connect-button", "Connect…", s.placed ? "solid" : "quiet", p, (cx) =>
          a.connect(cx),
        ),
        p,
      ),
    )
    .when(s.note !== null, (el) =>
      el.child(
        div()
          .text_size(TEXT.meta)
          .text_color(s.note?.ok ? p.muted : p.crit)
          .whitespace_normal()
          .child(s.note?.text ?? ""),
      ),
    );
}

// ---- speed, range, fuel, glide -------------------------------------------------

function rangeRow(m: Model, p: Palette): NativeElement | null {
  if (!m.range) return null;
  return div()
    .id("panel-range")
    .text_size(TEXT.meta)
    .text_color(levelText(p, m.range.level))
    .tooltip(
      "Range: how long what's left of the 5-hour limit lasts at your current speed. Amber when that's before the reset, red under 30 minutes.",
    )
    .child(m.range.text);
}

function speed(m: Model, cfg: CockpitConfig, p: Palette, width: number): NativeElement {
  const t = m.tape;
  const color = t.level === "crit" ? p.crit : t.level === "warn" ? p.warn : p.foreground;
  const note =
    t.perMin === null
      ? div().text_color(p.dim).child("waiting for transcripts")
      : t.limitLabel
        ? div()
            .text_color(p.crit)
            .tooltip(
              "The speed that would use exactly what's left of the 5-hour limit by its reset.",
            )
            .child(`speed limit ≈ ${t.limitLabel}`)
        : t.learning
          ? div()
              .text_color(p.dim)
              .tooltip(
                "It shows once the transcripts are read back to the start of the 5-hour window.",
              )
              .child("learning the speed limit")
          : null;
  const range = cfg.panel.range ? rangeRow(m, p) : null;
  return v_flex()
    .id("panel-speed")
    .gap(SPACE.md)
    .child(
      h_flex()
        .items_end()
        .gap(SPACE.sm)
        .child(div().text_size(TEXT.hero).font_semibold().text_color(color).child(t.label))
        .child(
          div()
            .pb(HERO_LIFT)
            .text_size(TEXT.meta)
            .text_color(p.muted)
            .when(t.unitPending, (el) =>
              el.tooltip(
                "The speed shows as a share of the 5-hour limit once the speed limit is learned.",
              ),
            )
            .child(t.unit),
        )
        .child(div().flex_1())
        .when(note !== null, (el) =>
          el.child((note ?? div()).flex_none().pb(HERO_LIFT).text_size(TEXT.meta)),
        ),
    )
    .child(
      v_flex()
        .gap(SPACE.xs)
        .child(
          tape({
            id: "panel-tape",
            width,
            height: 10,
            fraction: t.fraction,
            limitFraction: t.limitFraction,
            level: t.level,
            p,
          }),
        )
        .child(tapeTicks("panel-ticks", width, t.ticks, p)),
    )
    .when(range !== null, (el) => el.child(range ?? div()));
}

function fuelColumn(f: FuelModel, p: Palette, width: number): NativeElement {
  const color = levelColor(p, f.level);
  return v_flex()
    .id(`panel-${f.id}`)
    .flex_1()
    .min_w(0)
    .gap(SPACE.sm)
    .child(
      h_flex()
        .items_end()
        .justify_between()
        .child(div().text_size(TEXT.body).font_medium().child(f.title))
        .child(mono(f.value, TEXT.body, color)),
    )
    .child(bar(`panel-${f.id}-bar`, width, 6, f.fraction, color, p))
    .child(
      v_flex()
        .gap(2)
        .child(
          div()
            .text_size(TEXT.meta)
            .text_color(p.muted)
            .truncate()
            .child(f.reset ?? ""),
        )
        .when(f.note !== null, (el) =>
          el.child(
            div()
              .text_size(TEXT.meta)
              .text_color(f.noteLevel === "idle" ? p.dim : levelColor(p, f.noteLevel))
              .truncate()
              .child(f.note ?? ""),
          ),
        ),
    );
}

function fuel(m: Model, p: Palette, width: number, a: PanelActions): NativeElement {
  const cols = [m.fiveHour, m.sevenDay].filter((f): f is FuelModel => f !== null);
  if (cols.length > 0) {
    const gap = SPACE.xl;
    const colWidth = Math.floor((width - gap * (cols.length - 1)) / cols.length);
    return h_flex()
      .id("panel-fuel")
      .items_start()
      .gap(gap)
      .children(cols.map((f) => fuelColumn(f, p, colWidth)));
  }
  if (m.connected === false) {
    return h_flex()
      .id("panel-fuel")
      .gap(SPACE.lg)
      .items_center()
      .p(SPACE.lg)
      .rounded(RADIUS.lg)
      .bg(p.raised)
      .child(icon("plug", SIZE.icon, p.accent))
      .child(
        div()
          .flex_1()
          .min_w(0)
          .text_size(TEXT.meta)
          .text_color(p.muted)
          .whitespace_normal()
          .child("Your 5-hour and 7-day limits come from Claude Code's status line."),
      )
      .child(button("panel-connect", "Connect…", "solid", p, (cx) => a.settings(cx)));
  }
  return div()
    .id("panel-fuel")
    .text_size(TEXT.meta)
    .text_color(p.dim)
    .child(
      m.connected === null
        ? "Looking for Claude Code…"
        : "Your limits show after Claude Code's next reply (Pro, Max and Ultra plans).",
    );
}

/** The chart's choices, picked with the switch beside its title. */
const SPANS: readonly Choice[] = [
  { value: "fiveHour", label: "5-hour" },
  { value: "sevenDay", label: "Weekly" },
  { value: "days", label: "14 days" },
];

/** A lone choice, named where the switch would be. */
const SPAN_NAMES: Record<GlideSpan, string> = {
  fiveHour: "5-hour",
  sevenDay: "weekly",
  days: "14 days",
};

/** Room for either title ("Glide path", "Daily use"), so the switch beside it stays put. */
const TITLE_W = 62;
/** Between the daily chart's bars. */
const BAR_GAP = 4;

/** A weekly chart's day this narrow (px) goes without its name. */
const DAY_LABEL_MIN = 26;

/**
 * The fuel saver: while a limit runs dry before its reset, one step down for
 * the agent using the most. Each button types into it, as the header's menus do.
 */
function saverRow(s: SaverModel, p: Palette, a: PanelActions): NativeElement {
  const { model, effort, target } = s;
  return h_flex()
    .id("panel-saver")
    .items_center()
    .gap(SPACE.md)
    .pl(SPACE.lg)
    .pr(SPACE.sm)
    .py(SPACE.sm)
    .rounded(RADIUS.lg)
    .bg(alpha(p.warn, "14"))
    .border_1()
    .border_color(alpha(p.warn, "40"))
    .child(
      h_flex()
        .id("saver-why")
        .flex_1()
        .min_w(0)
        .gap(SPACE.sm)
        .text_size(TEXT.meta)
        .tooltip(s.why)
        .child(div().flex_none().text_color(p.warn).child("Make it last:"))
        .child(div().min_w(0).truncate().text_color(p.foreground).child(target.name)),
    )
    .when(model !== null, (el) =>
      el.child(
        button("saver-model", model?.label ?? "", "quiet", p, (cx) =>
          a.pick("model", model?.value ?? "", target, cx),
        ).tooltip(
          `Types /model ${model?.value ?? ""} into ${target.name}. ${model?.label ?? ""} costs less per token than ${model?.from ?? ""}, so your limit lasts longer. A new model starts its own prompt cache, so its next reply re-reads the whole context once.`,
        ),
      ),
    )
    .when(effort !== null, (el) =>
      el.child(
        button("saver-effort", `Effort ${effort?.value ?? ""}`, "quiet", p, (cx) =>
          a.pick("effort", effort?.value ?? "", target, cx),
        ).tooltip(
          `Types /effort ${effort?.value ?? ""} into ${target.name} (now ${effort?.from ?? ""}): less thinking in each reply, so fewer tokens. Its next reply may re-read the whole context once.`,
        ),
      ),
    )
    .child(
      iconButton("saver-hide", "close", `Hide until the ${s.limit} limit resets`, p, (cx) =>
        a.hideSaver(s.key, cx),
      ),
    );
}

/** The chart's title row: the title, the switch (or the lone choice's name), and its mark on the right. */
function spanHead(
  title: string,
  spans: readonly Choice[],
  span: GlideSpan,
  p: Palette,
  a: PanelActions,
  after: NativeElement | null,
  mark: NativeElement,
): NativeElement {
  const many = spans.length > 1;
  return h_flex()
    .when(many, (el) => el.items_center())
    .when(!many, (el) => el.items_end())
    .justify_between()
    .gap(SPACE.sm)
    .child(
      // Only the note after the switch gives way when the row runs short.
      h_flex()
        .flex_1()
        .min_w(0)
        .when(many, (el) => el.items_center())
        .when(!many, (el) => el.items_end())
        .gap(SPACE.sm)
        .child(
          div()
            .flex_none()
            .when(many, (el) => el.min_w(TITLE_W))
            .child(sectionTitle(title, p)),
        )
        .when(many, (el) =>
          el.child(
            segmented("glide-span", spans, span, p, (v, cx) =>
              a.glideSpan(v === "sevenDay" || v === "days" ? v : "fiveHour", cx),
            ),
          ),
        )
        .when(!many, (el) =>
          el.child(
            div().flex_none().text_size(TEXT.meta).text_color(p.dim).child(SPAN_NAMES[span]),
          ),
        )
        .when(after !== null, (el) => el.child(after ?? div())),
    )
    .child(mark);
}

/** Daily use: a bar a day for the last two weeks, today's brightest, each day's numbers on hover. */
function daily(
  d: DailyChart,
  p: Palette,
  width: number,
  spans: readonly Choice[],
  a: PanelActions,
): NativeElement {
  const n = Math.max(1, d.bars.length);
  const barW = Math.max(2, Math.floor((width - BAR_GAP * (n - 1)) / n));
  // What's left over, split either side.
  const pad = Math.max(0, Math.floor((width - n * barW - (n - 1) * BAR_GAP) / 2));
  return v_flex()
    .id("panel-glide")
    .gap(SPACE.sm)
    .child(
      spanHead(
        "Daily use",
        spans,
        "days",
        p,
        a,
        null,
        div()
          .id("daily-mark")
          .flex_none()
          .text_size(TEXT.meta)
          .text_color(p.muted)
          .tooltip(d.detail)
          .child(d.label),
      ),
    )
    .child(
      h_flex()
        .id("daily-chart")
        .w(width)
        .h(CHART_HEIGHT)
        .pl(pad)
        .items_end()
        .gap(BAR_GAP)
        .children(
          d.bars.map((b, i) =>
            v_flex()
              .id(`daily-bar-${i}`)
              .flex_none()
              .w(barW)
              .h(CHART_HEIGHT)
              .justify_end()
              .tooltip(b.tip)
              .child(
                div()
                  .w(barW)
                  .h(b.tokens > 0 ? Math.max(2, Math.round((b.tokens / d.max) * CHART_HEIGHT)) : 1)
                  .rounded_t(2)
                  .bg(b.today ? p.accent : b.tokens > 0 ? alpha(p.accent, "73") : p.border),
              ),
          ),
        ),
    )
    .child(
      // Each day's date under its bar, today's brighter.
      h_flex()
        .w(width)
        .h(14)
        .pl(pad)
        .gap(BAR_GAP)
        .text_size(TEXT.micro)
        .text_color(p.dim)
        .children(
          d.bars.map((b) =>
            div()
              .flex_none()
              .w(barW)
              .text_center()
              .when(b.today, (el) => el.text_color(p.foreground).font_medium())
              .child(b.label),
          ),
        ),
    );
}

function glide(
  m: Model,
  p: Palette,
  width: number,
  pick: GlideSpan,
  a: PanelActions,
  cfg: CockpitConfig,
): NativeElement | null {
  // The choices there's something to show for; the one picked, or the first.
  const has = (v: Choice["value"]): boolean =>
    v === "days"
      ? m.daily !== null
      : cfg.panel.glide && (v === "sevenDay" ? m.weekGlide : m.glide) !== null;
  const spans = SPANS.filter((s) => has(s.value));
  const picked = (spans.find((s) => s.value === pick) ?? spans[0])?.value;
  if (picked === undefined) return null;
  if (picked === "days") return m.daily ? daily(m.daily, p, width, spans, a) : null;
  const g = picked === "sevenDay" ? m.weekGlide : m.glide;
  if (!g) return null;
  const weekly = g.span === "sevenDay";
  const gl = g.glide;
  const color =
    gl.level === "warn" || gl.level === "crit"
      ? levelColor(p, gl.level)
      : gl.level === "ok"
        ? p.ok
        : p.accent;
  const span = Math.max(1, g.resetsAt - g.opened);
  const xOf = (t: number) => Math.round(((t - g.opened) / span) * width);
  const nowX = xOf(g.now);
  // "now" under the dot, unless it would crowd the times at either end.
  const showNow = nowX > 56 && nowX < width - 56;
  const explain = weekly
    ? [
        `The weekly glide path runs straight from nothing used when the week opens (${g.openedLabel}) to everything used at its reset (${g.resetLabel}). Above it you burn too fast to last the week; below it you have fuel to spare. The dashed line ahead is where the average pace since the week opened takes you.`,
        g.curveNote,
      ]
        .filter(Boolean)
        .join(" ")
    : "The glide path runs straight from nothing used when the window opens to everything used at its reset. Above it you burn too fast to last; below it you have fuel to spare.";
  const days = g.days ?? [];
  return v_flex()
    .id("panel-glide")
    .gap(SPACE.sm)
    .child(
      spanHead(
        "Glide path",
        spans,
        g.span,
        p,
        a,
        // Against your usual window, the faint line.
        g.usual === null
          ? null
          : div()
              .id("glide-usual")
              .min_w(0)
              .truncate()
              .text_size(TEXT.meta)
              .text_color(p.muted)
              .tooltip(g.usual.detail)
              .child(`· ${g.usual.text}`),
        div()
          .id("glide-mark")
          .flex_none()
          .text_size(TEXT.meta)
          .text_color(gl.level === "idle" ? p.muted : color)
          .tooltip(explain)
          .child(gl.label),
      ),
    )
    .child(
      glideChart({
        id: weekly ? "glide-chart-week" : "glide-chart",
        width,
        height: CHART_HEIGHT,
        opened: g.opened,
        resetsAt: g.resetsAt,
        now: g.now,
        usedPct: g.usedPct,
        curve: g.curve,
        projection: g.projection,
        ghost: g.ghost,
        days: days.slice(1).map((d) => d.from),
        color,
        ahead: g.projectionLevel === "crit" ? p.crit : p.muted,
        p,
      }),
    )
    .child(
      weekly
        ? // The days of the week under their columns, today's brighter.
          div()
            .relative()
            .w(width)
            .h(14)
            .text_size(TEXT.micro)
            .text_color(p.dim)
            .children(
              days
                .filter((d) => xOf(d.to) - xOf(d.from) >= DAY_LABEL_MIN)
                .map((d) =>
                  div()
                    .absolute()
                    .top(0)
                    .left(xOf(d.from))
                    .w(xOf(d.to) - xOf(d.from))
                    .text_center()
                    .when(d.today, (el) => el.text_color(p.foreground).font_medium())
                    .child(d.label),
                ),
            )
        : div()
            .relative()
            .w(width)
            .h(14)
            .text_size(TEXT.micro)
            .text_color(p.dim)
            .child(div().absolute().left(0).top(0).child(g.openedLabel))
            .when(showNow, (el) =>
              el.child(
                div()
                  .absolute()
                  .left(nowX - 30)
                  .w(60)
                  .top(0)
                  .text_center()
                  .child("now"),
              ),
            )
            .child(div().absolute().right(0).top(0).child(g.resetLabel)),
    );
}

// ---- agents ------------------------------------------------------------------

const CTX_BAR = 48;
const PCT_W = 34;
const SHARE_W = 52;

interface Column {
  key: string;
  head: string;
  tip: string;
  width: number;
  cell(r: AgentRow): NativeElement;
}

function count(n: number): string {
  return n < 1000 ? String(Math.round(n)) : formatTokens(n);
}

/** A right-aligned cell `w` wide. */
function right(w: number): NativeElement {
  return div().w(w).flex_none().text_right().text_size(TEXT.meta);
}

function columns(cfg: CockpitConfig, p: Palette): Column[] {
  const c = cfg.agents;
  const out: Column[] = [];
  if (c.context) {
    out.push({
      key: "context",
      head: "context",
      tip: "How full each agent's context window is.",
      width: CTX_BAR + SPACE.md + PCT_W,
      cell: (r) => {
        const color =
          r.ctxLevel === "idle"
            ? p.dim
            : r.ctxLevel === "ok"
              ? p.accent
              : levelColor(p, r.ctxLevel);
        return h_flex()
          .flex_none()
          .gap(SPACE.md)
          .items_center()
          .child(bar(`agent-${r.address}-ctx`, CTX_BAR, 4, (r.ctxPct ?? 0) / 100, color, p))
          .child(
            right(PCT_W)
              .font_family(MONO)
              .text_color(r.ctxLevel === "ok" || r.ctxLevel === "idle" ? p.muted : color)
              .child(r.ctxPct === null ? "–" : `${Math.round(r.ctxPct)}%`),
          );
      },
    });
  }
  if (c.speed) {
    out.push({
      key: "speed",
      head: "speed",
      tip: "Each agent's own tokens per minute.",
      width: 46,
      cell: (r) =>
        right(46)
          .font_family(MONO)
          .text_color(r.speedPerMin !== null && r.speedPerMin >= 1 ? p.foreground : p.dim)
          .child(r.speedPerMin === null ? "–" : count(r.speedPerMin)),
    });
  }
  if (c.share) {
    out.push({
      key: "share",
      head: "5h share",
      tip: "Each agent's share of the tokens used in this 5-hour window so far. Closed sessions and Claude Code outside Herdr count in the total but have no row.",
      width: SHARE_W,
      cell: (r) =>
        right(SHARE_W)
          .id(`agent-${r.address}-share`)
          .font_family(MONO)
          .text_color(r.shareTop ? p.foreground : r.share === null ? p.dim : p.muted)
          .when(r.shareDetail !== null, (el) => el.tooltip(r.shareDetail ?? ""))
          .child(r.shareLabel),
    });
  }
  if (c.cost) {
    out.push({
      key: "cost",
      head: "cost",
      tip: "What each session would cost at API prices (Claude Code's estimate).",
      width: 52,
      cell: (r) =>
        right(52)
          .font_family(MONO)
          .text_color(p.muted)
          .child(
            r.costUsd === null
              ? "–"
              : r.costUsd < 100
                ? `$${r.costUsd.toFixed(2)}`
                : `$${Math.round(r.costUsd)}`,
          ),
    });
  }
  if (c.lines) {
    out.push({
      key: "lines",
      head: "lines",
      tip: "Lines each session added and removed.",
      width: 80,
      cell: (r) =>
        r.linesAdded === null && r.linesRemoved === null
          ? right(80).text_color(p.dim).child("–")
          : h_flex()
              .w(80)
              .flex_none()
              .justify_end()
              .gap(4)
              .font_family(MONO)
              .text_size(TEXT.meta)
              .child(
                div()
                  .text_color(p.ok)
                  .child(`+${count(r.linesAdded ?? 0)}`),
              )
              .child(
                div()
                  .text_color(p.crit)
                  .child(`−${count(r.linesRemoved ?? 0)}`),
              ),
    });
  }
  if (c.time) {
    out.push({
      key: "time",
      head: "time",
      tip: "How long Claude has spent generating in each session.",
      width: 44,
      cell: (r) =>
        right(44)
          .font_family(MONO)
          .text_color(p.muted)
          .child(r.apiMs === null ? "–" : formatDuration(r.apiMs / 1000)),
    });
  }
  if (c.cache) {
    out.push({
      key: "cache",
      head: "cache",
      tip: "How long each agent's prompt cache stays warm.",
      width: 74,
      cell: (r) => {
        const text = r.cache ?? (r.reporting ? "" : "not reporting");
        return right(74)
          .truncate()
          .text_color(r.cacheLevel === "warn" ? p.warn : p.dim)
          .child(text);
      },
    });
  }
  return out;
}

function statusDot(status: AgentStatus, p: Palette): NativeElement {
  const dot = div().size(7).flex_none().rounded(4);
  if (status === "idle") return dot.border(1.5).border_color(p.idle);
  if (status === "working") {
    return dot.bg(p.working).loop("opacity", { from: 0.45, to: 1, period: 1400 });
  }
  return dot.bg(status === "blocked" ? p.crit : p.done);
}

function agentRow(
  r: AgentRow,
  cols: readonly Column[],
  connected: boolean,
  p: Palette,
  a: PanelActions,
): NativeElement {
  const quiet = r.status === "idle" && !r.focused;
  const doing = r.doing;
  const name = div()
    .min_w(0)
    .truncate()
    .text_size(TEXT.body)
    .text_color(quiet ? p.muted : p.foreground)
    .child(r.name);
  const tip = [
    r.space,
    r.name,
    r.model,
    r.hold ? `stopped at the ${r.hold.limit} limit: ${r.hold.label}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return control(
    h_flex()
      .id(`agent-${r.address}`)
      .flex_none()
      .h(doing ? SIZE.row2 : SIZE.row)
      .px(SPACE.md)
      .gap(SPACE.md)
      .items_center()
      .rounded(RADIUS.lg)
      .when(r.focused, (el) => el.bg(p.selected))
      .hover((s) => s.bg(p.hover))
      .tooltip(connected || r.reporting ? tip : `${tip} · not reporting yet`)
      .child(statusDot(r.status, p))
      .child(
        doing
          ? // Its name, and under it what it's doing (or the stop at a limit).
            v_flex()
              .flex_1()
              .min_w(0)
              .child(name)
              .child(
                div()
                  .min_w(0)
                  .truncate()
                  .text_size(TEXT.meta)
                  .text_color(doing.level === "idle" ? p.muted : levelColor(p, doing.level))
                  .child(doing.text),
              )
          : name.flex_1(),
      )
      // Without the second line, a stop at a usage limit says when it goes on here.
      .when(!doing && r.hold !== null, (el) =>
        el.child(
          div()
            .flex_none()
            .text_size(TEXT.meta)
            .text_color(p.warn)
            .child(r.hold?.label ?? ""),
        ),
      )
      .children(cols.map((c) => c.cell(r))),
    () => a.focusAgent(r.pane),
  );
}

function agents(m: Model, cfg: CockpitConfig, p: Palette, a: PanelActions): NativeElement {
  const rows = m.agents;
  const cols = columns(cfg, p);
  const head = (c: Column) =>
    div()
      .w(c.width)
      .flex_none()
      .text_right()
      .text_size(TEXT.meta)
      .text_color(p.dim)
      .tooltip(c.tip)
      .child(c.head);
  // The section reaches 8px into the panel's padding on both sides, so a row's
  // highlight has room around its text while the text lines up with the
  // other sections. Everything inside is inset by the same 8px.
  return v_flex()
    .id("panel-agents")
    .flex_initial()
    .min_h(0)
    .mx(-SPACE.md)
    .gap(SPACE.xs)
    .child(
      h_flex()
        .px(SPACE.md)
        .gap(SPACE.md)
        .items_end()
        .child(
          h_flex()
            .flex_1()
            .min_w(0)
            .items_end()
            .gap(SPACE.sm)
            .child(sectionTitle("Agents", p))
            .when(rows.length > 0, (el) =>
              el.child(div().text_size(TEXT.meta).text_color(p.dim).child(String(rows.length))),
            ),
        )
        .when(rows.length > 0, (el) => el.children(cols.map(head))),
    )
    .when(rows.length === 0, (el) =>
      el.child(
        // One row tall, like the row it stands in for.
        h_flex()
          .flex_none()
          .h(SIZE.row)
          .px(SPACE.md)
          .items_center()
          .text_size(TEXT.body)
          .text_color(p.dim)
          .child("No Claude Code agent is running in Herdr."),
      ),
    )
    .when(rows.length > 0, (el) =>
      el.child(
        // As tall as its rows, up to six; past that only the rows scroll. A
        // scroll area needs a set height: with none it lays out at zero.
        v_flex()
          .id("agents-rows")
          .flex_initial()
          .min_h(0)
          .h(Math.min(rows.length, MAX_ROWS) * (cfg.agents.doing ? SIZE.row2 : SIZE.row))
          .overflow_y_scrollbar()
          .children(rows.map((r) => agentRow(r, cols, m.connected === true, p, a))),
      ),
    );
}

/**
 * For a few seconds after typing into an agent: what was typed, or why it
 * couldn't be. A toast floating over the panel's foot, so the panel keeps its
 * height; only the toast itself takes clicks.
 */
function noteToast(note: { text: string; error: boolean }, p: Palette): NativeElement {
  return h_flex()
    .absolute()
    .left(0)
    .bottom(SPACE.md)
    .w_full()
    .px(SIZE.pad)
    .justify_center()
    .child(
      h_flex()
        .id("agent-note")
        .min_w(0)
        .h(NOTE_HEIGHT)
        .px(SPACE.lg)
        .items_center()
        .rounded(RADIUS.lg)
        .bg(p.popover)
        .border_1()
        .border_color(note.error ? alpha(p.crit, "99") : p.border)
        .shadow_lg()
        .tooltip(note.text)
        .child(
          div()
            .min_w(0)
            .truncate()
            .text_size(TEXT.meta)
            .text_color(note.error ? p.crit : p.foreground)
            .child(note.text),
        ),
    );
}

function lightsFooter(lights: readonly Light[], p: Palette, a: PanelActions): NativeElement {
  return (
    h_flex()
      .id("panel-lights")
      .flex_none()
      .flex_wrap()
      // Tight enough for all nine lights on one line.
      .gap(SPACE.xs)
      .px(SIZE.pad)
      .py(SPACE.md + 2)
      .border_t(1)
      .border_color(p.border)
      .children(
        lights.map((l) => {
          const action = l.action;
          return lightPill(l, p, action ? () => a.act(action) : undefined);
        }),
      )
  );
}

export function renderPanel(
  m: Model,
  cfg: CockpitConfig,
  warnings: readonly string[],
  p: Palette,
  state: PanelState,
  a: PanelActions,
): NativeElement {
  const width = state.width || SIZE.panelWidth;
  const inner = Math.max(240, width - SIZE.pad * 2);
  const claudeTab = state.tab === "claude";
  const net = state.tab === "network" ? state.network : null;
  const dates = state.tab === "dates" ? state.dates : null;
  const lights = cfg.panel.lights && claudeTab ? m.lights : [];
  const top = header(m, p, state, a);
  const target = m.header.target;
  const glideSection = glide(m, p, inner, state.glideSpan, a, cfg);
  const saver = m.saver !== null && m.saver.key !== state.hiddenSaver ? m.saver : null;
  const rangeAlone = !cfg.panel.speed && cfg.panel.range ? rangeRow(m, p) : null;

  // As tall as what it shows: Herdr sizes the window to this. On a short
  // screen only the agent list gives way (it scrolls).
  return v_flex()
    .id("cockpit-panel")
    .relative()
    .w_full()
    .max_h(state.maxHeight)
    .when(state.menu !== null, (el) => el.min_h(Math.min(MENU_ROOM, state.maxHeight)))
    .bg(p.popover)
    .text_color(p.foreground)
    .child(top.el)
    .child(
      v_flex()
        .id("panel-body")
        .flex_initial()
        .min_h(0)
        .overflow_hidden()
        .px(SIZE.pad)
        .pt(SIZE.pad)
        .pb(SIZE.pad)
        .gap(20)
        .when(net !== null, (el) =>
          el.child(net ? renderNetwork(net.info, inner, p, net.actions) : div()),
        )
        .when(dates !== null, (el) =>
          el.child(dates ? renderDates(dates.view, inner, p, dates.actions) : div()),
        )
        .when(claudeTab && state.setup !== null, (el) =>
          el.child(setupCard(m, state.setup ?? { placed: true, note: null, busy: false }, p, a)),
        )
        .when(claudeTab && cfg.panel.speed, (el) => el.child(speed(m, cfg, p, inner)))
        .when(claudeTab && rangeAlone !== null, (el) => el.child(rangeAlone ?? div()))
        .when(claudeTab && cfg.panel.fuel, (el) => el.child(fuel(m, p, inner, a)))
        .when(claudeTab && saver !== null, (el) => el.child(saver ? saverRow(saver, p, a) : div()))
        .when(claudeTab && glideSection !== null, (el) => el.child(glideSection ?? div()))
        .when(claudeTab && cfg.panel.agents, (el) => el.child(agents(m, cfg, p, a)))
        .when(claudeTab && warnings.length > 0, (el) =>
          el.child(
            control(
              div()
                .id("panel-warnings")
                .self_start()
                .text_size(TEXT.meta)
                .text_color(p.warn)
                .hover((s) => s.opacity(0.8))
                .child(
                  `config.json has ${warnings.length === 1 ? "a problem" : `${warnings.length} problems`}: see Settings`,
                ),
              (cx) => a.settings(cx),
            ),
          ),
        ),
    )
    .when(lights.length > 0, (el) => el.child(lightsFooter(lights, p, a)))
    .when(state.note !== null, (el) =>
      el.child(noteToast(state.note ?? { text: "", error: false }, p)),
    )
    .when(claudeTab && state.menu !== null && target !== null, (el) =>
      el
        // A click anywhere else closes the dropdown.
        .child(
          control(div().id("menu-backdrop").absolute().top(0).left(0).size_full(), (cx) =>
            a.toggleMenu(null, cx),
          ),
        )
        .child(headerMenu(state.menu ?? "model", target ?? NO_TARGET, top.layout, width, p, a)),
    );
}

const NO_TARGET: HeaderTarget = {
  terminal: "",
  name: "",
  status: "idle",
  modelKey: null,
  effort: null,
};
