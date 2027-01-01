// The panel: every instrument at full size, in a small window above the strip
// (or a dialog from the palette). A page has a top bar, its body, on Claude's
// page the warnings that are on, and the menu along the bottom edge. Each section
// can be switched off in Settings, and the panel is only as tall as what it shows.

import { div, type Color, type Context, type NativeElement } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import type { Choice, CockpitConfig } from "../core/config.ts";
import type { ModelFamily } from "../core/catalog.ts";
import { formatDuration, formatTokens, formatUsd, hoverText } from "../core/format.ts";
import type {
  AgentRow,
  AgentStatus,
  DailyChart,
  FuelModel,
  GlideChart,
  HeaderTarget,
  Light,
  LightAction,
  Model,
  SaverModel,
  TapeModel,
} from "../core/model.ts";
import type { Outlook } from "../core/outlook.ts";
import { PAGE_NAMES, type HomePage, type Page } from "../core/pages.ts";
import type { AgentPull } from "../core/pull.ts";
import type { Spent } from "../core/spent.ts";
import {
  energyOf,
  HEART_EDGE,
  HEART_TICKS,
  SPEED_STYLES,
  styleInfo,
  SURPRISE,
  type SceneState,
  type SpeedStyle,
} from "../core/scenes.ts";
import {
  agentSaid,
  COLUMNS_SAID,
  glideSaid,
  limitSaid,
  outlookSaid,
  speedSaid,
  told,
} from "../core/spoken.ts";
import type { ConnectState } from "../host/hub.ts";
import { CONNECT_WHY, connectParts, type ConnectActions } from "./connect.ts";
import { aloud, catches, control } from "./controls.ts";
import type { Child, Keep } from "./kept.ts";
import { boardNow } from "./keyboard.ts";
import { Lines } from "./lines.ts";
import {
  aside,
  bar,
  button,
  dayBars,
  dropdown,
  dropdownRow,
  glideChart,
  icon,
  iconButton,
  lightPill,
  limitArrow,
  mono,
  pageBox,
  pageMenu,
  pageTitle,
  sectionTitle,
  segmented,
  tape,
  tapeTicks,
  topBar,
} from "./parts.ts";
import type { DatesView, Reading } from "../core/dates.ts";
import type { Ask, LogbookModel } from "../core/logbook-view.ts";
import { renderCo2 } from "./co2.ts";
import { renderDates, type DatesActions } from "./dates.ts";
import { renderLogbook, type LogbookActions } from "./logbook.ts";
import { renderNetwork, type NetworkActions, type NetworkInfo } from "./network.ts";
import { scene } from "./scenes.ts";
import { alpha, levelColor, MONO, type Palette } from "./theme.ts";
import { BODY_LIFT, RADIUS, SIZE, SPACE, TEXT } from "./tokens.ts";

/**
 * The height an open dropdown needs from the panel's top, so a short panel
 * grows for it rather than cutting it off (six choices, a title and a note).
 */
const DROPDOWN_ROOM = 300;

const CHART_HEIGHT = 64;
/** The note toast's height with one line, and the most it grows to for a long note. */
const NOTE_HEIGHT = 30;
const NOTE_MAX = 86;

export type DropdownKind = "model" | "effort";
/** What the chart under the limits shows: a limit's glide path, or daily use. */
export type GlideSpan = "fiveHour" | "sevenDay" | "days";

export interface PanelActions extends ConnectActions {
  /** Shows another page, from the menu. */
  go(page: Page, cx: Context): void;
  /** A click on the speed bar: its next look. */
  nextStyle(cx: Context): void;
  /** The chart's switch: the 5-hour limit, the weekly one, or daily use. */
  glideSpan(span: GlideSpan, cx: Context): void;
  /** The fuel saver's ×: hides it until that limit resets. */
  hideSaver(key: string, cx: Context): void;
  /** The Network page's ↻: check again now. */
  refresh(cx: Context): void;
  /** Null in a dialog, which closes with Esc. */
  close: ((cx: Context) => void) | null;
  focusAgent(pane: string): void;
  /** Opens a dropdown, or closes the open one (null). */
  toggleDropdown(kind: DropdownKind | null, cx: Context): void;
  /** Types /model or /effort into the top bar's agent. */
  pick(kind: DropdownKind, value: string, target: HeaderTarget, cx: Context): void;
  /** The top bar's agent name was drawn this wide, which places the dropdowns after it. */
  nameWidth(width: number, cx: Context): void;
  /** What a warning does when clicked. */
  act(action: LightAction): void;
  /** The first steps' buttons. */
  addToStatusBar(cx: Context): void;
  /** Hides the steps, or brings them back. */
  showSetup(on: boolean, cx: Context): void;
}

export interface SetupState {
  /** Cockpit's strip is in the layout showing now. */
  placed: boolean;
  /** Add puts the column at the side in too. */
  side: boolean;
  /** What the last Add did, or why it couldn't. */
  note: { text: string; ok: boolean } | null;
  busy: boolean;
  /** Where connecting Claude Code stands. */
  connect: ConnectState;
  /** Claude Code has a status line of the person's own. */
  own: boolean;
}

export interface PanelState {
  width: number;
  /** The tallest the panel may be on this screen; beyond it, the agent list gives way. */
  maxHeight: number;
  /** In the column at the side: it fills that, however little it shows. */
  fills: boolean;
  dropdown: DropdownKind | null;
  /** How wide the top bar's agent name was drawn, logical px; null before it was. */
  nameWidth: number | null;
  /** Over the panel's foot for a few seconds: what was typed into an agent, or why it couldn't be. */
  note: { text: string; error: boolean } | null;
  /** The first steps, while one is left; null hides them. */
  setup: SetupState | null;
  page: HomePage;
  /** The speed bar's look now: the picked one, or today's surprise. */
  look: SpeedStyle;
  /** A click just changed it: for a moment its name shows. */
  newLook: boolean;
  /** What it's in the middle of, if it's a moving one. */
  scene: SceneState;
  /** What the chart shows, when there's more than one to pick from. */
  glideSpan: GlideSpan;
  /** The fuel saver hidden with its ×, by its key, until that limit resets. */
  hiddenSaver: string | null;
  /** One of today's dates, under the answer while that's to wait. */
  reading: Reading | null;
  /** A Cockpit update waits for a click, or failed: a dot on Settings in the menu. */
  updateWaiting: boolean;
  /** The Network page's facts and controls, and when it last checked; null on the other pages. */
  network: { info: NetworkInfo; actions: NetworkActions; checked: string | null } | null;
  /** The Dates page's view and controls; null on the other pages. */
  dates: { view: DatesView; actions: DatesActions } | null;
  /** The Logbook page's view, what it was asked for, and its controls; null on the other pages. */
  logbook: { model: LogbookModel; ask: Ask; actions: LogbookActions } | null;
  /** Makes what takes long a part that Herdr keeps: see `panelParts`. */
  keep: Keep;
}

const EFFORTS = ["auto", "low", "medium", "high", "xhigh", "max"] as const;
/** An agent with a question: nothing can be typed into it before that's answered. */
const BLOCKED: AgentStatus = "blocked";

/** About how wide a run of text is, for placing a dropdown under it. */
function textWidth(text: string, size: number, em = 0.56): number {
  return Math.ceil(text.length * size * em);
}

// ---- top bar -----------------------------------------------------------------

/** A word in the top bar that opens a dropdown. */
function chip(
  id: string,
  text: string,
  open: boolean,
  tip: string,
  said: string,
  p: Palette,
  onClick: (cx: Context) => void,
): NativeElement {
  return control(
    id,
    h_flex()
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
      .tooltip(hoverText(tip))
      .child(text)
      .child(
        div()
          .text_size(TEXT.micro - 2)
          .text_color(p.dim)
          .child("▼"),
      ),
    said,
    onClick,
  );
}

/** Where the top bar's dropdowns open: the left edge of the word each belongs to. */
interface DropdownSpots {
  model: number;
  effort: number;
}

/**
 * Claude's top bar: whose model and effort these are, then both as dropdowns.
 * With no agent to name, the page's name and what the last session ran on.
 */
function claudeBar(
  m: Model,
  p: Palette,
  state: PanelState,
  a: PanelActions,
): { el: NativeElement; spots: DropdownSpots } {
  const t = m.header.target;
  const modelText = m.header.model;
  const effortText = m.header.effort ? `effort ${m.header.effort}` : null;
  const name = t ? t.name : PAGE_NAMES.claude;
  const change = t?.status === BLOCKED ? "It waits for you: answer it first" : "Change it";
  const nameWidth = state.nameWidth ?? textWidth(name, TEXT.title);
  const model = SIZE.pad + nameWidth + SPACE.md;
  const effort = model + (modelText ? textWidth(modelText, TEXT.meta) + 10 + 3 + 6 + SPACE.xs : 0);

  const title = div()
    .id("header-agent")
    .flex_initial()
    .min_w(0)
    .truncate()
    .text_size(TEXT.title)
    .font_semibold()
    .when(t !== null, (el) =>
      el.tooltip(hoverText(`${name}: the agent you're in, or the last to report`)),
    )
    .on_size_change((size, cx) => a.nameWidth(size.width, cx))
    .child(name)
    .child(aloud("page", "heading", t === null ? name : `${PAGE_NAMES.claude}: ${name}`));

  const rest: NativeElement[] = [];
  const chips = t !== null && (modelText !== null || effortText !== null);
  if (chips) {
    rest.push(
      h_flex()
        .flex_none()
        .items_center()
        .gap(SPACE.xs)
        .when(modelText !== null, (el) =>
          el.child(
            chip(
              "header-model",
              modelText ?? "",
              state.dropdown === "model",
              `${name}'s model: click to change it`,
              `${name}'s model: ${modelText ?? ""}. ${change}`,
              p,
              (cx) => a.toggleDropdown(state.dropdown === "model" ? null : "model", cx),
            ),
          ),
        )
        .when(effortText !== null, (el) =>
          el.child(
            chip(
              "header-effort",
              effortText ?? "",
              state.dropdown === "effort",
              `${name}'s effort: click to change it`,
              `${name}'s effort: ${m.header.effort ?? ""}. ${change}`,
              p,
              (cx) => a.toggleDropdown(state.dropdown === "effort" ? null : "effort", cx),
            ),
          ),
        ),
      div().flex_1(),
    );
  } else {
    const sub = [modelText, effortText].filter(Boolean).join(" · ");
    if (sub !== "")
      rest.push(div().min_w(0).truncate().text_size(TEXT.meta).text_color(p.muted).child(sub));
    rest.push(div().flex_1());
    if (m.header.updated !== null) rest.push(aside(`updated ${m.header.updated}`, p));
  }
  return { el: topBar("panel-header", title, rest, a.close, p), spots: { model, effort } };
}

/** The Network page's top bar: when it last looked, and ↻. */
function networkBar(checked: string | null, p: Palette, a: PanelActions): NativeElement {
  return topBar(
    "panel-header",
    pageTitle(PAGE_NAMES.network),
    [
      div().flex_1(),
      ...(checked === null ? [] : [aside(checked, p)]),
      iconButton(
        "net-refresh",
        "refresh",
        "Check again",
        p,
        (cx) => a.refresh(cx),
        "Check the network again",
      ),
    ],
    a.close,
    p,
  );
}

/** The Dates page's top bar: today. */
function datesBar(today: string, p: Palette, a: PanelActions): NativeElement {
  return topBar(
    "panel-header",
    pageTitle(PAGE_NAMES.dates),
    [div().flex_1(), aside(today, p)],
    a.close,
    p,
  );
}

/** The CO₂ page's top bar, or the Logbook's: only its name. */
function plainBar(page: HomePage, p: Palette, a: PanelActions): NativeElement {
  return topBar("panel-header", pageTitle(PAGE_NAMES[page]), [div().flex_1()], a.close, p);
}

/** A family of models: its name, for the newest there is, and each of its versions. */
function familyRow(
  f: ModelFamily,
  p: Palette,
  onPick: ((value: string, cx: Context) => void) | null,
): NativeElement {
  const word = (el: NativeElement, value: string, tip: string, said: string, picked: boolean) => {
    const id = `model-${f.key}-${value}`;
    const at = el
      .id(id)
      .flex_none()
      .h(SIZE.row - 6)
      .px(SPACE.sm)
      .items_center()
      .rounded(RADIUS.sm)
      .tooltip(hoverText(`${tip}: /model ${value}`));
    return onPick === null
      ? at
      : control(
          id,
          at.hover((s) => s.bg(p.hover).text_color(p.foreground)),
          { name: said, picked },
          (cx) => onPick(value, cx),
        );
  };
  const paid = f.credits ? ", on usage credits" : "";
  const name = h_flex()
    .w(56)
    .text_size(TEXT.body)
    .text_color(onPick === null ? p.dim : p.foreground)
    .child(f.label);
  return h_flex()
    .id(`model-${f.key}`)
    .min_h(SIZE.row - 2)
    .px(2)
    .items_center()
    .child(
      word(
        name,
        f.key,
        `The newest ${f.label}, now and later`,
        `${f.label}, always the newest${paid}`,
        false,
      ),
    )
    .child(
      h_flex()
        .id("versions")
        .flex_1()
        .min_w(0)
        .flex_wrap()
        .gap(2)
        .children(
          f.versions.map((v) =>
            word(
              h_flex()
                .text_size(TEXT.section)
                .text_color(onPick === null ? p.dim : v.current ? p.accent : p.muted)
                .when(v.current, (el) => el.bg(p.selected).font_medium())
                .child(v.label),
              v.value,
              `${f.label} ${v.label}`,
              `${f.label} ${v.label}${paid}`,
              v.current,
            ),
          ),
        ),
    )
    .when(f.credits, (el) =>
      el.child(
        div()
          .id("credits")
          .flex_none()
          .pr(SPACE.sm)
          .text_size(TEXT.micro)
          .text_color(p.dim)
          .tooltip(hoverText(`${f.label} runs on usage credits, billed separately from your plan`))
          .child("usage credits"),
      ),
    );
}

/** The open dropdown, under its word in the top bar. */
function headerDropdown(
  kind: DropdownKind,
  t: HeaderTarget,
  models: readonly ModelFamily[],
  spots: DropdownSpots,
  width: number,
  p: Palette,
  a: PanelActions,
): NativeElement {
  // While it's open, it has the keyboard to itself.
  boardNow()?.list();
  const disabled =
    t.status === BLOCKED
      ? `${t.name} is waiting for you. Answer it first: Enter there would answer its question.`
      : null;
  const pick =
    disabled === null ? (value: string, cx: Context) => a.pick(kind, value, t, cx) : null;
  const types = `Types /${kind} <choice> into ${t.name}, as if you had. It takes effect from its next reply`;
  const [wide, title, rows, footer] =
    kind === "model"
      ? ([
          SIZE.modelsWidth,
          `Model for ${t.name}`,
          models.map((f) => familyRow(f, p, pick)),
          `${types}, and new sessions start with it.`,
        ] as const)
      : ([
          SIZE.dropdownWidth,
          `Effort for ${t.name}`,
          EFFORTS.map((e) =>
            dropdownRow(
              `effort-${e}`,
              e,
              t.effort === e,
              p,
              pick === null ? null : (cx) => pick(e, cx),
            ),
          ),
          `${types}.`,
        ] as const);
  const left = Math.max(SPACE.md, Math.min(width - wide - SPACE.md, spots[kind]));
  return div()
    .absolute()
    .top(SIZE.header - 4)
    .left(left)
    .child(dropdown(`dropdown-${kind}`, wide, title, rows, footer, disabled, p));
}

// ---- setup -------------------------------------------------------------------

/** One of the first steps: its number, or a tick once it's done; what it does; and how. */
function setupStep(
  id: string,
  done: boolean,
  n: number,
  title: string,
  hint: string,
  how: readonly NativeElement[],
  p: Palette,
): NativeElement {
  const mark = h_flex()
    .size(18)
    .flex_none()
    .justify_center()
    .items_center()
    .rounded(9)
    .text_size(TEXT.micro);
  return h_flex()
    .id(id)
    .gap(SPACE.lg)
    .items_start()
    .child(
      done
        ? mark.bg(alpha(p.ok, "33")).text_color(p.ok).child("✓")
        : mark.bg(p.accent).text_color(p.accentForeground).font_semibold().child(String(n)),
    )
    .child(
      v_flex()
        .flex_1()
        .min_w(0)
        .gap(SPACE.md)
        .child(
          v_flex()
            .gap(2)
            .child(
              words(title, TEXT.body, done ? p.muted : p.foreground).when(!done, (el) =>
                el.font_medium(),
              ),
            )
            .child(words(hint, TEXT.meta, done ? p.dim : p.muted))
            .child(
              aloud(id, "paragraph", told(`Step ${n}${done ? ", done" : ""}: ${title}`, hint)),
            ),
        )
        .children(how),
    );
}

/** How Cockpit gets into the status bar: the button, and what went wrong if it did. */
function addParts(s: SetupState, p: Palette, a: PanelActions): NativeElement[] {
  const problem = s.note?.ok === false ? s.note.text : null;
  const add = button(
    "setup-add",
    s.busy ? "Adding…" : "Add",
    "solid",
    p,
    (cx) => {
      if (!s.busy) a.addToStatusBar(cx);
    },
    s.busy ? "Adding Cockpit to your status bar" : "Add Cockpit to your status bar",
  );
  return [
    h_flex().child(add),
    ...(problem === null
      ? []
      : [words(problem, TEXT.meta, p.crit).child(aloud("setup-note", "paragraph", problem))]),
  ];
}

const ADD = "Put Cockpit in your status bar";

function addHint(s: SetupState): string {
  const where = s.side ? " at the side" : "";
  return `Your speed and limits, always in sight. A click on them opens this${where}. Herdr's own layouts stay as they are: Cockpit goes into a copy.`;
}

/** The first start, in one place: what's left to do, and what you get for it. */
function setupSteps(s: SetupState, p: Palette, a: PanelActions): NativeElement {
  const title = s.placed ? "One step left" : "Two steps left";
  const then = "Then you see here when your limits run out, or what you spend.";
  const added = s.note?.ok === true ? s.note.text : "A click on it opens and closes this.";
  return v_flex()
    .id("panel-setup")
    .gap(SPACE.section)
    .child(
      v_flex()
        .gap(2)
        .child(aloud("setup", "heading", told(title, then)))
        .child(words(title, TEXT.hero, p.foreground).font_semibold())
        .child(words(then, TEXT.body, p.muted)),
    )
    .child(
      s.placed
        ? setupStep("setup-strip", true, 1, "Cockpit is in your status bar", added, [], p)
        : setupStep("setup-strip", false, 1, ADD, addHint(s), addParts(s, p, a), p),
    )
    .child(
      setupStep(
        "setup-connect",
        false,
        2,
        "Let Claude Code tell Cockpit your limits",
        CONNECT_WHY,
        connectParts(s.connect, s.own, s.placed, p.raised, p, a),
        p,
      ),
    )
    .child(
      h_flex().child(
        control(
          "hide-setup",
          div()
            .text_size(TEXT.meta)
            .text_color(p.dim)
            .hover((st) => st.text_color(p.foreground))
            .tooltip(hoverText(`Shows your speed and your agents without this. ${BACK}`))
            .child("Not now"),
          `Not now: hide the first steps. ${BACK}`,
          (cx) => a.showSetup(false, cx),
        ),
      ),
    );
}

const BACK = "Settings → General → First steps brings it back.";

/** Claude Code is connected, but Cockpit isn't in this layout: a card over the rest of the page. */
function addCard(s: SetupState, p: Palette, a: PanelActions): NativeElement {
  const hint = addHint(s);
  return v_flex()
    .id("panel-setup")
    .gap(SPACE.md)
    .p(SPACE.lg)
    .rounded(RADIUS.lg)
    .bg(p.raised)
    .child(
      h_flex()
        .items_center()
        .child(
          words(ADD, TEXT.body, p.foreground)
            .flex_1()
            .font_medium()
            .child(aloud("setup", "paragraph", told(ADD, hint))),
        )
        .child(
          iconButton("hide-setup", "close", `Hide this. ${BACK}`, p, (cx) =>
            a.showSetup(false, cx),
          ),
        ),
    )
    .child(words(hint, TEXT.meta, p.muted))
    .children(addParts(s, p, a));
}

// ---- the answer at the top, speed, limits, glide ---------------------------------

/** A text that wraps when the panel is narrow. */
function words(text: string, size: number, color: Color): NativeElement {
  return div().text_size(size).text_color(color).whitespace_normal().child(text);
}

/** One of today's dates, to read until the limit is back. A click looks it up. */
function dateToRead(r: Reading, p: Palette, a: PanelActions): NativeElement {
  const { text, tip, url } = r;
  const el = words(text, TEXT.body, p.dim).tooltip(hoverText(tip));
  if (url === null) return el.child(aloud("reading", "paragraph", text));
  return control(
    "reading",
    el.hover((s) => s.opacity(0.8)),
    { name: `${text} Search the web for it`, role: "link", bare: true },
    () => a.act({ kind: "open", url }),
  );
}

/** What Cockpit is opened for: whether the limit lasts. */
function headline(o: Outlook, reading: Reading | null, p: Palette, a: PanelActions): NativeElement {
  const color = o.level === "ok" ? p.foreground : levelColor(p, o.level);
  return v_flex()
    .id("panel-outlook")
    .gap(2)
    .tooltip(hoverText(o.why))
    .child(aloud("outlook", "paragraph", outlookSaid(o)))
    .child(words(o.title, TEXT.hero, color).font_semibold())
    .child(words(o.detail, TEXT.body, p.muted))
    .when(o.more !== null, (el) =>
      el.child(words(o.more?.text ?? "", TEXT.body, levelColor(p, o.more?.level ?? "ok"))),
    )
    .children(reading === null ? [] : [dateToRead(reading, p, a)]);
}

/** The speed bar in its look; null for the plain one. */
function lookOf(
  t: TapeModel,
  p: Palette,
  width: number,
  state: Pick<PanelState, "look" | "scene" | "keep">,
): Child | null {
  const { fraction, limitFraction } = t;
  const spec = {
    id: "panel-scene",
    width,
    height: SIZE.band,
    fraction,
    limitFraction,
    energy: energyOf(t),
    state: state.scene,
    behind: p.popover,
    p,
  };
  return scene(state.look, spec, state.keep);
}

/** "Tide, look 2 of 16", or "Today's surprise: Tide". */
function lookName(style: SpeedStyle, cfg: CockpitConfig): string {
  const { name } = styleInfo(style);
  if (cfg.speed.style === SURPRISE.id) return `Today's surprise: ${name}`;
  const at = SPEED_STYLES.findIndex((s) => s.id === style) + 1;
  return `${name}, look ${at} of ${SPEED_STYLES.length}`;
}

/** The speed on its scale: the plain bar, or a moving look. A click goes to the next one. */
function speedBar(
  m: Model,
  cfg: CockpitConfig,
  p: Palette,
  width: number,
  state: PanelState,
  a: PanelActions,
): NativeElement {
  const t = m.tape;
  const style = state.look;
  const { name } = styleInfo(style);
  const { fraction, limitFraction, level } = t;
  const look =
    lookOf(t, p, width, state) ??
    tape({ id: "panel-tape", width, height: SIZE.tape, fraction, level, p });
  const scale =
    style === "heartbeat"
      ? tapeTicks("panel-ticks", width - HEART_EDGE, HEART_TICKS, p)
      : tapeTicks("panel-ticks", width, t.ticks, p);
  const surprise = cfg.speed.style === SURPRISE.id;
  return v_flex()
    .gap(SPACE.xs)
    .child(
      // Around the look: that has an id of its own, a new one when it starts over.
      control(
        "speed-look",
        div()
          .w(width)
          .h(style === "bar" ? SIZE.tape : SIZE.band)
          .tooltip(
            surprise
              ? `Today's surprise: ${name}. Click for the next one.`
              : `${name}. Click for the next look.`,
          )
          .child(look),
        `Look of the speed bar: ${surprise ? `today's surprise, ${name}` : name}. Next look`,
        (cx) => a.nextStyle(cx),
      ),
    )
    .child(
      // The heartbeat shows time, so the speed limit has no place under it.
      limitFraction === null || style === "heartbeat"
        ? scale
        : scale.child(
            limitArrow("panel-limit", width, limitFraction, SIZE.limitArrow, 1 - SPACE.xs, p),
          ),
    );
}

function speed(
  m: Model,
  cfg: CockpitConfig,
  p: Palette,
  width: number,
  state: PanelState,
  a: PanelActions,
): NativeElement {
  const t = m.tape;
  const color = t.level === "crit" ? p.crit : t.level === "warn" ? p.warn : p.foreground;
  const note = state.newLook
    ? div().text_color(p.accent).child(lookName(state.look, cfg))
    : t.perMin === null
      ? div().child("waiting for transcripts")
      : t.limitLabel
        ? div()
            .tooltip(
              hoverText(
                "The speed that would use exactly what's left of the 5-hour limit by its reset.",
              ),
            )
            .child(`speed limit ≈ ${t.limitLabel}`)
        : t.learning
          ? div()
              .tooltip(
                hoverText(
                  "It shows once the transcripts are read back to the start of the 5-hour window.",
                ),
              )
              .child("learning the speed limit")
          : null;
  return v_flex()
    .id("panel-speed")
    .gap(SPACE.md)
    .child(aloud("speed", "image", speedSaid(t)))
    .child(
      h_flex()
        .items_end()
        .text_size(TEXT.meta)
        .text_color(p.dim)
        .child(
          h_flex()
            .id("speed-now")
            .items_end()
            .gap(SPACE.sm)
            .tooltip(hoverText(t.why))
            .child(div().text_size(TEXT.body).font_semibold().text_color(color).child(t.label))
            .child(div().pb(BODY_LIFT).text_color(p.muted).child(t.unit)),
        )
        .child(div().flex_1())
        .when(note !== null, (el) => el.child((note ?? div()).flex_none().pb(BODY_LIFT))),
    )
    .child(speedBar(m, cfg, p, width, state, a));
}

/** Narrower than this, a limit's row has no room for "resets in", only for when. */
const RESET_ROOM = 190;

/** A limit: what's left of it, until when. `noted`: the line at the top says how it goes on. */
function fuelColumn(f: FuelModel, p: Palette, width: number, noted: boolean): NativeElement {
  const color = levelColor(p, f.level);
  const reset = f.reset ?? "";
  return v_flex()
    .id(`panel-${f.id}`)
    .flex_1()
    .min_w(0)
    .gap(SPACE.sm)
    .tooltip(hoverText(f.why))
    .child(aloud(f.id, "image", limitSaid(f)))
    .child(
      h_flex()
        .items_end()
        .gap(SPACE.sm)
        .child(div().flex_none().text_size(TEXT.body).font_medium().child(f.title))
        .child(
          div()
            .flex_1()
            .min_w(0)
            .truncate()
            .pb(BODY_LIFT)
            .text_size(TEXT.meta)
            .text_color(p.dim)
            .child(width < RESET_ROOM ? reset.replace(/^resets (in )?| window$/g, "") : reset),
        )
        .child(mono(f.value, TEXT.body, color).flex_none()),
    )
    .child(bar(`panel-${f.id}-bar`, width, 6, f.fraction, color, p))
    .when(!noted && f.note !== null, (el) =>
      el.child(
        div()
          .text_size(TEXT.meta)
          .text_color(levelColor(p, f.noteLevel))
          .truncate()
          .child(f.note ?? ""),
      ),
    );
}

const FROM_STATUS_LINE = "Your 5-hour and 7-day limits come from Claude Code's status line.";

function fuel(m: Model, p: Palette, width: number, a: PanelActions, noted: boolean): NativeElement {
  const cols = [m.fiveHour, m.sevenDay].filter((f): f is FuelModel => f !== null);
  if (cols.length > 0) {
    const gap = SPACE.xl;
    const colWidth = Math.floor((width - gap * (cols.length - 1)) / cols.length);
    return h_flex()
      .id("panel-fuel")
      .items_start()
      .gap(gap)
      .children(cols.map((f) => fuelColumn(f, p, colWidth, noted)));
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
          .child(FROM_STATUS_LINE)
          .child(aloud("limits", "paragraph", FROM_STATUS_LINE)),
      )
      .child(
        button(
          "panel-connect",
          "Connect…",
          "solid",
          p,
          (cx) => a.showSetup(true, cx),
          "Connect Claude Code. Shows what that changes first",
        ),
      );
  }
  const waiting =
    m.connected === null
      ? "Looking for Claude Code…"
      : "Your limits show after Claude Code's next reply, or with an API key what you spend.";
  return div()
    .id("panel-fuel")
    .text_size(TEXT.meta)
    .text_color(p.dim)
    .child(waiting)
    .child(aloud("limits", "paragraph", waiting));
}

/** The chart's choices, picked with the switch beside its title. */
/** What you spend, for a page without the line at the top. */
function spentLine({ outlook: o }: Spent, p: Palette): NativeElement {
  return h_flex()
    .id("panel-spent")
    .items_end()
    .gap(SPACE.sm)
    .tooltip(hoverText(o.why))
    .child(aloud("spent", "paragraph", outlookSaid(o)))
    .child(div().flex_none().text_size(TEXT.body).font_medium().child(o.title))
    .child(
      div()
        .flex_1()
        .min_w(0)
        .truncate()
        .pb(BODY_LIFT)
        .text_size(TEXT.meta)
        .text_color(p.dim)
        .child(o.detail),
    );
}

const SPANS = [
  { value: "fiveHour", label: "5-hour" },
  { value: "sevenDay", label: "Weekly" },
  { value: "days", label: "14 days" },
] as const satisfies readonly Choice[];

/** A lone choice, named where the switch would be. */
const SPAN_NAMES: Record<GlideSpan, string> = {
  fiveHour: "5-hour",
  sevenDay: "weekly",
  days: "14 days",
};

/** Room for either title ("Glide path", "Daily use"), so the switch beside it stays put. */
const TITLE_W = 62;

/** From this width on, the chart's row has room for what its lines are. */
const LEGEND_MIN = 400;

/** One of the chart's lines as it looks there, and what it is. */
function lineKey(strokes: readonly number[], color: Color, name: string): NativeElement {
  return h_flex()
    .gap(SPACE.xs)
    .items_center()
    .child(
      h_flex()
        .gap(2)
        .items_center()
        .children(strokes.map((w) => div().w(w).h(1).bg(color))),
    )
    .child(div().child(name));
}

/** What the chart's lines are. */
function legend(usual: boolean, p: Palette): NativeElement {
  return h_flex()
    .gap(SPACE.md)
    .text_size(TEXT.micro)
    .text_color(p.dim)
    .child(lineKey([4, 4, 4], p.dim, "even pace"))
    .when(usual, (el) => el.child(lineKey([16], alpha(p.muted, "90"), "your usual")));
}

/** A weekly chart's day this narrow (px) goes without its name. */
const DAY_LABEL_MIN = 26;

/**
 * The fuel saver: while a limit runs out before its reset, one step down for
 * the agent using the most. Each button types into it, as the top bar's dropdowns do.
 */
function saverRow(s: SaverModel, p: Palette, a: PanelActions): NativeElement {
  const { model, effort, target } = s;
  const cheaper = `Types /model ${model?.value ?? ""} into ${target.name}. ${model?.label ?? ""} costs less per token than ${model?.from ?? ""}, so your limit lasts longer. A new model starts its own prompt cache, so its next reply re-reads the whole context once.`;
  const lighter = `Types /effort ${effort?.value ?? ""} into ${target.name} (now ${effort?.from ?? ""}): less thinking in each reply, so fewer tokens. Its next reply may re-read the whole context once.`;
  const label = `Effort ${effort?.value ?? ""}`;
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
        .tooltip(hoverText(s.why))
        .child(aloud("saver", "paragraph", `Make it last: ${target.name}. ${s.why}`))
        .child(div().flex_none().text_color(p.warn).child("Make it last:"))
        .child(div().min_w(0).truncate().text_color(p.foreground).child(target.name)),
    )
    .when(model !== null, (el) =>
      el.child(
        button(
          "saver-model",
          model?.label ?? "",
          "quiet",
          p,
          (cx) => a.pick("model", model?.value ?? "", target, cx),
          `${model?.label ?? ""}. ${cheaper}`,
        ).tooltip(hoverText(cheaper)),
      ),
    )
    .when(effort !== null, (el) =>
      el.child(
        button(
          "saver-effort",
          label,
          "quiet",
          p,
          (cx) => a.pick("effort", effort?.value ?? "", target, cx),
          `${label}. ${lighter}`,
        ).tooltip(hoverText(lighter)),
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
  mark: NativeElement,
): NativeElement {
  const many = spans.length > 1;
  return h_flex()
    .when(many, (el) => el.items_center())
    .when(!many, (el) => el.items_end())
    .justify_between()
    .gap(SPACE.sm)
    .child(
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
            segmented("glide-span", "Chart", spans, span, p, (v, cx) =>
              a.glideSpan(v === "sevenDay" || v === "days" ? v : "fiveHour", cx),
            ),
          ),
        )
        .when(!many, (el) =>
          el.child(
            div().flex_none().text_size(TEXT.meta).text_color(p.dim).child(SPAN_NAMES[span]),
          ),
        ),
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
        div()
          .id("daily-mark")
          .flex_none()
          .text_size(TEXT.meta)
          .text_color(p.muted)
          .tooltip(hoverText(d.detail))
          .child(d.label)
          .child(aloud("daily", "paragraph", `${d.label}. ${d.detail}`)),
      ),
    )
    .child(
      dayBars(
        "daily",
        d.bars.map((b) => ({ ...b, fraction: b.tokens / d.max })),
        width,
        CHART_HEIGHT,
        p,
      ),
    );
}

/** The charts there's something to show in, and the one to show now: the one picked, or the first. */
function charts(
  m: Model,
  cfg: CockpitConfig,
  pick: GlideSpan,
): { spans: (typeof SPANS)[number][]; picked: GlideSpan | undefined } {
  const has = (v: GlideSpan): boolean =>
    v === "days"
      ? m.daily !== null
      : cfg.panel.glide && (v === "sevenDay" ? m.weekGlide : m.glide) !== null;
  const spans = SPANS.filter((s) => has(s.value));
  return { spans, picked: (spans.find((s) => s.value === pick) ?? spans[0])?.value };
}

/** The glide chart itself, without what's around it. */
function curve(g: GlideChart, p: Palette, width: number, keep: Keep): Child {
  const { level } = g.glide;
  const chart = {
    id: g.span === "sevenDay" ? "glide-chart-week" : "glide-chart",
    width,
    height: CHART_HEIGHT,
    opened: g.opened,
    resetsAt: g.resetsAt,
    now: g.now,
    usedPct: g.usedPct,
    curve: g.curve,
    projection: g.projection,
    ghost: g.ghost,
    days: (g.days ?? []).slice(1).map((d) => d.from),
    color:
      level === "warn" || level === "crit"
        ? levelColor(p, level)
        : level === "ok"
          ? p.ok
          : p.accent,
    ahead: g.projectionLevel === "crit" ? p.crit : p.muted,
    p,
  };
  return keep("glide", [chart], () => glideChart(chart));
}

function glide(
  m: Model,
  p: Palette,
  width: number,
  pick: GlideSpan,
  a: PanelActions,
  cfg: CockpitConfig,
  keep: Keep,
): NativeElement | null {
  const { spans, picked } = charts(m, cfg, pick);
  if (picked === undefined) return null;
  if (picked === "days") return m.daily ? daily(m.daily, p, width, spans, a) : null;
  const g = picked === "sevenDay" ? m.weekGlide : m.glide;
  if (!g) return null;
  const weekly = g.span === "sevenDay";
  const span = Math.max(1, g.resetsAt - g.opened);
  const xOf = (t: number) => Math.round(((t - g.opened) / span) * width);
  const nowX = xOf(g.now);
  // "now" under the dot, unless it would crowd the times at either end.
  const showNow = nowX > 56 && nowX < width - 56;
  const explain = weekly
    ? [
        `The even pace runs straight from nothing used when the week opens (${g.openedLabel}) to everything used at its reset (${g.resetLabel}). Above it you use more than that, below it less. The bright dashed line is where you get if you go on like this.`,
        g.curveNote,
      ]
        .filter(Boolean)
        .join(" ")
    : [
        "The even pace runs straight from nothing used when the window opens to everything used at its reset. Above it you use more than that, below it less. The bright dashed line is where you get if you go on like this.",
        g.usual?.detail,
      ]
        .filter(Boolean)
        .join(" ");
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
        div()
          .id("glide-mark")
          .flex_none()
          .tooltip(hoverText(explain))
          .when(width >= LEGEND_MIN, (el) => el.child(legend(g.ghost !== null, p)))
          .child(aloud("glide", "image", `${glideSaid(g)} ${explain}`)),
      ),
    )
    .child(
      div()
        .w(width)
        .h(CHART_HEIGHT)
        .tooltip(hoverText(explain))
        .child(curve(g, p, width, keep)),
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
  /** What a screen reader says of it; nothing for a dash. */
  said(r: AgentRow): string | null | false | undefined;
}

function count(n: number): string {
  return n < 1000 ? String(Math.round(n)) : formatTokens(n);
}

/** A right-aligned cell `w` wide. */
function right(w: number): NativeElement {
  return div().w(w).flex_none().text_right().text_size(TEXT.meta);
}

/** `byUse`: there's no 5-hour window to have a share of, but each agent costs money. */
function columns(cfg: CockpitConfig, p: Palette, byUse: boolean): Column[] {
  const c = byUse
    ? { ...cfg.agents, share: false, cost: cfg.agents.share || cfg.agents.cost }
    : cfg.agents;
  const out: Column[] = [];
  if (c.context) {
    out.push({
      key: "context",
      said: COLUMNS_SAID.context,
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
      said: COLUMNS_SAID.speed,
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
      said: COLUMNS_SAID.share,
      head: "5h share",
      tip: "Each agent's share of the tokens used in this 5-hour window so far. Closed sessions and Claude Code outside Herdr count in the total but have no row.",
      width: SHARE_W,
      cell: (r) =>
        right(SHARE_W)
          .id(`agent-${r.address}-share`)
          .font_family(MONO)
          .text_color(r.shareTop ? p.foreground : r.share === null ? p.dim : p.muted)
          .when(r.shareDetail !== null, (el) => el.tooltip(hoverText(r.shareDetail ?? "")))
          .child(r.shareLabel),
    });
  }
  if (c.cost) {
    out.push({
      key: "cost",
      said: COLUMNS_SAID.cost,
      head: "cost",
      tip: byUse
        ? "What each agent's conversation has cost so far (Claude Code's estimate)."
        : "What each session would cost at API prices (Claude Code's estimate).",
      width: 52,
      cell: (r) =>
        right(52)
          .font_family(MONO)
          .text_color(p.muted)
          .child(r.costUsd === null ? "–" : formatUsd(r.costUsd)),
    });
  }
  if (c.lines) {
    out.push({
      key: "lines",
      said: COLUMNS_SAID.lines,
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
      said: (r) => r.apiMs !== null && `${formatDuration(r.apiMs / 1000)} of work`,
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
      said: COLUMNS_SAID.cache,
      head: "cache",
      tip: `How long each agent's prompt cache stays warm. ${byUse ? '"cold ≈ $0.45": your next message there costs about $0.45' : '"cold ≈ 3%": your next message there costs about 3% of your 5-hour limit'}, because it reads the whole conversation again.`,
      width: 74,
      cell: (r) => {
        const color = r.cacheLevel === "warn" ? p.warn : r.coldIn === null ? p.muted : p.dim;
        const [cold = "", usd] = r.cache?.split("$") ?? [];
        // The point of "$1.10" would get lost in the other type.
        return usd === undefined
          ? right(74)
              .truncate()
              .text_color(color)
              .child(r.cache ?? (r.silent ? "not reporting" : "–"))
          : h_flex()
              .w(74)
              .flex_none()
              .justify_end()
              .gap(3)
              .text_size(TEXT.meta)
              .text_color(color)
              .child(cold.trim())
              .child(div().font_family(MONO).child(`$${usd}`));
      },
    });
  }
  return out;
}

const NO_COLUMNS = {
  context: false,
  speed: false,
  share: false,
  cost: false,
  lines: false,
  time: false,
  cache: false,
};

function statusDot(status: AgentStatus, p: Palette): NativeElement {
  const dot = div().size(7).flex_none().rounded(4);
  if (status === "idle") return dot.border(1.5).border_color(p.idle);
  if (status === "working") {
    const busy = dot.bg(p.working);
    return p.glide > 0 ? busy.loop("opacity", { from: 0.45, to: 1, period: 1400 }) : busy;
  }
  return dot.bg(status === "blocked" ? p.crit : p.done);
}

/** An agent's pull request. A click on it opens its page. */
function pullRequest(id: string, pr: AgentPull, p: Palette, a: PanelActions): NativeElement {
  const { label, level, detail, url } = pr;
  const el = div().flex_none().text_color(levelColor(p, level)).child(label);
  if (url === null) return el.tooltip(hoverText(detail));
  return control(
    `pr-${id}`,
    el.hover((s) => s.opacity(0.8)).tooltip(hoverText(`${detail} A click opens it.`)),
    { name: `${detail} Open it`, role: "link", group: "agents", bare: true },
    () => a.act({ kind: "open", url }),
  );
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
    r.ask,
    r.hold
      ? `${r.hold.landed ? "landed before" : "stopped at"} the ${r.hold.limit} limit: ${r.hold.label.replace("landed, ", "")}`
      : r.landing
        ? "asked to finish its step before the limit"
        : null,
    doing === null && r.pr?.label,
  ]
    .filter(Boolean)
    .join(" · ");
  const note = !r.reported && connected ? "Its numbers come with its next reply." : r.cacheDetail;
  const said = agentSaid(
    r,
    cols.map((c) => c.said(r)),
  );
  const row = control(
    `agent-${r.address}`,
    h_flex()
      .flex_none()
      .h(doing ? SIZE.row2 : SIZE.row)
      .px(SPACE.md)
      .gap(SPACE.md)
      .items_center()
      .rounded(RADIUS.lg)
      .when(r.focused, (el) => el.bg(p.selected))
      .hover((s) => s.bg(p.hover))
      .tooltip(hoverText(note === null ? tip : `${tip}. ${note}`)),
    { name: `${said} Go to it`, role: "link", group: "agents" },
    () => a.focusAgent(r.pane),
  );
  // What's in the row goes over the control that it is, so the pull request can be one of its own.
  return row
    .child(statusDot(r.status, p))
    .child(
      doing
        ? // Its name and numbers, and under them what it's doing (or the stop at a limit).
          v_flex()
            .flex_1()
            .min_w(0)
            .child(
              h_flex()
                .gap(SPACE.md)
                .items_center()
                .child(name.flex_1())
                .children(cols.map((c) => c.cell(r))),
            )
            .child(
              h_flex()
                .gap(SPACE.xs)
                .text_size(TEXT.meta)
                .text_color(doing.level === "idle" ? p.muted : levelColor(p, doing.level))
                .child(div().min_w(0).truncate().child(doing.text))
                .when(doing.time !== null, (el) =>
                  el.child(div().flex_none().child(`· ${doing.time}`)),
                )
                .children(
                  r.pr === null
                    ? []
                    : [div().flex_1().min_w(SPACE.md), pullRequest(r.address, r.pr, p, a)],
                ),
            )
        : name.flex_1(),
    )
    // Without the second line, a stop at a usage limit says when it goes on here.
    .when(!doing && (r.hold !== null || r.landing), (el) =>
      el.child(
        div()
          .flex_none()
          .text_size(TEXT.meta)
          .text_color(p.warn)
          .child(r.hold?.label ?? "landing"),
      ),
    )
    .when(!doing, (el) => el.children(cols.map((c) => c.cell(r))));
}

const NO_AGENTS = "No Claude Code agent is running in Herdr.";

function agents(lines: Lines, m: Model, cfg: CockpitConfig, p: Palette, a: PanelActions): void {
  const rows = m.agents;
  const some = rows.length > 0;
  const cols = columns(cfg, p, m.spent !== null);
  const head = (c: Column) =>
    div()
      .w(c.width)
      .flex_none()
      .text_right()
      .text_size(TEXT.meta)
      .text_color(p.dim)
      .tooltip(hoverText(c.tip))
      .child(c.head);
  // The section reaches 8px into the panel's padding on both sides, so a row's
  // highlight has room around its text while the text lines up with the
  // other sections. Everything inside is inset by the same 8px.
  const reach = SPACE.md;
  lines.list({
    id: "agents-rows",
    head: h_flex()
      .px(reach)
      .pb(SPACE.xs)
      .gap(SPACE.md)
      .items_end()
      .child(
        h_flex()
          .flex_1()
          .min_w(0)
          .items_end()
          .gap(SPACE.sm)
          .child(sectionTitle("Agents", p))
          .when(some, (el) =>
            el.child(div().text_size(TEXT.meta).text_color(p.dim).child(String(rows.length))),
          ),
      )
      .when(some, (el) => el.children(cols.map(head))),
    items: rows,
    row: (r) => agentRow(r, cols, m.connected === true, p, a),
    height: cfg.agents.doing ? SIZE.row2 : SIZE.row,
    reach,
  });
  if (some) return;
  lines.add(
    // One row tall, like the row it stands in for.
    h_flex()
      .h(SIZE.row)
      .items_center()
      .text_size(TEXT.body)
      .text_color(p.dim)
      .child(NO_AGENTS)
      .child(aloud("agents", "paragraph", NO_AGENTS)),
    0,
  );
}

/**
 * For a few seconds after typing into an agent: what was typed, or why it
 * couldn't be. A toast floating just above the menu, so the panel keeps its
 * height; only the toast itself takes clicks.
 */
function noteToast(note: { text: string; error: boolean }, p: Palette): NativeElement {
  return h_flex()
    .absolute()
    .left(0)
    .bottom(SIZE.menu + SPACE.md)
    .w_full()
    .px(SIZE.pad)
    .justify_center()
    .child(
      h_flex()
        .id("agent-note")
        .min_w(0)
        .min_h(NOTE_HEIGHT)
        .max_h(NOTE_MAX)
        .overflow_hidden()
        .px(SPACE.lg)
        .py(SPACE.sm)
        .items_center()
        .rounded(RADIUS.lg)
        .bg(p.popover)
        .border_1()
        .border_color(note.error ? alpha(p.crit, "99") : p.border)
        .shadow_lg()
        .tooltip(hoverText(note.text))
        .child(
          div()
            .min_w(0)
            .whitespace_normal()
            .text_size(TEXT.meta)
            .text_color(note.error ? p.crit : p.foreground)
            .child(note.text)
            .child(aloud("note", "paragraph", note.text)),
        ),
    );
}

/** The warnings that are on; without any, there's no row for them. */
function lightsFooter(lights: readonly Light[], p: Palette, a: PanelActions): NativeElement {
  return h_flex()
    .id("panel-lights")
    .flex_none()
    .flex_wrap()
    .gap(SPACE.sm)
    .px(SIZE.pad)
    .py(SPACE.md + 2)
    .border_t(1)
    .border_color(p.border)
    .children(
      lights.map((l) => {
        const action = l.action;
        return lightPill(l, p, action ? () => a.act(action) : undefined);
      }),
    );
}

/** Claude's page: what's left to set up, or each thing that's on in Settings. */
function claudePage(
  lines: Lines,
  m: Model,
  cfg: CockpitConfig,
  warnings: readonly string[],
  width: number,
  p: Palette,
  state: PanelState,
  a: PanelActions,
): void {
  if (state.setup !== null) {
    if (m.connected !== true) {
      lines.add(setupSteps(state.setup, p, a));
      // No numbers come before that's done: just who's there.
      const bare = { ...cfg.agents, ...NO_COLUMNS };
      if (cfg.panel.agents) agents(lines, m, { ...cfg, agents: bare }, p, a);
      return;
    }
    lines.add(addCard(state.setup, p, a));
  }
  const top = cfg.panel.range ? m.outlook : null;
  if (top !== null) lines.add(headline(top, state.reading, p, a));
  if (cfg.panel.speed) lines.add(speed(m, cfg, p, width, state, a));
  // Without limits, what you spend stands at the top, or else in their place.
  if (cfg.panel.fuel && m.spent !== null && top === null) lines.add(spentLine(m.spent, p));
  if (cfg.panel.fuel && m.spent === null) lines.add(fuel(m, p, width, a, top !== null));
  if (m.saver !== null && m.saver.key !== state.hiddenSaver) lines.add(saverRow(m.saver, p, a));
  const chart = glide(m, p, width, state.glideSpan, a, cfg, state.keep);
  if (chart !== null) lines.add(chart);
  if (cfg.panel.agents) agents(lines, m, cfg, p, a);
  if (warnings.length === 0) return;
  const problem = `config.json has ${warnings.length === 1 ? "a problem" : `${warnings.length} problems`}: see Settings`;
  lines.add(
    control(
      "panel-warnings",
      div()
        .self_start()
        .text_size(TEXT.meta)
        .text_color(p.warn)
        .hover((s) => s.opacity(0.8))
        .child(problem),
      { name: problem, role: "link", bare: true },
      (cx) => a.go("settings", cx),
    ),
  );
}

/** How wide the page is inside its padding. */
const innerWidth = (width: number): number =>
  Math.max(240, (width || SIZE.panelWidth) - SIZE.pad * 2);

/** The parts of the panel, without the rest of it: for `Kept.ahead`. */
export function panelParts(
  m: Model,
  cfg: CockpitConfig,
  p: Palette,
  state: Pick<PanelState, "page" | "width" | "look" | "scene" | "glideSpan" | "keep">,
): void {
  if (state.page !== "claude") return;
  const width = innerWidth(state.width);
  if (cfg.panel.speed) lookOf(m.tape, p, width, state);
  const { picked } = charts(m, cfg, state.glideSpan);
  const g = picked === "sevenDay" ? m.weekGlide : picked === "fiveHour" ? m.glide : null;
  if (g !== null) curve(g, p, width, state.keep);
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
  const inner = innerWidth(width);
  const claude = state.page === "claude";
  const { network, dates, logbook } = state;
  const lights = cfg.panel.lights && claude ? m.lights.filter((l) => l.on) : [];
  const target = m.header.target;
  // Everything is built in the order it shows in, which is the keyboard's too.
  const top = claude ? claudeBar(m, p, state, a) : null;
  const head = network
    ? networkBar(network.checked, p, a)
    : dates
      ? datesBar(dates.view.today, p, a)
      : (top?.el ?? plainBar(state.page, p, a));
  const lines = new Lines({ scrolls: state.fills, pad: SIZE.pad });
  if (network) renderNetwork(lines, network.info, inner, p, network.actions);
  else if (dates) renderDates(lines, dates.view, inner, p, dates.actions);
  else if (logbook) renderLogbook(lines, logbook.model, logbook.ask, inner, p, logbook.actions);
  else if (claude) claudePage(lines, m, cfg, warnings, inner, p, state, a);
  else renderCo2(lines, m.co2, inner, p, (pane) => a.focusAgent(pane));
  return pageBox("cockpit-panel", state.fills, p)
    .relative()
    .when(!state.fills, (el) => el.max_h(state.maxHeight))
    .when(state.dropdown !== null, (el) => el.min_h(Math.min(DROPDOWN_ROOM, state.maxHeight)))
    .child(head)
    .child(
      lines.into(
        v_flex()
          // Named after its page, so another one starts at its top.
          .id(`panel-body-${state.page}`)
          .when(!state.fills, (el) => el.flex_initial().overflow_hidden())
          .when(state.fills, (el) => el.flex_1().overflow_y_scrollbar())
          .min_h(0),
      ),
    )
    .when(lights.length > 0, (el) => el.child(lightsFooter(lights, p, a)))
    .child(pageMenu(state.page, state.updateWaiting, p, (page, cx) => a.go(page, cx)))
    .when(state.note !== null, (el) =>
      el.child(noteToast(state.note ?? { text: "", error: false }, p)),
    )
    .when(top !== null && state.dropdown !== null && target !== null, (el) =>
      el
        // A click anywhere else closes the dropdown, in the panel or not.
        .on_mouse_down_out((_e, cx) => a.toggleDropdown(null, cx))
        .child(
          catches(div().id("dropdown-backdrop").absolute().top(0).left(0).size_full(), (cx) =>
            a.toggleDropdown(null, cx),
          ),
        )
        .child(
          headerDropdown(
            state.dropdown ?? "model",
            target ?? NO_TARGET,
            m.header.models,
            top?.spots ?? { model: 0, effort: 0 },
            width,
            p,
            a,
          ),
        ),
    );
}

const NO_TARGET: HeaderTarget = {
  terminal: "",
  name: "",
  status: "idle",
  effort: null,
};
