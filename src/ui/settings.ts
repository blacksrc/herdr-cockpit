// Settings, inside the panel: connecting Claude Code, a switch for every
// instrument, and the other options. Every change is saved to config.json at
// once; what the screen doesn't show can be set in that file.

import { div, type Context, type NativeElement } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import {
  getAt,
  sections,
  SETTINGS_TABS,
  type Choice,
  type CockpitConfig,
  type Field,
  type SettingsTab,
} from "../core/config.ts";
import { stackChoices } from "../core/fit.ts";
import type { ConnectState } from "../host/hub.ts";
import type { UpdateInfo } from "../host/update.ts";
import { formatMoment } from "../core/format.ts";
import { button, iconButton, mono, sectionTitle, segmented, toggle } from "./parts.ts";
import { type Palette } from "./theme.ts";
import { RADIUS, SIZE, SPACE, TEXT } from "./tokens.ts";

export interface SettingsActions {
  back(cx: Context): void;
  tab(tab: SettingsTab, cx: Context): void;
  /** Null when the panel isn't a window (a dialog closes with Esc). */
  close: (() => void) | null;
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
  tab: SettingsTab;
  update: UpdateInfo;
  ownDates: OwnDatesInfo;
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

function fieldRow(
  f: Field,
  cfg: CockpitConfig,
  p: Palette,
  a: SettingsActions,
): NativeElement | null {
  const value = getAt(cfg, f.path);
  const row = h_flex()
    .id(`row-${f.path}`)
    .min_h(36)
    .py(SPACE.sm)
    .gap(SPACE.lg)
    .items_center()
    .tooltip(f.help)
    .child(label(f, p));
  if (f.control.kind === "switch") {
    return row.child(
      toggle(`set-${f.path}`, value === true, p, (cx) => a.set(cx, f.path, value !== true)),
    );
  }
  if (f.control.kind === "choice") {
    const choices = segmented(
      `set-${f.path}`,
      f.control.choices,
      value,
      p,
      (v: Choice["value"], cx) => a.set(cx, f.path, v),
    );
    // A wide row of choices squeezes its label into a column of short lines:
    // put it under the label instead.
    const labels = f.control.choices.map((c) => c.label);
    if (stackChoices(f.label, f.hint !== undefined, labels, SIZE.panelWidth - SIZE.pad * 2)) {
      return v_flex()
        .id(`row-${f.path}`)
        .py(SPACE.sm)
        .gap(SPACE.md)
        .tooltip(f.help)
        .child(label(f, p))
        .child(h_flex().child(choices));
    }
    return row.child(choices);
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
          .tooltip(text ?? none),
      );

  return v_flex()
    .id("claude-card")
    .gap(SPACE.md)
    .p(SPACE.lg)
    .rounded(RADIUS.lg)
    .bg(p.raised)
    .child(
      h_flex()
        .gap(SPACE.md)
        .items_center()
        .child(
          div()
            .size(8)
            .flex_none()
            .rounded(4)
            .bg(connected === true ? p.ok : p.dim),
        )
        .child(div().flex_1().min_w(0).text_size(TEXT.body).font_medium().child(status))
        .when(!pending && !c.busy && connected !== null, (el) =>
          el.child(
            connected
              ? button("disconnect", "Disconnect…", "quiet", p, (cx) => a.prepare(cx, "disconnect"))
              : button("connect", "Connect…", "solid", p, (cx) => a.prepare(cx, "connect")),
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
              .child(button("cancel", "Cancel", "quiet", p, (cx) => a.cancel(cx)))
              .child(
                button(
                  "apply",
                  pending?.action === "disconnect" ? "Disconnect" : "Connect",
                  pending?.action === "disconnect" ? "danger" : "solid",
                  p,
                  (cx) => a.apply(cx),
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
          .child(c.message ?? ""),
      ),
    );
}

function statusBarCard(s: PlacementInfo, p: Palette, a: SettingsActions): NativeElement {
  return v_flex()
    .id("status-bar-card")
    .gap(SPACE.md)
    .p(SPACE.lg)
    .rounded(RADIUS.lg)
    .bg(p.raised)
    .child(
      h_flex()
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
            .child(s.placed ? "Cockpit is in your status bar" : "Cockpit isn't in your status bar"),
        )
        .child(
          s.placed
            ? button("remove-strip", "Remove", "quiet", p, (cx) => a.removeFromStatusBar(cx))
            : button("add-strip", s.busy ? "Adding…" : "Add to status bar", "solid", p, (cx) => {
                if (!s.busy) a.addToStatusBar(cx);
              }),
        ),
    )
    .child(
      div()
        .text_size(TEXT.meta)
        .text_color(p.muted)
        .whitespace_normal()
        .child(
          s.placed
            ? `In the layout "${s.layout}". Remove puts its status bar back as it was; the panel still opens from the palette.`
            : "At its right end, next to Herdr's own status. On one of Herdr's own layouts, Cockpit goes into a copy of it.",
        ),
    )
    .when(s.note !== null, (el) =>
      el.child(
        div()
          .text_size(TEXT.meta)
          .text_color(s.note?.ok ? p.ok : p.crit)
          .whitespace_normal()
          .child(s.note?.text ?? ""),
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
        .gap(SPACE.md)
        .items_center()
        .child(div().size(8).flex_none().rounded(4).bg(dot))
        .child(div().flex_1().min_w(0).text_size(TEXT.body).font_medium().child(words.title))
        .when(notes && !busy, (el) =>
          el.child(button("whats-new", "What's new", "quiet", p, (cx) => a.whatsNew(cx))),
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
                )
              : button("check-updates", "Check now", "quiet", p, (cx) => a.checkUpdates(cx, false)),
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
  const note = (id: string, text: string) =>
    div().id(id).text_size(TEXT.meta).text_color(p.warn).whitespace_normal().child(text);
  return v_flex()
    .id("own-dates")
    .gap(SPACE.md)
    .child(sectionTitle("Your own dates", p))
    .child(
      div()
        .text_size(TEXT.meta)
        .text_color(p.muted)
        .whitespace_normal()
        .child(
          "Birthdays and other days of your own go in dates.json, next to config.json, and show as a lane called Mine. They stay on this computer, and edits apply at once.",
        ),
    )
    .when(o.exists, (el) =>
      el.child(mono(o.file, TEXT.meta, p.dim).truncate().tooltip(o.file)).child(
        h_flex()
          .gap(SPACE.md)
          .items_center()
          .child(div().flex_1().min_w(0).text_size(TEXT.meta).text_color(p.muted).child(count))
          .child(
            button("copy-dates-path", o.copied ? "Copied" : "Copy path", "quiet", p, (cx) =>
              a.copyDatesPath(cx),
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
              .child("Problems in dates.json"),
          )
          .children(o.problems.map((w, i) => note(`own-dates-problem-${i}`, w))),
      ),
    );
}

/** Settings, `height` tall (the panel's own height, so the window keeps its size); the list scrolls. */
export function renderSettings(
  info: SettingsInfo,
  p: Palette,
  a: SettingsActions,
  height: number,
): NativeElement {
  const tab = SETTINGS_TABS.find((t) => t.id === info.tab) ?? SETTINGS_TABS[0];
  const shown = new Set(tab?.sections ?? []);
  const general = info.tab === "general";
  const order = tab?.sections ?? [];
  const groups = sections()
    .filter((s) => shown.has(s.title))
    .toSorted((x, y) => order.indexOf(x.title) - order.indexOf(y.title))
    .map((s) => ({
      title: s.title,
      rows: s.fields
        .map((f) => fieldRow(f, info.config, p, a))
        .filter((r): r is NativeElement => r !== null),
    }))
    .filter((g) => g.rows.length > 0);

  return v_flex()
    .id("cockpit-settings")
    .w_full()
    .h(height)
    .bg(p.popover)
    .text_color(p.foreground)
    .child(
      h_flex()
        .id("settings-header")
        .flex_none()
        .h(SIZE.header)
        .pl(SPACE.md + 2)
        .pr(SPACE.md + 2)
        .gap(SPACE.xs)
        .items_center()
        .border_b(1)
        .border_color(p.border)
        .child(iconButton("back", "back", "Back to the instruments", p, (cx) => a.back(cx)))
        .child(div().text_size(TEXT.title).font_semibold().child("Settings"))
        .child(div().flex_1())
        .when(a.close !== null, (el) =>
          el.child(iconButton("close-settings", "close", "Close", p, () => a.close?.())),
        ),
    )
    .child(
      h_flex()
        .id("settings-tabs")
        .flex_none()
        .px(SIZE.pad)
        .py(SPACE.md)
        .border_b(1)
        .border_color(p.border)
        .child(
          segmented(
            "settings-tab",
            SETTINGS_TABS.map((t) => ({ value: t.id, label: t.label })),
            info.tab,
            p,
            (v, cx) => {
              const next = SETTINGS_TABS.find((t) => t.id === v);
              if (next) a.tab(next.id, cx);
            },
          ),
        ),
    )
    .child(
      v_flex()
        .id("settings-body")
        .flex_1()
        .min_h(0)
        .overflow_y_scrollbar()
        .px(SIZE.pad)
        .pt(SIZE.pad)
        .pb(SIZE.pad)
        .gap(20)
        .when(general, (el) =>
          el.child(claudeCard(info, p, a)).child(statusBarCard(info.placement, p, a)),
        )
        .children(
          groups.map((g) =>
            v_flex()
              .id(`group-${g.title}`)
              .gap(2)
              .child(sectionTitle(g.title, p))
              .when(g.title === "Updates", (el) =>
                el.child(
                  div()
                    .pt(SPACE.xs)
                    .pb(SPACE.sm)
                    .child(updateCard(info.update, info.config, p, a)),
                ),
              )
              .children(g.rows),
          ),
        )
        .when(info.tab === "dates", (el) => el.child(ownDatesCard(info.ownDates, p, a)))
        .when(info.warnings.length > 0, (el) =>
          el.child(
            v_flex()
              .id("warnings")
              .gap(SPACE.xs)
              .child(
                div()
                  .text_size(TEXT.section)
                  .font_medium()
                  .text_color(p.warn)
                  .child("Problems in config.json"),
              )
              .children(
                info.warnings.map((w, i) =>
                  div()
                    .id(`warning-${i}`)
                    .text_size(TEXT.meta)
                    .text_color(p.warn)
                    .whitespace_normal()
                    .child(w),
                ),
              ),
          ),
        )
        .when(general, (el) =>
          el.child(
            v_flex()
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
                  .child(
                    "More settings, such as the tape scale, the color thresholds and the Claude Code folder, are in config.json. Edits there apply at once.",
                  ),
              )
              .child(mono(info.configFile, TEXT.meta, p.dim).truncate().tooltip(info.configFile))
              .child(
                h_flex().child(
                  button("reset", "Reset to defaults", "quiet", p, (cx) => a.reset(cx)),
                ),
              ),
          ),
        ),
    );
}
