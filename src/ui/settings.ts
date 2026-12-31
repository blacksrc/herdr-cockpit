// Settings, inside the panel: a list of groups, one for each thing Cockpit
// shows, and a page for each with its switches and choices. Connecting Claude
// Code, the status bar and updates are on General. Every change is saved to
// config.json at once; what the screen doesn't show can be set in that file.

import { div, type Context, type NativeElement } from "gpui-kit";
import { h_flex, Scrollbar, v_flex } from "gpui-base";
import {
  fieldFor,
  getAt,
  SETTINGS_GROUPS,
  type Choice,
  type CockpitConfig,
  type Field,
  type SettingsGroup,
} from "../core/config.ts";
import { stackChoices } from "../core/fit.ts";
import { PAGE_NAMES, type Page } from "../core/pages.ts";
import {
  sampleState,
  SPEED_STYLES,
  styleInfo,
  SURPRISE,
  type SpeedStyle,
  type StyleInfo,
} from "../core/scenes.ts";
import type { ConnectState } from "../host/hub.ts";
import type { UpdateInfo } from "../host/update.ts";
import { formatMoment, hoverText } from "../core/format.ts";
import { listed, told } from "../core/spoken.ts";
import { aloud, control } from "./controls.ts";
import { Lines } from "./lines.ts";
import {
  button,
  icon,
  iconButton,
  mono,
  pageBox,
  pageMenu,
  pageTitle,
  sectionTitle,
  segmented,
  tape,
  toggle,
  topBar,
  UPDATE_WAITS,
  updateDot,
} from "./parts.ts";
import { scene } from "./scenes.ts";
import type { Stills } from "./stills.ts";
import { alpha, type Palette } from "./theme.ts";
import { RADIUS, SIZE, SPACE, TEXT } from "./tokens.ts";

export interface SettingsActions {
  /** Shows another page: from the menu, a group, or the list of them. */
  go(page: Page, cx: Context): void;
  /** Null in a dialog, which closes with Esc. */
  close: ((cx: Context) => void) | null;
  set(cx: Context, path: string, value: unknown): void;
  reset(cx: Context): void;
  prepare(cx: Context, action: "connect" | "disconnect"): void;
  apply(cx: Context): void;
  cancel(cx: Context): void;
  addToStatusBar(cx: Context): void;
  removeFromStatusBar(cx: Context): void;
  /** Asks GitHub now; with `install`, installs a newer version too. */
  checkUpdates(cx: Context, install: boolean): void;
  /** Opens the release notes. */
  whatsNew(cx: Context): void;
  /** Writes dates.json with an example date, for Settings → Dates. */
  createDates(cx: Context): void;
  copyDatesPath(cx: Context): void;
}

/** Your own dates, for Settings → Dates. */
export interface OwnDatesInfo {
  file: string;
  exists: boolean;
  /** The dates in it that work. */
  count: number;
  problems: readonly string[];
  /** Its path was copied a moment ago. */
  copied: boolean;
}

export interface PlacementInfo {
  /** Cockpit's strip is in the layout showing now. */
  placed: boolean;
  /** The layout showing now. */
  layout: string;
  note: { text: string; ok: boolean } | null;
  busy: boolean;
}

export interface SettingsInfo {
  config: CockpitConfig;
  warnings: readonly string[];
  connect: ConnectState;
  connected: boolean | null;
  configFile: string;
  placement: PlacementInfo;
  /** The group that's open; null for the list of them. */
  group: SettingsGroup | null;
  update: UpdateInfo;
  /** A Cockpit update waits for a click, or failed: a dot on Settings in the menu, and on General. */
  updateWaiting: boolean;
  /** What "Surprise me" shows today. */
  surprise: SpeedStyle;
  /** Keeps the looks' pictures. */
  stills: Stills | null;
  ownDates: OwnDatesInfo;
}

/** How big the page is. Its content scrolls, and a scroll area needs a set height. */
export interface SettingsSize {
  width: number;
  /** In the column at the side, which it fills. */
  fills: boolean;
  /** Null until its content was measured: then the page is as tall as that. */
  height: number | null;
  /** The most there's room for. */
  room: number;
  /** There's more than fits: a bar beside it says so. */
  scrolls: boolean;
  /** Told how tall a line of its content is, window px, and how many there are. */
  measured: (line: number, height: number, lines: number, cx: Context) => void;
}

function label(f: Field, p: Palette): NativeElement {
  return v_flex()
    .flex_1()
    .min_w(0)
    .gap(2)
    .child(div().text_size(TEXT.body).text_color(p.foreground).child(f.label))
    .when(f.hint !== undefined, (el) =>
      el.child(
        div()
          .text_size(TEXT.meta)
          .text_color(p.muted)
          .whitespace_normal()
          .child(f.hint ?? ""),
      ),
    );
}

/** What a tile's picture shows: a speed that's fine, and the limit further on. */
const SAMPLE = { fraction: 0.62, limitFraction: 0.82, energy: 0.62 } as const;
const TILES_A_ROW = 4;
const TILE_HEIGHT = 32;

/** The line around something to pick: stronger around the picked one. */
function ring(picked: boolean, p: Palette): NativeElement {
  return div()
    .absolute()
    .inset_0()
    .rounded(RADIUS.md)
    .when(picked, (el) => el.border_2().border_color(p.accent))
    .when(!picked, (el) => el.border_1().border_color(p.border));
}

/** A look of the speed bar: a small picture of it, its name under it, and a ring around the picked one. */
function styleTile(
  look: StyleInfo,
  picked: boolean,
  moves: boolean,
  width: number,
  p: Palette,
  stills: Stills | null,
  onPick: (cx: Context) => void,
): NativeElement {
  const id = `style-${look.id}`;
  const draw = (): NativeElement =>
    scene(look.id, {
      ...SAMPLE,
      id: `${id}-scene`,
      width,
      height: TILE_HEIGHT,
      state: sampleState(picked && moves),
      behind: p.popover,
      p,
    }) ??
    h_flex()
      .size_full()
      .rounded(RADIUS.md)
      .bg(p.hover)
      .items_center()
      .justify_center()
      .child(
        tape({
          id: `${id}-tape`,
          fraction: SAMPLE.fraction,
          width: width - SPACE.md * 2,
          height: SIZE.tape - 2,
          level: "ok",
          p,
        }),
      );
  const picture =
    stills?.picture(look.id, `${width} ${picked && moves} ${JSON.stringify(p)}`, draw) ?? draw();
  return control(
    id,
    v_flex()
      .w(width)
      .gap(SPACE.xs)
      .items_center()
      .tooltip(hoverText(look.about))
      .text_size(TEXT.meta)
      .text_color(picked ? p.foreground : p.muted)
      .when(picked, (el) => el.font_medium())
      .hover((s) => s.text_color(p.foreground))
      .child(div().relative().w(width).h(TILE_HEIGHT).child(picture).child(ring(picked, p)))
      .child(look.name),
    {
      name: `Speed bar: ${told(look.name, look.about)}`,
      picked,
      group: "styles",
      across: TILES_A_ROW,
    },
    onPick,
  );
}

/** Another look every day: a row under the looks, as wide as one of theirs. */
function surpriseRow(
  today: SpeedStyle,
  picked: boolean,
  width: number,
  p: Palette,
  onPick: (cx: Context) => void,
): NativeElement {
  const { id, name, about } = SURPRISE;
  const note = picked ? `today it's ${styleInfo(today).name}` : "another look every day";
  return control(
    `style-${id}`,
    h_flex()
      .w(width)
      .h(TILE_HEIGHT)
      .gap(SPACE.md)
      .items_center()
      .justify_center()
      .rounded(RADIUS.md)
      .bg(p.hover)
      .tooltip(hoverText(about))
      .text_size(TEXT.meta)
      .text_color(picked ? p.foreground : p.muted)
      .hover((s) => s.text_color(p.foreground))
      .child(icon("question", SIZE.icon, picked ? p.accent : p.muted))
      .child(
        h_flex()
          .gap(SPACE.xs)
          .child(
            div()
              .when(picked, (el) => el.font_medium())
              .child(name),
          )
          .child(div().text_color(p.dim).child(`· ${note}`)),
      )
      .child(ring(picked, p)),
    {
      name: `Speed bar: ${told(listed(name, note), about)}`,
      picked,
      group: "styles",
      across: TILES_A_ROW,
    },
    onPick,
  );
}

/** The calendars: a small button each, since a row for each would be a very long page. */
function calendarButtons(
  paths: readonly string[],
  cfg: CockpitConfig,
  p: Palette,
  a: SettingsActions,
): NativeElement {
  const on = (path: string): boolean => getAt(cfg, path) === true;
  const picked = paths.filter(on).length;
  const sum = `${picked === 0 ? "None" : picked} picked.`;
  return v_flex()
    .id("calendars")
    .py(SPACE.sm)
    .gap(SPACE.md)
    .child(
      div()
        .text_size(TEXT.meta)
        .text_color(p.muted)
        .whitespace_normal()
        .child(`${sum} Hover one to see what's in it.`)
        .child(aloud("calendars", "paragraph", sum)),
    )
    .child(
      h_flex()
        .flex_wrap()
        .gap(SPACE.sm)
        .children(
          paths.flatMap((path) => {
            const f = fieldFor(path);
            return f ? [calendarButton(f, on(path), p, (cx) => a.set(cx, path, !on(path)))] : [];
          }),
        ),
    );
}

/** One of them: tinted, with a line in the accent around it, while its calendar shows. */
function calendarButton(
  f: Field,
  on: boolean,
  p: Palette,
  onPick: (cx: Context) => void,
): NativeElement {
  return control(
    `set-${f.path}`,
    div()
      .flex_none()
      .px(SPACE.md + 2)
      .py(SPACE.xs - 1)
      .rounded(RADIUS.md)
      .border_1()
      .border_color(on ? p.accent : p.border)
      .bg(on ? alpha(p.accent, "26") : p.raised)
      .text_size(TEXT.meta + 0.5)
      .text_color(on ? p.foreground : p.muted)
      .whitespace_nowrap()
      .tooltip(hoverText(f.help))
      .hover((s) => s.text_color(p.foreground))
      .child(f.label),
    { name: `${f.label} calendar: ${f.help}`, ticked: on, group: "calendars" },
    onPick,
  );
}

function fieldRow(
  f: Field,
  info: SettingsInfo,
  inner: number,
  p: Palette,
  a: SettingsActions,
): NativeElement | null {
  const cfg = info.config;
  const value = getAt(cfg, f.path);
  const row = h_flex()
    .id(`row-${f.path}`)
    .min_h(36)
    .py(SPACE.sm)
    .gap(SPACE.lg)
    .items_center()
    .tooltip(hoverText(f.help))
    .child(label(f, p));
  if (f.control.kind === "switch") {
    return row.child(
      toggle(`set-${f.path}`, `${f.label}: ${f.hint ?? f.help}`, value === true, p, (cx) =>
        a.set(cx, f.path, value !== true),
      ),
    );
  }
  if (f.control.kind === "choice") {
    const choices = segmented(
      `set-${f.path}`,
      f.label,
      f.control.choices,
      value,
      p,
      (v: Choice["value"], cx) => a.set(cx, f.path, v),
    );
    // A wide row of choices squeezes its label into a column of short lines:
    // put it under the label instead.
    const labels = f.control.choices.map((c) => c.label);
    const hint = f.hint === undefined ? [] : [aloud(f.path, "paragraph", `${f.label}: ${f.hint}`)];
    if (stackChoices(f.label, f.hint, labels, inner)) {
      return v_flex()
        .id(`row-${f.path}`)
        .py(SPACE.sm)
        .gap(SPACE.md)
        .tooltip(hoverText(f.help))
        .children(hint)
        .child(label(f, p))
        .child(h_flex().child(choices));
    }
    return row.children(hint).child(choices);
  }
  if (f.control.kind === "styles") {
    const moves = cfg.animation !== "off";
    const between = SPACE.md * (TILES_A_ROW - 1);
    const width = Math.floor((inner - between) / TILES_A_ROW);
    const whole = TILES_A_ROW * width + between;
    // No tooltip on the whole of it: each look has its own.
    return v_flex()
      .id(`row-${f.path}`)
      .py(SPACE.sm)
      .gap(SPACE.md)
      .child(h_flex().id(`about-${f.path}`).tooltip(hoverText(f.help)).child(label(f, p)))
      .child(
        h_flex()
          .flex_wrap()
          .gap(SPACE.md)
          .children(
            SPEED_STYLES.map((look) =>
              styleTile(look, look.id === value, moves, width, p, info.stills, (cx) =>
                a.set(cx, f.path, look.id),
              ),
            ),
          ),
      )
      .child(
        surpriseRow(info.surprise, value === SURPRISE.id, whole, p, (cx) =>
          a.set(cx, f.path, SURPRISE.id),
        ),
      );
  }
  return null;
}

function claudeCard(info: SettingsInfo, p: Palette, a: SettingsActions): NativeElement {
  const { connect: c, connected } = info;
  const status =
    connected === true
      ? "Claude Code is connected"
      : connected === false
        ? "Claude Code isn't connected"
        : "Looking for Claude Code…";
  const explain =
    connected === true
      ? "Each session's status line passes through cockpit-tap, which saves its usage numbers for Cockpit and prints exactly what your own status line prints."
      : "Cockpit reads your 5-hour and 7-day limits from Claude Code's status line. Connecting puts a small pass-through in front of yours in settings.json; it looks the same, and a backup is kept.";
  const pending = c.pending;
  const line = (tag: string, text: string | null, none: string) =>
    h_flex()
      .gap(SPACE.md)
      .items_end()
      .child(div().w(36).flex_none().text_size(TEXT.meta).text_color(p.dim).child(tag))
      .child(
        mono(text ?? none, TEXT.meta, text ? p.foreground : p.dim)
          .flex_1()
          .min_w(0)
          .truncate()
          .tooltip(hoverText(text ?? none)),
      );

  return v_flex()
    .id("claude-card")
    .gap(SPACE.md)
    .p(SPACE.lg)
    .rounded(RADIUS.lg)
    .bg(p.raised)
    .child(
      h_flex()
        .min_h(SIZE.button)
        .gap(SPACE.md)
        .items_center()
        .child(
          div()
            .size(8)
            .flex_none()
            .rounded(4)
            .bg(connected === true ? p.ok : p.dim),
        )
        .child(
          div()
            .flex_1()
            .min_w(0)
            .text_size(TEXT.body)
            .font_medium()
            .child(status)
            .child(aloud("claude", "paragraph", told(status, explain))),
        )
        .when(!pending && !c.busy && connected !== null, (el) =>
          el.child(
            connected
              ? button(
                  "disconnect",
                  "Disconnect…",
                  "quiet",
                  p,
                  (cx) => a.prepare(cx, "disconnect"),
                  "Disconnect Claude Code. Shows the change first",
                )
              : button(
                  "connect",
                  "Connect…",
                  "solid",
                  p,
                  (cx) => a.prepare(cx, "connect"),
                  "Connect Claude Code. Shows the change first",
                ),
          ),
        ),
    )
    .child(div().text_size(TEXT.meta).text_color(p.muted).whitespace_normal().child(explain))
    .when(pending !== null, (el) =>
      el.child(
        v_flex()
          .id("connect-preview")
          .gap(SPACE.sm)
          .p(SPACE.md + 2)
          .rounded(RADIUS.md)
          .bg(p.popover)
          .child(
            aloud(
              "change",
              "paragraph",
              told(
                `The change to statusLine in ${pending?.path ?? ""}`,
                `Now: ${pending?.before ?? "no status line"}`,
                `After: ${pending?.after ?? "no status line"}`,
              ),
            ),
          )
          .child(
            div()
              .text_size(TEXT.meta)
              .text_color(p.muted)
              .truncate()
              .tooltip(pending?.path ?? "")
              .child(`statusLine in ${pending?.path ?? ""}`),
          )
          .child(line("now", pending?.before ?? null, "no status line"))
          .child(line("after", pending?.after ?? null, "no status line"))
          .child(
            h_flex()
              .gap(SPACE.md)
              .justify_end()
              .pt(SPACE.xs)
              .child(
                button("cancel", "Cancel", "quiet", p, (cx) => a.cancel(cx), "Cancel this change"),
              )
              .child(
                button(
                  "apply",
                  pending?.action === "disconnect" ? "Disconnect" : "Connect",
                  pending?.action === "disconnect" ? "danger" : "solid",
                  p,
                  (cx) => a.apply(cx),
                  `${pending?.action === "disconnect" ? "Disconnect" : "Connect"} Claude Code now`,
                ),
              ),
          ),
      ),
    )
    .when(c.message !== null, (el) =>
      el.child(
        div()
          .text_size(TEXT.meta)
          .text_color(c.error ? p.crit : p.ok)
          .whitespace_normal()
          .child(c.message ?? "")
          .child(aloud("claude-message", "paragraph", c.message ?? "")),
      ),
    );
}

function statusBarCard(s: PlacementInfo, p: Palette, a: SettingsActions): NativeElement {
  const status = s.placed ? "Cockpit is in your status bar" : "Cockpit isn't in your status bar";
  const explain = s.placed
    ? `In the layout "${s.layout}". Remove puts its status bar back as it was; the panel still opens from the palette.`
    : "At its right end, next to Herdr's own status. On one of Herdr's own layouts, Cockpit goes into a copy of it.";
  return v_flex()
    .id("status-bar-card")
    .gap(SPACE.md)
    .p(SPACE.lg)
    .rounded(RADIUS.lg)
    .bg(p.raised)
    .child(
      h_flex()
        .min_h(SIZE.button)
        .gap(SPACE.md)
        .items_center()
        .child(
          div()
            .size(8)
            .flex_none()
            .rounded(4)
            .bg(s.placed ? p.ok : p.dim),
        )
        .child(
          div()
            .flex_1()
            .min_w(0)
            .text_size(TEXT.body)
            .font_medium()
            .child(status)
            .child(aloud("strip", "paragraph", told(status, explain))),
        )
        .child(
          s.placed
            ? button(
                "remove-strip",
                "Remove",
                "quiet",
                p,
                (cx) => a.removeFromStatusBar(cx),
                "Remove Cockpit from the status bar",
              )
            : button(
                "add-strip",
                s.busy ? "Adding…" : "Add to status bar",
                "solid",
                p,
                (cx) => {
                  if (!s.busy) a.addToStatusBar(cx);
                },
                s.busy ? "Adding Cockpit to the status bar" : "Add Cockpit to the status bar",
              ),
        ),
    )
    .child(div().text_size(TEXT.meta).text_color(p.muted).whitespace_normal().child(explain))
    .when(s.note !== null, (el) =>
      el.child(
        div()
          .text_size(TEXT.meta)
          .text_color(s.note?.ok ? p.ok : p.crit)
          .whitespace_normal()
          .child(s.note?.text ?? "")
          .child(aloud("strip-note", "paragraph", s.note?.text ?? "")),
      ),
    );
}

/** What the update card says, and its dot, for the updater's state. */
function updateWords(
  u: UpdateInfo,
  cfg: CockpitConfig,
): { title: string; line: string; level: "ok" | "warn" | "crit" | "idle" } {
  const title = u.version ? `Cockpit ${u.version}` : "Cockpit";
  const now = Date.now() / 1000;
  const checked = u.checkedAt
    ? ` · checked ${formatMoment(u.checkedAt / 1000, now, cfg.display.clock)}`
    : "";
  const latest = u.latest;
  if (u.dev) {
    return {
      title,
      line: latest
        ? `${latest.version} is out. This copy is linked for development, so it doesn't update itself.`
        : `This copy is linked for development, so it doesn't update itself${checked}.`,
      level: latest ? "warn" : "idle",
    };
  }
  switch (u.status) {
    case "starting":
      return { title, line: "Looking at this copy…", level: "idle" };
    case "checking":
      return { title, line: "Asking GitHub for a newer version…", level: "idle" };
    case "none":
      return { title, line: `No releases yet${checked}.`, level: "idle" };
    case "available":
      return {
        title,
        line: `${latest?.version ?? "A newer version"} is out${latest?.summary ? `: ${latest.summary}` : "."}`,
        level: "warn",
      };
    case "installing":
      return { title, line: `Installing ${latest?.version ?? "the new version"}…`, level: "idle" };
    case "updated":
      return {
        title,
        line: u.updatedFrom ? `Updated from ${u.updatedFrom}${checked}.` : `Up to date${checked}.`,
        level: "ok",
      };
    case "failed":
      return {
        title,
        line: `Couldn't update to ${u.failedVersion ?? "the new version"}: ${u.error ?? "it failed"}.`,
        level: "crit",
      };
    case "unreachable":
      return { title, line: "Couldn't reach GitHub; it tries again in an hour.", level: "idle" };
    default:
      return { title, line: `Up to date${checked}.`, level: "ok" };
  }
}

function updateCard(
  u: UpdateInfo,
  cfg: CockpitConfig,
  p: Palette,
  a: SettingsActions,
): NativeElement {
  const words = updateWords(u, cfg);
  const busy = u.status === "checking" || u.status === "installing" || u.status === "starting";
  const install = !u.dev && (u.status === "available" || u.status === "failed");
  const notes = u.notesUrl !== null || u.latest !== null;
  const dot =
    words.level === "ok"
      ? p.ok
      : words.level === "warn"
        ? p.warn
        : words.level === "crit"
          ? p.crit
          : p.dim;
  return v_flex()
    .id("update-card")
    .gap(SPACE.md)
    .p(SPACE.lg)
    .rounded(RADIUS.lg)
    .bg(p.raised)
    .child(
      h_flex()
        .min_h(SIZE.button)
        .gap(SPACE.md)
        .items_center()
        .child(div().size(8).flex_none().rounded(4).bg(dot))
        .child(
          div()
            .flex_1()
            .min_w(0)
            .text_size(TEXT.body)
            .font_medium()
            .child(words.title)
            .child(aloud("update", "paragraph", told(words.title, words.line))),
        )
        .when(notes && !busy, (el) =>
          el.child(
            button(
              "whats-new",
              "What's new",
              "quiet",
              p,
              (cx) => a.whatsNew(cx),
              "What's new: opens the release notes in your browser",
            ),
          ),
        )
        .when(!busy, (el) =>
          el.child(
            install
              ? button(
                  "update-now",
                  u.status === "failed" ? "Try again" : "Update now",
                  "solid",
                  p,
                  (cx) => a.checkUpdates(cx, true),
                  u.status === "failed" ? "Try the update again" : "Update Cockpit now",
                )
              : button(
                  "check-updates",
                  "Check now",
                  "quiet",
                  p,
                  (cx) => a.checkUpdates(cx, false),
                  "Check for updates now",
                ),
          ),
        ),
    )
    .child(
      div()
        .text_size(TEXT.meta)
        .text_color(words.level === "crit" ? p.crit : p.muted)
        .whitespace_normal()
        .child(words.line),
    );
}

/** Settings → Dates: where your own dates go, and what's wrong with them. */
function ownDatesCard(o: OwnDatesInfo, p: Palette, a: SettingsActions): NativeElement {
  const count =
    o.count === 0
      ? "No dates in it that work yet."
      : o.count === 1
        ? "One date in it."
        : `${o.count} dates in it.`;
  const about =
    "Birthdays and other days of your own go in dates.json, next to config.json, and show as a lane called Mine. They stay on this computer, and edits apply at once.";
  const note = (id: string, text: string) =>
    div()
      .id(id)
      .text_size(TEXT.meta)
      .text_color(p.warn)
      .whitespace_normal()
      .child(text)
      .child(aloud(id, "list_item", text));
  return v_flex()
    .id("own-dates")
    .gap(SPACE.md)
    .child(sectionTitle("Your own dates", p))
    .child(
      div()
        .text_size(TEXT.meta)
        .text_color(p.muted)
        .whitespace_normal()
        .child(about)
        .child(aloud("own-dates", "paragraph", told(about, o.exists && `${count} ${o.file}`))),
    )
    .when(o.exists, (el) =>
      el.child(mono(o.file, TEXT.meta, p.dim).truncate().tooltip(o.file)).child(
        h_flex()
          .gap(SPACE.md)
          .items_center()
          .child(div().flex_1().min_w(0).text_size(TEXT.meta).text_color(p.muted).child(count))
          .child(
            button(
              "copy-dates-path",
              o.copied ? "Copied" : "Copy path",
              "quiet",
              p,
              (cx) => a.copyDatesPath(cx),
              o.copied ? "Copied" : "Copy the path of dates.json",
            ),
          ),
      ),
    )
    .when(!o.exists, (el) =>
      el.child(
        h_flex().child(
          button("create-dates", "Create dates.json", "quiet", p, (cx) => a.createDates(cx)),
        ),
      ),
    )
    .when(o.problems.length > 0, (el) =>
      el.child(
        v_flex()
          .id("own-dates-problems")
          .gap(SPACE.xs)
          .child(
            div()
              .text_size(TEXT.section)
              .font_medium()
              .text_color(p.warn)
              .child("Problems in dates.json")
              .child(aloud("title", "heading", "Problems in dates.json")),
          )
          .children(o.problems.map((w, i) => note(`own-dates-problem-${i}`, w))),
      ),
    );
}

/** What's wrong in config.json: on the list, where the line about it on Claude's page leads, and on General. */
function problems(warnings: readonly string[], p: Palette): NativeElement {
  return v_flex()
    .id("warnings")
    .gap(SPACE.xs)
    .child(
      div()
        .text_size(TEXT.section)
        .font_medium()
        .text_color(p.warn)
        .child("Problems in config.json")
        .child(aloud("title", "heading", "Problems in config.json")),
    )
    .children(
      warnings.map((w, i) =>
        div()
          .id(`warning-${i}`)
          .text_size(TEXT.meta)
          .text_color(p.warn)
          .whitespace_normal()
          .child(w)
          .child(aloud(`warning-${i}`, "list_item", w)),
      ),
    );
}

/** General's foot: where the file is, what only it has, and Reset. */
function fileNote(info: SettingsInfo, p: Palette, a: SettingsActions): NativeElement {
  const about =
    "A few settings are only in config.json: Claude Code's folder, and how Cockpit learns the speed limit. Edits there apply at once. Reset keeps the old file as config.old.json.";
  return v_flex()
    .id("file-note")
    .gap(SPACE.md)
    .pt(SPACE.md)
    .border_t(1)
    .border_color(p.border)
    .child(
      div()
        .text_size(TEXT.meta)
        .text_color(p.muted)
        .whitespace_normal()
        .child(about)
        .child(aloud("file", "paragraph", told(about, info.configFile))),
    )
    .child(mono(info.configFile, TEXT.meta, p.dim).truncate().tooltip(info.configFile))
    .child(
      h_flex().child(
        button(
          "reset",
          "Reset to defaults",
          "quiet",
          p,
          (cx) => a.reset(cx),
          "Reset all settings to their defaults",
        ),
      ),
    );
}

/** Settings' first page: its groups, each with a line on what's in it. */
function groupList(lines: Lines, info: SettingsInfo, p: Palette, a: SettingsActions): void {
  // Each reaches from edge to edge.
  const reach = SIZE.pad;
  for (const [i, g] of SETTINGS_GROUPS.entries()) {
    const dot = g.id === "general" && info.updateWaiting;
    lines.add(
      control(
        `group-${g.id}`,
        h_flex()
          .px(SIZE.pad)
          .py(SPACE.md)
          .gap(SPACE.md)
          .items_center()
          .when(i > 0, (el) => el.border_t(1).border_color(p.border))
          .hover((s) => s.bg(p.hover))
          .when(dot, (el) => el.tooltip(hoverText(UPDATE_WAITS)))
          .child(
            v_flex()
              .flex_1()
              .min_w(0)
              .gap(2)
              .child(div().text_size(TEXT.body).font_medium().child(g.label))
              .child(div().text_size(TEXT.meta).text_color(p.muted).child(g.about)),
          )
          .when(dot, (el) => el.child(updateDot(p)))
          .child(icon("forward", SIZE.icon, p.dim)),
        told(listed(g.label, g.about), dot && UPDATE_WAITS),
        (cx) => a.go(`settings/${g.id}`, cx),
      ),
      0,
      reach,
    );
  }
  if (info.warnings.length > 0)
    lines.add(
      div()
        .px(SIZE.pad)
        .py(SIZE.pad)
        .border_t(1)
        .border_color(p.border)
        .child(problems(info.warnings, p)),
      0,
      reach,
    );
}

/** One group: its settings by where they show, with the cards that belong there. */
function groupPage(
  lines: Lines,
  group: (typeof SETTINGS_GROUPS)[number],
  info: SettingsInfo,
  inner: number,
  p: Palette,
  a: SettingsActions,
): void {
  const general = group.id === "general";
  if (general) {
    lines.add(claudeCard(info, p, a));
    lines.add(statusBarCard(info.placement, p, a));
  }
  for (const part of group.parts) {
    const rows =
      part.title === "Calendars"
        ? [() => calendarButtons(part.settings, info.config, p, a)]
        : part.settings.map((path) => () => {
            const field = fieldFor(path);
            return field ? fieldRow(field, info, inner, p, a) : null;
          });
    if (part.title === "Updates")
      rows.unshift(() =>
        div()
          .pt(SPACE.xs)
          .pb(SPACE.sm)
          .child(updateCard(info.update, info.config, p, a)),
      );
    // Its title is on its first line.
    let title: NativeElement | null = sectionTitle(part.title, p);
    for (const row of rows) {
      const el = row();
      if (el === null) continue;
      if (title === null) lines.add(el, 0);
      else lines.add(v_flex().child(title).child(el));
      title = null;
    }
  }
  if (group.id === "dates") lines.add(ownDatesCard(info.ownDates, p, a));
  if (!general) return;
  if (info.warnings.length > 0) lines.add(problems(info.warnings, p));
  lines.add(fileNote(info, p, a));
}

/** Settings: the list of its groups, or one of them with an arrow back to the list. */
export function renderSettings(
  info: SettingsInfo,
  p: Palette,
  a: SettingsActions,
  size: SettingsSize,
): NativeElement {
  const { fills, height } = size;
  // The column's height is set by itself; a window's once its content was measured.
  const scrollable = fills || height !== null;
  const group = SETTINGS_GROUPS.find((g) => g.id === info.group);
  const title = group
    ? h_flex()
        .gap(SPACE.xs)
        .items_center()
        // The arrow, not the button around it, lines up with what's below.
        .ml(-SPACE.sm)
        .child(
          iconButton("back", "back", "All settings", p, (cx) => a.go("settings", cx), {
            name: "All settings",
            back: true,
          }),
        )
        .child(pageTitle(group.label))
    : pageTitle(PAGE_NAMES.settings);
  const top = topBar("settings-header", title, [div().flex_1()], a.close, p);
  // Named after what they show, so another group starts at its top.
  const id = `settings-body-${group?.id ?? "groups"}`;
  const lines = new Lines({
    scrolls: scrollable,
    pad: group ? SIZE.pad : 0,
    sized: { id, told: size.measured },
  });
  if (group) groupPage(lines, group, info, size.width - SIZE.pad * 2, p, a);
  else groupList(lines, info, p, a);

  return pageBox("cockpit-settings", fills, p)
    .when(!scrollable, (el) => el.max_h(size.room))
    .when(!fills && height !== null, (el) => el.h(height ?? size.room))
    .child(top)
    .child(
      scrollable
        ? v_flex()
            .relative()
            .min_h(0)
            .flex_1()
            .child(lines.into(v_flex().id(id).size_full().overflow_y_scroll()))
            .when(size.scrolls, (el) =>
              el.child(Scrollbar.vertical(id).mode("always").absolute().inset_0()),
            )
        : lines.into(v_flex().min_h(0).flex_initial().overflow_hidden()),
    )
    .child(pageMenu("settings", info.updateWaiting, p, (page, cx) => a.go(page, cx)));
}
