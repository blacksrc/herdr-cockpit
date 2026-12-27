// Cockpit for Herdr: a speed tape and fuel gauges for Claude Code usage.
//
// One view, two roles, set by its props:
// - "strip": the instruments in the status bar (a block in the layout);
// - "panel": everything at full size, plus settings (an overlay).
// All copies share the Hub, which reads Claude Code's numbers.

import { View, type AsyncContext, type Context, type NativeElement } from "gpui-kit";
import type { Props } from "gpui-shell";
import { checking, closeOverlay, nextCommand, openOverlay, props, run, settings } from "herdr";
import { paths } from "./host/env.ts";
import { hub, type HubView, type Role } from "./host/hub.ts";
import { addToStatusBar, inStatusBar, removeFromStatusBar, shownLayout } from "./host/setup.ts";
import type { LightAction } from "./core/model.ts";
import { net } from "./host/net.ts";
import { updater } from "./host/update.ts";
import { detachUi, loadUi, removeOldTabStores, saveUi, tickUi } from "./host/ui-state.ts";
import { demoNetwork, demoOwnDates } from "./core/demo.ts";
import { verdict } from "./core/net.ts";
import { PingSeries } from "./core/ping.ts";
import { checkedWords, type NetworkActions, type NetworkInfo } from "./ui/network.ts";
import { CALENDARS } from "./core/calendars/index.ts";
import {
  DATE_KINDS,
  datesDot,
  datesView,
  localDay,
  type Calendar,
  type DateKind,
  type DatesDot,
  type DatesView,
} from "./core/dates.ts";
import type { DatesActions } from "./ui/dates.ts";
import {
  renderPanel,
  type GlideSpan,
  type MenuKind,
  type PanelActions,
  type PanelTab,
  type SetupState,
} from "./ui/panel.ts";
import { renderSettings, type SettingsActions } from "./ui/settings.ts";
import { renderStrip } from "./ui/strip.ts";
import { palette } from "./ui/theme.ts";
import { SIZE } from "./ui/tokens.ts";
import { glideMs, type CockpitConfig, type SettingsTab } from "./core/config.ts";
import { expectedHeight, roomFor, rowSlots, topFor } from "./core/place.ts";

type Page = "main" | "settings";

const PANEL_WIDTH = SIZE.panelWidth;
/** Gaps between the panel window and the edges of Herdr's window: room for the status bar below it. */
const PANEL_MARGIN = { right: 10, bottom: 40, top: 8 } as const;
/** Room a dialog leaves above and below it. */
const DIALOG_MARGIN = 24;
/**
 * The main page's height besides its agent rows before it has been measured:
 * the default sections and lights (measured). A wrong guess costs one move.
 */
const FIRST_GUESS = 479;
/** A window placed for a height this far off opens again in the right place. */
const REFIT_PX = 4;
/** How long the panel says what it typed into an agent. */
const NOTE_MS = 8000;
/** How long the setup card and Settings say what adding or removing did. */
const SETUP_NOTE_MS = 60_000;
/** How long "Copied …" shows. */
const FLASH_MS = 2500;
/** The Network tab's height before it has been measured (measured). */
const NET_GUESS = 560;
/** The Dates tab's height before it has been measured, with three calendars (measured). */
const DATES_GUESS = 400;
/**
 * The panel's tab, the limit its glide chart shows and Settings' tab, shared
 * by every copy; the panel's two are kept across restarts (ui.json).
 */
let panelTab: PanelTab = "claude";
let glideSpan: GlideSpan = "fiveHour";
/** The fuel saver hidden with its ×: the limit and reset it was for. */
let hiddenSaver: string | null = null;
let tabRead = false;
let settingsTab: SettingsTab = "general";
/** The Network tab's height as last measured, to open it in the right place. */
let netFit: number | null = null;
/** The same for the Dates tab. */
let datesFit: number | null = null;
/** The Dates tab's view, worked out again when the day or its settings change. */
let datesMemo: { key: string; view: DatesView } | null = null;
/** The same for the status bar's dot. */
let dotMemo: { key: string; dot: DatesDot | null } | null = null;

/** Reads what the panel showed last, once per start; meanwhile tidies what the old way left. */
function readTab(cx: AsyncContext): void {
  if (tabRead) return;
  tabRead = true;
  cx.spawn(async (cx) => {
    ({ panelTab, glideSpan } = await loadUi());
    cx.notify();
    await removeOldTabStores();
  });
}

/**
 * Today, and the calendars and kinds of date picked in Settings, with your
 * own dates last. Demo mode shows every calendar, and made-up dates of your own.
 */
function datePicks(cfg: CockpitConfig): {
  today: number;
  calendars: Calendar[];
  kinds: DateKind[];
  key: string;
} {
  const today = localDay(Date.now() / 1000);
  const own = hub.demo ? demoOwnDates(today) : hub.ownDates.calendar;
  const calendars = [
    ...CALENDARS.filter((c) => cfg.calendars[c.id] === true),
    ...(own === null ? [] : [own]),
  ];
  const kinds = DATE_KINDS.filter((k) => cfg.dates[k]);
  const ownKey = hub.demo ? "demo" : String(hub.ownDates.version);
  return {
    today,
    calendars,
    kinds,
    key: `${today} ${calendars.map((c) => c.id).join(",")} ${kinds.join(",")} ${ownKey}`,
  };
}

/** The status bar's dot, when it's on and today or tomorrow has a date. */
function dotFor(cfg: CockpitConfig): DatesDot | null {
  if (!cfg.dates.dot) return null;
  const { today, calendars, kinds, key } = datePicks(cfg);
  if (dotMemo?.key !== key) dotMemo = { key, dot: datesDot(calendars, kinds, today) };
  return dotMemo.dot;
}

function useTab(tab: PanelTab): void {
  if (tab === panelTab) return;
  panelTab = tab;
  saveUi({ panelTab: tab });
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** This mod's folder name: "cockpit", unless an installer had to rename it. */
function modName(): string {
  const dir = paths().modDir;
  return dir.slice(dir.lastIndexOf("/") + 1) || "cockpit";
}

let serials = 0;

export default class Cockpit extends View implements HubView {
  role: Role = "panel";
  readonly serial = ++serials;
  private page: Page = "main";
  private width = 0;
  private overlay: string | null = null;
  /** Opened from the strip as a window, which needs its own close button. */
  private inWindow = false;
  /** The height (logical px) this window was placed for: its bottom edge sits just above the status bar. */
  private placedFor: number | null = null;
  /** Where a press on the panel began, and whether it has dragged the window since. */
  private pressedAt: { x: number; y: number } | null = null;
  private dragged = false;
  /** The header's open dropdown, if any. */
  private menu: MenuKind | null = null;
  /** Herdr's window's drawable size at the last render, to place and size the panel. */
  private viewport: { width: number; height: number } | null = null;
  /** The external IP was clicked to show, in this panel. */
  private revealed = false;
  /** A word under the header for a moment: "Copied 192.168.1.24". */
  private flash: { text: string; error: boolean; at: number } | null = null;
  /** When Settings copied the path of dates.json, for its button's "Copied". */
  private copiedAt = 0;

  override init(_props: Props | undefined, cx: AsyncContext): void {
    const p: unknown = props();
    const given = isRecord(p) ? p : {};
    this.role = given.role === "strip" ? "strip" : "panel";
    this.page = given.page === "settings" ? "settings" : "main";
    this.inWindow = given.window === true;
    this.placedFor = typeof given.placedFor === "number" ? given.placedFor : null;
    this.overlay = typeof given.overlay === "string" ? given.overlay : null;
    if (this.overlay) hub.panelOverlay = this.overlay;
    if (checking()) return;
    readTab(cx);
    if (this.role === "strip") hub.strips.add(this);

    cx.spawn(async (cx) => {
      for (;;) {
        await hub.changed();
        cx.notify();
      }
    });
    // The updater's news is for the panel: Settings' card and its icon's dot.
    if (this.role === "panel") {
      cx.spawn(async (cx) => {
        for (;;) {
          await updater.changed();
          cx.notify();
        }
      });
    }
    // The network's news redraws the strip only when its light changes, and
    // the panel only while it shows the Network tab.
    cx.spawn(async (cx) => {
      for (;;) {
        const light = JSON.stringify(net.light(hub.config.net.light));
        await net.changed();
        const wanted =
          this.role === "strip"
            ? JSON.stringify(net.light(hub.config.net.light)) !== light
            : this.page === "main" && panelTab === "network";
        if (wanted) cx.notify();
      }
    });
    cx.spawn(async (cx) => {
      for (;;) {
        this.command(await nextCommand(), cx);
        cx.notify();
      }
    });
    const tick = (cx: AsyncContext) => {
      hub.tick(this, cx);
      const n = hub.config.net;
      net.tick(this, cx, { ping: n.ping, light: n.light });
      const u = hub.config.updates;
      updater.tick(this, cx, { check: u.check, auto: u.auto }, modName());
      tickUi(this, cx);
    };
    tick(cx);
    // Every second: the hubs only work when their intervals have passed.
    cx.timer.every(1000, tick);
    // Reset countdowns and "updated … ago" are text that ages.
    cx.timer.every(this.role === "strip" ? 30_000 : 5000, (cx) => cx.notify());
  }

  override close(): void {
    hub.strips.delete(this);
    hub.detach(this);
    net.detach(this);
    updater.detach(this);
    detachUi(this);
    if (this.role === "panel") hub.clearMessage();
    if (this.overlay !== null && hub.panelOverlay === this.overlay) hub.panelOverlay = null;
  }

  /** Commands from keys.json, the palette or `herdr-app do cockpit.<command>`. */
  private command(c: string, cx: AsyncContext): void {
    // For an agent installing or removing Cockpit: works from the panel as well as the strip.
    if (c === "setup" || c === "remove") {
      this.setup(c === "setup" ? "add" : "remove", cx);
      return;
    }
    if (this.role === "panel") {
      if (c === "settings") {
        this.page = "settings";
        return;
      }
      const tab = c === "network" || c === "speedtest" || c === "claude" || c === "dates";
      if (tab && hub.strips.size > 0) return;
      // With a strip showing, it answers the rest; without one, the panel does
      // (except opening a panel, which it is).
      if (hub.strips.size > 0 || c === "panel") return;
    }
    if (c === "network") this.openNetwork();
    else if (c === "dates") this.openDates();
    else if (c === "claude") {
      useTab("claude");
      this.open("main", true);
    } else if (c === "speedtest") {
      net.startTest();
      this.openNetwork();
    } else if (c === "panel") this.open("main");
    else if (c === "settings") this.open("settings", true);
    else if (c === "demo") hub.toggleDemo();
    else if (c === "update") updater.checkNow(true);
    else if (c === "whatsnew") this.whatsNew();
    else if (c === "connect" || c === "disconnect") {
      hub.job(
        this,
        cx,
        () => hub.now(c),
        () => hub.connectEnded(),
      );
    } else if (c === "debug") {
      hub.job(this, cx, async () => {
        await hub.writeDiagnostics();
      });
    }
  }

  /**
   * Opens the panel as a small window just above the strip, or closes it when
   * it's open. A window, unlike a popup, opens where it's told even when a key
   * or the palette opened it. People can drag it; it opens above the strip
   * again next time (a window `key` would remember the spot instead, and its
   * top edge with it, leaving a panel that changed height hanging off it).
   */
  private open(page: Page, keepOpen = false): void {
    if (hub.panelOverlay !== null) {
      closeOverlay(hub.panelOverlay);
      hub.panelOverlay = null;
      if (page === "main" && !keepOpen) return;
    }
    this.place(page, page === "settings" ? this.settingsHeight() : this.expectedHeight());
  }

  /**
   * Opens the panel window on `page`, placed for `height`: Herdr makes the
   * window as tall as the panel but keeps its top edge where it opened, so the
   * top goes `height` above the status bar.
   */
  private place(page: Page, height: number): void {
    const vp = this.viewport;
    const zoom = this.zoom();
    const at = vp
      ? {
          x: Math.max(
            PANEL_MARGIN.top,
            Math.round(vp.width - (PANEL_WIDTH + PANEL_MARGIN.right) * zoom),
          ),
          y: topFor(vp.height, height, zoom, PANEL_MARGIN.bottom, PANEL_MARGIN.top),
        }
      : undefined;
    hub.panelOverlay = openOverlay({
      mod: modName(),
      kind: "window",
      width: PANEL_WIDTH,
      ...(at ? { at } : {}),
      props: { role: "panel", page, window: true, placedFor: height },
    });
  }

  private zoom(): number {
    const z = settings().zoom;
    return typeof z === "number" && z > 0 ? z : 1;
  }

  /** The tallest the panel may be on this screen, logical px. */
  private room(): number {
    const vp = this.viewport;
    if (!vp) return SIZE.panelHeight;
    return this.role === "panel" && !this.inWindow
      ? roomFor(vp.height, this.zoom(), DIALOG_MARGIN, DIALOG_MARGIN)
      : roomFor(vp.height, this.zoom(), PANEL_MARGIN.bottom, PANEL_MARGIN.top);
  }

  /** Rows' worth of height the panel's agent list takes now. */
  private rowSlots(): number {
    return hub.shownConfig().panel.agents ? rowSlots(hub.model().agents.length) : 0;
  }

  /** Opens the panel on its Network tab (the NET light, `cockpit.network`). */
  private openNetwork(): void {
    useTab("network");
    this.open("main", true);
  }

  /** Opens the panel on its Dates tab (`cockpit.dates`). */
  private openDates(): void {
    useTab("dates");
    this.open("main", true);
  }

  /** How tall the panel's main page will be, from its last measured height. */
  private expectedHeight(): number {
    if (panelTab === "network") return Math.min(this.room(), netFit ?? NET_GUESS);
    if (panelTab === "dates") return Math.min(this.room(), datesFit ?? DATES_GUESS);
    return this.instrumentsHeight();
  }

  /** How tall the Claude tab will be. */
  private instrumentsHeight(): number {
    const rowPx = hub.shownConfig().agents.doing ? SIZE.row2 : SIZE.row;
    return Math.min(this.room(), expectedHeight(hub.panelFit, this.rowSlots(), rowPx, FIRST_GUESS));
  }

  /**
   * How tall Settings opens: as tall as the tab it opens from, so the window
   * keeps its size, but never shorter than the Claude tab. The Dates tab
   * before a calendar is picked would squeeze it.
   */
  private settingsHeight(): number {
    return Math.max(this.expectedHeight(), this.instrumentsHeight());
  }

  /**
   * Turns this panel to Settings. A window placed for a shorter tab opens
   * again as tall as Settings: Herdr keeps a window's top edge, so it can't
   * grow upward by itself.
   */
  private toSettings(cx: Context): void {
    this.page = "settings";
    this.menu = null;
    cx.notify();
    if (!this.inWindow || this.placedFor === null || this.dragged) return;
    const height = this.settingsHeight();
    if (height - this.placedFor <= REFIT_PX) return;
    cx.spawn(async () => {
      if (this.overlay === null || hub.panelOverlay !== this.overlay) return;
      closeOverlay(this.overlay);
      hub.panelOverlay = null;
      this.place("settings", height);
    });
  }

  /**
   * The main page measured `height` tall. Keeps it for the next panel and,
   * when this window was placed for another height (a guess, or agents came
   * or went), opens it again in the right place: a window can't move itself.
   */
  private measured(height: number, cx: Context): void {
    if (this.menu !== null) return; // An open dropdown stretches a short panel for a moment.
    if (panelTab === "network") netFit = height;
    else if (panelTab === "dates") datesFit = height;
    else hub.panelFit = { height, rows: this.rowSlots() };
    // Once dragged, the window stays where it was put.
    if (!this.inWindow || this.placedFor === null || this.dragged) return;
    if (Math.abs(height - this.placedFor) <= REFIT_PX) return;
    const now = Date.now();
    hub.panelRefits = hub.panelRefits.filter((t) => now - t < 5000);
    if (hub.panelRefits.length >= 3) return;
    hub.panelRefits.push(now);
    this.placedFor = height;
    cx.spawn(async () => {
      if (this.overlay === null || hub.panelOverlay !== this.overlay) return;
      closeOverlay(this.overlay);
      hub.panelOverlay = null;
      this.place("main", Math.min(this.room(), height));
    });
  }

  private closeSelf(): void {
    if (this.overlay !== null) closeOverlay(this.overlay);
  }

  /** Opens the notes of the version just installed, or of the newest one out. */
  private whatsNew(): void {
    const url = updater.notesUrl();
    if (url !== null) void hub.openUrl(url);
  }

  /** What a lit warning light does: jump to the agent it's about, or open its page. */
  private act(action: LightAction): void {
    if (hub.demo) return;
    if (action.kind === "focus") run("pane.focus", { pane: action.pane });
    else void hub.openUrl(action.url);
  }

  private panelActions(): PanelActions {
    return {
      settings: (cx) => {
        // The dot on the icon is about an update: its card is on General.
        if (updater.waiting) settingsTab = "general";
        else if (panelTab === "network") settingsTab = "network";
        else if (panelTab === "dates") settingsTab = "dates";
        this.toSettings(cx);
      },
      tab: (tab, cx) => {
        if (tab === panelTab) return;
        useTab(tab);
        this.menu = null;
        cx.notify();
      },
      hideSaver: (key, cx) => {
        hiddenSaver = key;
        cx.notify();
      },
      glideSpan: (span, cx) => {
        if (span === glideSpan) return;
        glideSpan = span;
        saveUi({ glideSpan: span });
        cx.notify();
      },
      refresh: (cx) => {
        net.refresh();
        cx.notify();
      },
      close: this.inWindow ? () => this.closeSelf() : null,
      focusAgent: (pane) => {
        if (!hub.demo) run("pane.focus", { pane });
      },
      toggleMenu: (kind, cx) => {
        this.menu = kind;
        cx.notify();
      },
      pick: (kind, value, target, cx) => {
        this.menu = null;
        cx.notify();
        if (hub.demo) return;
        hub.job(this, cx, () => hub.typeInto(target.terminal, `/${kind} ${value}`, target.name));
      },
      act: (action) => this.act(action),
      addToStatusBar: (cx) => this.setup("add", cx),
      connect: (cx) => {
        this.page = "settings";
        cx.notify();
        hub.job(
          this,
          cx,
          () => hub.prepare("connect"),
          () => hub.connectEnded(),
        );
      },
      hideSetup: (cx) => {
        hub.job(this, cx, () => hub.setConfig("panel.setup", false));
      },
    };
  }

  /**
   * Adds Cockpit to the status bar, or takes it out. Adding to one of Herdr's
   * own layouts switches to a copy, which closes this window: the hub keeps
   * the outcome for whichever copy shows next.
   */
  private setup(kind: "add" | "remove", cx: Context | AsyncContext): void {
    if (hub.demo || !hub.beginSetup()) return;
    // Adding can switch layouts, which closes this copy and stops this task:
    // the hub's busy mark lapses then.
    cx.spawn(async (cx) => {
      const mod = modName();
      try {
        hub.endSetup(
          kind === "add" ? await addToStatusBar(mod, cx) : await removeFromStatusBar(mod, cx),
        );
      } catch (e) {
        hub.endSetup({ ok: false, text: e instanceof Error ? e.message : String(e) });
      }
    });
  }

  /** The panel's setup card while something is left to set up, or null. */
  private setupState(): SetupState | null {
    if (hub.demo || !hub.config.panel.setup) return null;
    const placed = inStatusBar(modName());
    if (placed && hub.connected !== false) return null;
    const n = hub.setupNote;
    return {
      placed,
      note: n && Date.now() - n.at < SETUP_NOTE_MS ? { text: n.text, ok: n.ok } : null,
      busy: hub.setupBusy,
    };
  }

  /** The note under the panel's header: what was typed into an agent, or "Copied …". */
  private note(): { text: string; error: boolean } | null {
    const now = Date.now();
    const n = hub.agentNote && now - hub.agentNote.at < NOTE_MS ? hub.agentNote : null;
    const f = this.flash && now - this.flash.at < FLASH_MS ? this.flash : null;
    const newest = n && f ? (n.at > f.at ? n : f) : (n ?? f);
    return newest ? { text: newest.text, error: newest.error } : null;
  }

  /** The Network tab's facts (the sample's in demo mode) and what its controls do. */
  private network(cfg: CockpitConfig): {
    info: NetworkInfo;
    actions: NetworkActions;
    checked: string | null;
  } {
    const sample = hub.demo ? demoNetwork(Date.now()) : null;
    if (!sample) net.looking();
    let series = net.ping;
    if (sample) {
      series = new PingSeries();
      for (const s of sample.samples) series.add(s);
    }
    const check = sample ? sample.check : net.check;
    const info: NetworkInfo = {
      supported: sample !== null || net.supported,
      connection: sample ? sample.connection : net.connection,
      check,
      verdict: verdict(check),
      run: sample ? sample.run : net.run,
      testing: sample === null && net.busy,
      noCurl: sample === null && net.noCurl,
      ping: {
        on: cfg.net.ping,
        unavailable: sample === null && net.pingUnavailable,
        samples: series.samples,
        router: series.stats("router"),
        internet: series.stats("internet"),
      },
      hideIp: cfg.net.hideIp,
      revealed: this.revealed,
      clock: cfg.display.clock,
    };
    const actions: NetworkActions = {
      runTest: (cx) => {
        if (!hub.demo) net.startTest();
        cx.notify();
      },
      reveal: (cx) => {
        this.revealed = !this.revealed;
        cx.notify();
      },
      copy: (text, cx) => {
        cx.write_to_clipboard(text);
        this.flash = { text: `Copied ${text}`, error: false, at: Date.now() };
        cx.notify();
        cx.spawn(async (cx) => {
          await cx.sleep(FLASH_MS + 100);
          cx.notify();
        });
      },
    };
    return { info, actions, checked: checkedWords(check, cfg.display.clock) };
  }

  /** The Dates tab: the calendars and kinds picked in Settings. */
  private dates(cfg: CockpitConfig): { view: DatesView; actions: DatesActions } {
    const { today, calendars, kinds, key } = datePicks(cfg);
    if (datesMemo?.key !== key) datesMemo = { key, view: datesView(calendars, kinds, today) };
    const actions: DatesActions = {
      open: (url) => {
        if (!hub.demo) void hub.openUrl(url);
      },
      settings: (cx) => {
        settingsTab = "dates";
        this.toSettings(cx);
      },
    };
    return { view: datesMemo.view, actions };
  }

  private settingsActions(): SettingsActions {
    return {
      createDates: (cx) => hub.job(this, cx, (acx) => hub.createOwnDates(acx)),
      copyDatesPath: (cx) => {
        cx.write_to_clipboard(paths().datesFile);
        this.copiedAt = Date.now();
        cx.notify();
        cx.spawn(async (cx) => {
          await cx.sleep(FLASH_MS + 100);
          cx.notify();
        });
      },
      close: this.inWindow ? () => this.closeSelf() : null,
      back: (cx) => {
        hub.clearMessage();
        this.page = "main";
        cx.notify();
      },
      tab: (tab, cx) => {
        settingsTab = tab;
        cx.notify();
      },
      set: (cx, path, value) => {
        hub.job(this, cx, () => hub.setConfig(path, value));
      },
      reset: (cx) => {
        hub.job(this, cx, () => hub.resetConfig());
      },
      prepare: (cx, action) => {
        hub.job(
          this,
          cx,
          () => hub.prepare(action),
          () => hub.connectEnded(),
        );
      },
      apply: (cx) => {
        hub.job(
          this,
          cx,
          () => hub.apply(),
          () => hub.connectEnded(),
        );
      },
      cancel: () => hub.cancel(),
      addToStatusBar: (cx) => this.setup("add", cx),
      removeFromStatusBar: (cx) => this.setup("remove", cx),
      checkUpdates: (cx, install) => {
        updater.checkNow(install);
        cx.notify();
      },
      whatsNew: () => this.whatsNew(),
    };
  }

  override render(_cx: Context): NativeElement {
    const cfg = hub.shownConfig();
    const p = palette(glideMs(cfg.animation), cfg.display.colorBlind);
    try {
      this.viewport = window.viewport_size();
    } catch {
      this.viewport = null;
    }
    const onSize = (size: { width: number; height: number }, cx: Context) => {
      if (Math.round(size.width) !== Math.round(this.width)) {
        this.width = size.width;
        cx.notify();
      }
    };

    if (this.role === "strip") {
      return renderStrip(
        hub.model(),
        cfg,
        p,
        this.width,
        {
          open: (_cx, page) => this.open(page),
          act: (action) => this.act(action),
          network: () => this.openNetwork(),
          dates: () => this.openDates(),
        },
        net.light(hub.config.net.light),
        dotFor(cfg),
      ).on_size_change(onSize);
    }
    if (this.page === "settings") {
      return renderSettings(
        {
          config: hub.config,
          warnings: hub.warnings,
          connect: hub.connect,
          connected: hub.connected,
          configFile: paths().configFile,
          placement: {
            placed: inStatusBar(modName()),
            layout: shownLayout(),
            note:
              hub.setupNote && Date.now() - hub.setupNote.at < SETUP_NOTE_MS
                ? { text: hub.setupNote.text, ok: hub.setupNote.ok }
                : null,
            busy: hub.setupBusy,
          },
          tab: settingsTab,
          update: updater.state,
          ownDates: {
            file: paths().datesFile,
            exists: hub.ownDates.exists,
            count: hub.ownDates.calendar?.dates.length ?? 0,
            problems: hub.ownDates.problems,
            copied: Date.now() - this.copiedAt < FLASH_MS,
          },
        },
        p,
        this.settingsActions(),
        // As tall as the window, so switching pages keeps its size (a dialog has no placed height).
        Math.min(this.room(), this.placedFor ?? this.settingsHeight()),
      ).on_size_change(onSize);
    }
    return renderPanel(
      hub.model(),
      cfg,
      hub.warnings,
      p,
      {
        width: this.width,
        maxHeight: this.room(),
        menu: this.menu,
        note: this.note(),
        setup: this.setupState(),
        tab: panelTab,
        glideSpan,
        hiddenSaver,
        network: panelTab === "network" ? this.network(cfg) : null,
        dates: panelTab === "dates" ? this.dates(cfg) : null,
        updateWaiting: updater.waiting,
      },
      this.panelActions(),
    )
      .on_mouse_down("left", (e) => {
        // Presses on the panel's controls stop before they get here.
        this.pressedAt = e.position;
      })
      .on_mouse_up("left", () => {
        this.pressedAt = null;
      })
      .on_mouse_move((e) => {
        // A press that has ended (its release may land outside, after a
        // drag) must not count toward a later one: a shaky click on a
        // button would read as a drag and stop the panel fitting itself.
        if (e.pressed_button !== "left") {
          this.pressedAt = null;
          return;
        }
        const from = this.pressedAt;
        if (from === null) return;
        if (Math.abs(e.position.x - from.x) + Math.abs(e.position.y - from.y) > 4)
          this.dragged = true;
      })
      .on_size_change((size, cx) => {
        onSize(size, cx);
        // Sizes come in window px when zoomed: the width tells which.
        const zoom = this.zoom();
        const px =
          Math.abs(size.width - PANEL_WIDTH * zoom) < Math.abs(size.width - PANEL_WIDTH) ? zoom : 1;
        this.measured(size.height / px, cx);
      });
  }
}
