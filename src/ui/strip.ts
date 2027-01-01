// The strip: Cockpit's instruments in Herdr's status bar. It matches the
// shipped status bar (chrome background, top border, 11.8px muted text). When
// the block is narrow it drops today's CO₂ first, then reset times (shortening
// the dates dot), then whole items: the 7-day gauge, the dates dot (after it's
// down to a name), then context, while warnings stay as long as they can.
// Settings has a picture of it, made of the same items.

import { div, type Color, type Context, type NativeElement } from "gpui-kit";
import { h_flex } from "gpui-base";
import type { CockpitConfig } from "../core/config.ts";
import { fitWithRepeats, overflow } from "../core/fit.ts";
import { formatPercent, hoverText } from "../core/format.ts";
import type { FuelModel, Level, Light, LightAction, Model } from "../core/model.ts";
import { runsOut } from "../core/outlook.ts";
import type { Page } from "../core/pages.ts";
import type { NetLight } from "../host/net.ts";
import type { DatesDot } from "../core/dates.ts";
import { lightSaid, limitSaid, outlookSaid, speedSaid } from "../core/spoken.ts";
import { aloud, control, unseen } from "./controls.ts";
import { bar, icon, limitArrow, mono, tape } from "./parts.ts";
import { levelColor, type Palette } from "./theme.ts";
import { SIZE, TEXT } from "./tokens.ts";

interface Item {
  key: string;
  /** What turns it off, by its path in the settings. */
  setting: string | null;
  /** With the time its limit starts again. */
  resets?: boolean;
  /** Lower stays longer when space runs out. */
  priority: number;
  width: number;
  /** A warning that repeats a gauge: shown only when that gauge isn't. */
  repeats?: string;
  /** What it can shrink to, and itself drawn that narrow. */
  minWidth?: number;
  shrink?: (width: number) => NativeElement;
  /** Goes before anything else gives way. */
  extra?: boolean;
  el: NativeElement;
}

export interface StripActions {
  /**
   * Opens the panel on an item's page, or closes it at a second click: the
   * gauges' is Claude, today's CO₂'s is CO₂, the internet warning's Network, the dates
   * dot's Dates and "connect Claude"'s the first steps.
   */
  open(page: Page, cx: Context): void;
  /** What a warning does when clicked: jump to an agent, or open a page. */
  act(action: LightAction): void;
  /** A right click on an item: turns its setting off. */
  hide(setting: string, cx: Context): void;
}

/** What takes the clicks on the items; in Settings' picture of them, nothing does. */
type Live = StripActions | null;

const idOf = (key: string, a: Live): string => `${a ? "strip" : "picture"}-${key}`;
/** The end of a tooltip, where a click does something. */
const clickTo = (what: string, a: Live): string => (a ? ` Click ${what}.` : "");

/** What's drawn for an item, with its name, what a click on it does, and a right click, which hides it. */
function touch(
  key: string,
  el: NativeElement,
  said: string,
  setting: string | null,
  a: Live,
  onClick?: (a: StripActions, cx: Context) => void,
): NativeElement {
  const id = idOf(key, a);
  if (a === null) return el.id(id);
  const aside = (cx: Context): void => {
    if (setting !== null) a.hide(setting, cx);
  };
  if (onClick)
    return control(
      id,
      el.hover((st) => st.opacity(0.8)),
      { name: said, aside },
      (cx) => onClick(a, cx),
    );
  return el
    .id(id)
    .child(aloud(id, "paragraph", said))
    .on_mouse_down("right", (_e, cx) => {
      cx.stop_propagation();
      aside(cx);
    });
}

const GAP = 14;
const PAD = 12;
const INNER = 6;
const PRIORITY = {
  speed: 0,
  fiveHour: 1,
  connect: 1,
  light: 2,
  context: 3,
  dates: 3.5,
  sevenDay: 4,
  co2: 5,
} as const;

/** About how wide text is at the strip's size: Geist Mono is 0.6em a glyph, Geist about 0.56em. */
function textWidth(text: string, isMono = false): number {
  return Math.ceil(text.length * TEXT.strip * (isMono ? 0.6 : 0.56));
}

/**
 * The calendars' dot: today's dates bright, tomorrow's dim. In a full strip it
 * gives one name and the rest ("Juldagen +2 today"); squeezed into less, the
 * name alone, cut short if need be.
 */
function dotItem(dot: DatesDot, full: boolean, p: Palette, a: Live): Item {
  const color = dot.today ? p.accent : p.dim;
  const draw = (text: NativeElement, width: number | null): NativeElement => {
    let el = h_flex()
      .flex_none()
      .gap(5)
      .items_center()
      .text_color(color)
      .tooltip(hoverText(dot.tip))
      .child(div().flex_none().size(6).rounded(3).bg(color))
      .child(text);
    if (width !== null) el = el.w(width);
    return touch("dates", el, dot.tip, setting, a, (on, cx) => on.open("dates", cx));
  };
  const key = "light-dates";
  const setting = "dates.dot";
  const priority = PRIORITY.dates;
  if (full)
    return {
      key,
      setting,
      priority,
      width: 6 + 5 + textWidth(dot.word),
      el: draw(div().child(dot.word), null),
    };
  const { name, rest } = dot.short;
  // Six letters and an ellipsis still say which day it is.
  const least = 6 + 5 + textWidth(name.length > 7 ? `${name.slice(0, 6)}…` : name);
  return {
    key,
    setting,
    priority,
    width: 6 + 5 + textWidth(`${name} ${rest}`),
    minWidth: least,
    el: draw(div().child(`${name} ${rest}`), null),
    // No wider than the name needs: room left over stays plain status bar.
    shrink: (w) =>
      draw(div().min_w(0).truncate().child(name), Math.min(w, 6 + 5 + textWidth(name))),
  };
}

/** Dim when all is well, the level's color otherwise. */
function quietColor(p: Palette, level: Level): Color {
  return level === "ok" || level === "idle" ? p.dim : levelColor(p, level);
}

function fuelItem(f: FuelModel, p: Palette, cfg: CockpitConfig, withReset: boolean, a: Live): Item {
  const color = levelColor(p, f.level);
  const pct = formatPercent(f.shownPct);
  const glide = cfg.strip.glide && !f.usedUp ? f.glide : null;
  const ends = cfg.strip.range ? f.ends : null;
  // Once it's used up, "back 14:41" says that already.
  const back = f.usedUp && ends !== null;
  const reset = withReset && f.resetShort !== null && !back ? `↻${f.resetShort}` : null;
  const tip = limitSaid(f);
  const setting = `strip.${f.id}`;
  const gauge = h_flex()
    .flex_none()
    .gap(INNER)
    .items_center()
    .tooltip(hoverText(tip))
    .child(div().child(f.short))
    .child(bar(`${idOf(f.id, a)}-bar`, 34, 4, f.fraction, color, p))
    .child(
      h_flex()
        .gap(INNER - 2)
        .items_center()
        .child(mono(pct, TEXT.strip, f.level === "ok" ? p.foreground : color))
        .when(glide !== null, (el) =>
          el.child(
            div()
              .text_size(TEXT.strip - 2)
              .text_color(glide?.mark === "on" ? p.ok : quietColor(p, glide?.level ?? "idle"))
              .child(glide?.symbol ?? ""),
          ),
        ),
    )
    .when(ends !== null, (el) =>
      el.child(
        mono(
          ends?.text ?? "",
          TEXT.strip,
          ends?.level === "idle" ? p.foreground : levelColor(p, ends?.level ?? "ok"),
        ),
      ),
    )
    .when(reset !== null, (el) =>
      el.child(
        div()
          .text_color(p.dim)
          .child(reset ?? ""),
      ),
    );
  return {
    key: f.id,
    setting,
    resets: reset !== null,
    priority: f.id === "fiveHour" ? PRIORITY.fiveHour : PRIORITY.sevenDay,
    width:
      textWidth(f.short) +
      INNER +
      34 +
      INNER +
      textWidth(pct, true) +
      (glide ? INNER - 2 + textWidth("▲") : 0) +
      (ends ? INNER + textWidth(ends.text, true) : 0) +
      (reset ? INNER + textWidth(reset) : 0),
    el: touch(f.id, gauge, tip, setting, a),
  };
}

/** The gauge that says what a light says, if it shows. */
function repeats(l: Light, m: Model, cfg: CockpitConfig): Pick<Item, "repeats"> {
  const s = cfg.strip;
  if (l.id === "context") return { repeats: "context" };
  const gauge = [s.fiveHour ? m.fiveHour : null, s.sevenDay ? m.sevenDay : null].find((f) =>
    l.id === "pace" ? runsOut(f) : l.id === "hold" && f?.ends?.text === l.word,
  );
  return gauge && s.range ? { repeats: gauge.id } : {};
}

function items(
  m: Model,
  cfg: CockpitConfig,
  p: Palette,
  withResets: boolean,
  a: Live,
  net: NetLight | null,
  dot: DatesDot | null,
): Item[] {
  const out: Item[] = [];
  const s = cfg.strip;

  if (s.speed) {
    const t = m.tape;
    const tip = speedSaid(t);
    const color = t.level === "crit" ? p.crit : t.level === "warn" ? p.warn : p.foreground;
    const gauge = tape({
      id: idOf("tape", a),
      width: 46,
      height: 5,
      fraction: t.fraction,
      level: t.level,
      p,
    });
    const setting = "strip.speed";
    const drawn = h_flex()
      .flex_none()
      .gap(INNER)
      .items_center()
      .tooltip(hoverText(tip))
      .child(icon("gauge", 13, p.muted))
      .child(
        t.limitFraction === null
          ? gauge
          : gauge.child(
              limitArrow(idOf("limit", a), 46, t.limitFraction, SIZE.limitArrowSmall, 6, p),
            ),
      )
      .child(
        h_flex()
          .items_center()
          .child(mono(t.label, TEXT.strip, color))
          .child(div().child(t.shortUnit)),
      );
    out.push({
      key: "speed",
      setting,
      priority: PRIORITY.speed,
      width: 13 + INNER + 46 + INNER + textWidth(t.label, true) + textWidth(t.shortUnit),
      el: touch("speed", drawn, tip, setting, a),
    });
  }

  if (s.fiveHour && m.fiveHour) {
    out.push(fuelItem(m.fiveHour, p, cfg, withResets && s.resetTimes, a));
  }

  // Without limits, what you spent stands in their place.
  if (s.fiveHour && m.spent) {
    const { today, outlook } = m.spent;
    const tip = outlookSaid(outlook);
    const setting = "strip.fiveHour";
    const drawn = h_flex()
      .flex_none()
      .gap(5)
      .items_center()
      .tooltip(hoverText(tip))
      .child(mono(today, TEXT.strip, p.foreground))
      .child(div().child("today"));
    out.push({
      key: "fiveHour",
      setting,
      priority: PRIORITY.fiveHour,
      width: textWidth(today, true) + 5 + textWidth("today"),
      el: touch("spent", drawn, tip, setting, a),
    });
  }

  if ((s.fiveHour || s.sevenDay) && !m.fiveHour && !m.sevenDay && m.connected === false) {
    out.push({
      key: "connect",
      setting: null,
      priority: PRIORITY.connect,
      width: 12 + 5 + textWidth("connect Claude"),
      el: touch(
        "connect",
        h_flex()
          .flex_none()
          .gap(5)
          .items_center()
          .text_color(p.accent)
          .tooltip("See your 5-hour and 7-day limits: connect Claude Code's status line")
          .child(icon("plug", 12, p.accent))
          .child("connect Claude"),
        "Connect Claude Code, to see your limits",
        null,
        a,
        (on, cx) => on.open(cfg.panel.setup ? "claude" : "settings/general", cx),
      ),
    });
  }

  if (s.sevenDay && m.sevenDay) {
    out.push(fuelItem(m.sevenDay, p, cfg, withResets && s.resetTimes, a));
  }

  if (s.context && m.context) {
    const c = m.context;
    const pct = formatPercent(c.pct);
    const tip = `Context${c.of ? ` of ${c.of}` : ""}: ${pct} full`;
    const setting = "strip.context";
    const drawn = h_flex()
      .flex_none()
      .gap(5)
      .items_center()
      .tooltip(tip)
      .child(div().child("ctx"))
      .child(mono(pct, TEXT.strip, c.level === "ok" ? p.foreground : levelColor(p, c.level)));
    out.push({
      key: "context",
      setting,
      priority: PRIORITY.context,
      width: textWidth("ctx") + 5 + textWidth(pct, true),
      el: touch("context", drawn, tip, setting, a),
    });
  }

  // Today's CO₂, off at first. Not there while the past month is being read.
  const co2 = cfg.co2.strip ? m.co2.view : null;
  if (co2) {
    const setting = "co2.strip";
    out.push({
      key: "co2",
      setting,
      priority: PRIORITY.co2,
      extra: true,
      width: textWidth("CO₂") + 5 + textWidth(co2.today, true),
      el: touch(
        "co2",
        h_flex()
          .flex_none()
          .gap(5)
          .items_center()
          .tooltip(hoverText(`An estimate: ${co2.todayTip}${clickTo("for the CO₂ page", a)}`))
          .child(div().child("CO₂"))
          .child(
            // Closer than a space, which is as wide as a digit here.
            h_flex()
              .gap(3)
              .children(co2.today.split(" ").map((t) => mono(t, TEXT.strip, p.foreground))),
          ),
        `CO₂ today: ${co2.today}. Opens the CO₂ page`,
        setting,
        a,
        (on, cx) => on.open("co2", cx),
      ),
    });
  }

  // Use it or lose it: a limit with much left, close to its reset. It stays
  // like a light (green) as the strip narrows, and shows when it's quiet too.
  if (m.spare) {
    const word = m.spare.label;
    const setting = "fuel.spare";
    const drawn = h_flex()
      .flex_none()
      .gap(5)
      .items_center()
      .tooltip(hoverText(m.spare.detail))
      .child(div().size(6).rounded(3).bg(p.ok))
      .child(div().text_color(p.ok).child(word));
    out.push({
      key: "light-spare",
      setting,
      priority: PRIORITY.light,
      width: 6 + 5 + textWidth(word),
      el: touch("spare", drawn, m.spare.detail, setting, a),
    });
  }

  // The network's own warning: apart from Claude's, with its own setting.
  if (net) {
    const color = levelColor(p, net.level);
    const { word } = net;
    const setting = "net.light";
    out.push({
      key: "light-net",
      setting,
      priority: PRIORITY.light,
      width: 6 + 5 + textWidth(word),
      el: touch(
        "light-net",
        h_flex()
          .flex_none()
          .gap(5)
          .items_center()
          .tooltip(hoverText(`${net.detail}${clickTo("for the Network page", a)}`))
          .child(div().size(6).rounded(3).bg(color))
          .child(div().text_color(color).child(word)),
        `Network: ${net.detail} Opens the Network page`,
        setting,
        a,
        (on, cx) => on.open("network", cx),
      ),
    });
  }

  // The calendars' dot shortens with the reset times, outlasts the 7-day
  // gauge, then shows its name alone, cut short if need be, before it goes.
  if (dot) out.push(dotItem(dot, withResets, p, a));

  if (s.lights) {
    for (const l of m.lights.filter((x) => x.on)) {
      const color = levelColor(p, l.level);
      const { word, action } = l;
      const setting = `lights.${l.id}`;
      const then = action
        ? clickTo(action.kind === "open" ? "to open the page" : "to go there", a)
        : "";
      const pill = h_flex()
        .flex_none()
        .gap(5)
        .items_center()
        .tooltip(hoverText(`${l.detail}${then}`))
        .child(div().size(6).rounded(3).bg(color))
        .child(div().text_color(color).child(word));
      out.push({
        key: `light-${l.id}`,
        setting,
        priority: PRIORITY.light,
        width: 6 + 5 + textWidth(word),
        ...repeats(l, m, cfg),
        el: touch(
          `light-${l.id}`,
          pill,
          lightSaid(l),
          setting,
          a,
          action ? (on) => on.act(action) : undefined,
        ),
      });
    }
  }
  return out;
}

/** The instruments to show: all of them, the smart one, or none while quiet. */
function pickItems(all: Item[], m: Model, cfg: CockpitConfig): Item[] {
  const isLight = (i: Item) => i.key.startsWith("light-") || i.key === "connect";
  if (m.quiet) return all.filter((i) => i.key.startsWith("light-"));
  if (cfg.strip.smart) return all.filter((i) => isLight(i) || i.key === m.smart);
  return all;
}

export interface Shown {
  /** The items there's room for, in their order. */
  items: NativeElement[];
  /** What else is on, but found no room, by its setting. */
  left: string[];
}

/** What's in the bar when it's this wide; for a picture of it without what takes the clicks. */
export function barItems(
  m: Model,
  cfg: CockpitConfig,
  p: Palette,
  width: number,
  a: Live,
  net: NetLight | null = null,
  dot: DatesDot | null = null,
): Shown {
  const fit = { gap: GAP, padding: PAD };
  const full = pickItems(items(m, cfg, p, true, a, net, dot), m, cfg);
  const compact = pickItems(items(m, cfg, p, false, a, net, dot), m, cfg);
  const shown = fitWithRepeats(full, compact, width, fit);
  // What's too wide comes off the one item that can shrink (the dates dot).
  const over = overflow(shown, width, fit);
  const has = new Set(shown.map((i) => i.key));
  const noRoom = full.filter((i) => i.repeats === undefined && !has.has(i.key));
  const noResets = full.some((i) => i.resets && has.has(i.key)) && !shown.some((i) => i.resets);
  return {
    items: [
      ...(shown.length === 0 || m.quiet ? [icon("gauge", 13, p.muted)] : []),
      ...(shown.length === 0 && !m.quiet ? [div().child("Cockpit")] : []),
      ...shown.map((i) =>
        over > 0 && i.shrink ? i.shrink(Math.max(i.minWidth ?? 0, i.width - over)) : i.el,
      ),
    ],
    left: [
      ...noRoom.flatMap((i) => (i.setting === null ? [] : [i.setting])),
      ...(noResets ? ["strip.resetTimes"] : []),
    ],
  };
}

export function renderStrip(
  m: Model,
  cfg: CockpitConfig,
  p: Palette,
  width: number,
  a: StripActions,
  net: NetLight | null = null,
  dot: DatesDot | null = null,
): NativeElement {
  const { items: content } = barItems(m, cfg, p, width, a, net, dot);

  // The instruments sit at the block's right end, a divider just before them;
  // room they don't need stays plain status bar, like the gap in Herdr's own.
  return h_flex()
    .id("cockpit-strip")
    .size_full()
    .justify_end()
    .items_center()
    .overflow_hidden()
    .bg(p.chrome)
    .border_t(1)
    .border_color(p.border)
    .text_size(TEXT.strip)
    .text_color(p.muted)
    .child(
      h_flex()
        .id("cockpit-instruments")
        .h_full()
        .flex_none()
        .pl(PAD)
        .pr(PAD)
        .gap(GAP)
        .items_center()
        .border_l(1)
        .border_color(p.border)
        .cursor_pointer()
        .hover((st) => st.bg(p.hover))
        .on_click((_e, cx) => a.open("claude", cx))
        .child(unseen("cockpit", "Open Cockpit", (cx) => a.open("claude", cx)))
        .children(content),
    );
}
