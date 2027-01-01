// Cockpit for Herdr: a speed tape and fuel gauges for Claude Code usage.
//
// One view, three roles, set by its props:
// - "strip": the instruments in the status bar (a block in the layout);
// - "side": the panel, with everything at full size, plus settings, in a column
//   of the layout next to the terminals;
// - "panel": the panel in a window, for who picked that, and in a dialog as
//   long as Cockpit isn't in the layout.
// All copies share the Hub, which reads Claude Code's numbers.

import { div, View, type AsyncContext, type Context, type NativeElement } from "gpui-kit";
import type { Props } from "gpui-shell";
import {
  checking,
  closeOverlay,
  focused,
  window as herdrWindow,
  nextCommand,
  notify,
  openOverlay,
  props,
  run,
  settings,
} from "herdr";
import { paths } from "./host/env.ts";
import { hub, type HubView, type Role } from "./host/hub.ts";
import {
  addToStatusBar,
  inStatusBar,
  openAtSide,
  openInWindow,
  removeFromLayout,
  removeFromStatusBar,
  shownLayout,
  sideColumn,
  until,
  type SetupResult,
} from "./host/setup.ts";
import { nextWaiting } from "./core/asking.ts";
import { Copies } from "./core/copies.ts";
import type { LightAction } from "./core/model.ts";
import { net } from "./host/net.ts";
import { updater } from "./host/update.ts";
import { detachUi, loadUi, removeOldTabStores, saveUi, tickUi } from "./host/ui-state.ts";
import { DEMO_OPEN, demoNetwork, demoOwnDates } from "./core/demo.ts";
import { demoLogbook } from "./core/demo-logbook.ts";
import { dayKey } from "./core/history.ts";
import type { Logbook } from "./core/logbook.ts";
import { FIRST_ASK, logbookModel, type Ask, type LogbookModel } from "./core/logbook-view.ts";
import { verdict } from "./core/net.ts";
import { PingSeries } from "./core/ping.ts";
import {
  energyOf,
  holdMs,
  nextStyle,
  SceneMemory,
  SURPRISE,
  surpriseOf,
  type SpeedStyle,
} from "./core/scenes.ts";
import { checkedWords, type NetworkActions, type NetworkInfo } from "./ui/network.ts";
import { CALENDARS } from "./core/calendars/index.ts";
import { makeRoom } from "./core/memory.ts";
import {
  DATE_KINDS,
  datesDot,
  datesView,
  localDay,
  readingAt,
  toRead,
  type Calendar,
  type DateKind,
  type DatesDot,
  type DatesView,
  type Reading,
} from "./core/dates.ts";
import type { DatesActions } from "./ui/dates.ts";
import type { LogbookActions } from "./ui/logbook.ts";
import {
  panelParts,
  renderPanel,
  type DropdownKind,
  type GlideSpan,
  type PanelActions,
  type PanelState,
  type SetupState,
} from "./ui/panel.ts";
import { renderSettings, settingsParts, type SettingsActions } from "./ui/settings.ts";
import { barItems, renderStrip } from "./ui/strip.ts";
import type { ConnectActions } from "./ui/connect.ts";
import type { BarInfo } from "./ui/bar.ts";
import { calm } from "./ui/controls.ts";
import { Board, drawFor, type Memory } from "./ui/keyboard.ts";
import { Drawing, Kept, TICK_MS, unseen, type Keep } from "./ui/kept.ts";
import { menuItem } from "./ui/parts.ts";
import { palette, readable, type Palette } from "./ui/theme.ts";
import { SIZE } from "./ui/tokens.ts";
import { barNow, barOf, sizeOf, type BarSet } from "./core/bar.ts";
import {
  fieldFor,
  glideMs,
  SETTINGS_GROUPS,
  type CockpitConfig,
  type Place,
} from "./core/config.ts";
import { STRIP_PX } from "./core/setup.ts";
import {
  clickCloses,
  groupOf,
  isHomePage,
  isPage,
  type HomePage,
  type Page,
  type Shown,
} from "./core/pages.ts";
import {
  cornerFrom,
  dialogRoom,
  roomFor,
  sideWidth,
  windowCorner,
  type Corner,
  type Spot,
} from "./core/place.ts";

const PANEL_WIDTH = SIZE.panelWidth;
/** Gaps between the panel window and the edges of Herdr's window: room for the status bar below it. */
const PANEL_MARGIN = { right: 10, bottom: 40, top: 8 } as const;
/** The top bar and the menu, which Settings' content scrolls between. */
const BARS = SIZE.header + SIZE.menu;
/** Herdr's own frame around a window, on each side. */
const FRAME = 1;
/** How tall a window must be for the Logbook's whole year, and some lines under it. */
const WHOLE_YEAR_ROOM = 800;
/** A window this far off its place opens again in it, once a second at most. */
const REFIT_PX = 4;
const REFIT_MS = 1000;
/** A window that another took over from closes after this long, even if that one never showed. */
const HANDOVER_MS = 1000;
/**
 * How long the column keeps its place after a click on its ×. A terminal takes
 * that place, with its own × right there, and that one ends what runs in it
 * without asking: the second click of a double one mustn't get to it.
 */
const DOUBLE_CLICK_MS = 400;
/** A dialog can't take the keyboard before it shows, this long after it opened. */
const DIALOG_MS = 60;
/** How long the panel says what it typed into an agent, or where it opens now. */
const NOTE_MS = 8000;
/** How long the first steps and Settings say what adding or removing did. */
const SETUP_NOTE_MS = 60_000;
/** How long "Copied …" shows. */
const FLASH_MS = 2500;
/** For how long a new look of the speed bar shows its name. */
const NAME_MS = 3500;
/**
 * The page the panel showed last, the limit its glide chart shows, how many days
 * "Surprise me" is ahead, and the Logbook's switches, shared by every copy and
 * kept across restarts (ui.json).
 */
let lastPage: HomePage = "claude";
let glideSpan: GlideSpan = "fiveHour";
let surprises = 0;
let logAsk: Ask = FIRST_ASK;
/** The fuel saver hidden with its ×: the limit and reset it was for. */
let hiddenSaver: string | null = null;
/** How wide the strip is, for its picture in Settings. */
let stripWidth: number = STRIP_PX;
/** The status bar as the person had set it before they picked a ready size. */
let ownBar: BarSet | null = null;
/** What right clicks hid, by setting, for the notes that bring it back. */
const hidden = new Set<string>();
/** The command in such a note: "show.strip.sevenDay". */
const SHOW = "show.";
let uiRead = false;
/** The open panel, whichever copy draws it: what it shows, and in which overlay. */
interface OpenPanel extends Shown {
  id: string;
  /** Where it was dragged to; null while it's above the status bar. */
  spot: Spot | null;
  /** The copy that draws it, from when its window shows. */
  copy: Cockpit | null;
}
/** Null while it's closed. */
let panel: OpenPanel | null = null;
/**
 * The column at the side, where the panel opens unless a window was picked.
 * Its copy starts the first time it shows, and stays while the column is hidden.
 */
const side: {
  copy: Cockpit | null;
  /** Its page; null is the one shown last. */
  page: Page | null;
  /** The status bar item that picked that. */
  by: Page | null;
  /** The panel is moving into a window, which takes the column out once it shows. */
  leaving: boolean;
  /** It couldn't be added to the layout: windows it is, until Settings says otherwise. */
  failed: boolean;
} = { copy: null, page: null, by: null, leaving: false, failed: false };
/** The keyboard, for the panel that shows next: it takes over from one that had it, or opened for it. */
let handed: Memory | null = null;
/** The copies that are running, to find one that a reload has stopped. */
const copies = new Copies<Cockpit>();
/** When the panel's window last moved back into its place. */
let refitAt = 0;
/** Windows another has taken over from, and since when: they close once that one shows. */
const replaced = new Map<string, number>();
/** The Dates page's view, worked out again when the day or its settings change. */
let datesMemo: { key: string; view: DatesView } | null = null;
/** The same for the status bar's dot. */
let dotMemo: { key: string; dot: DatesDot | null } | null = null;
/** And for what there is to read today. */
let readMemo: { key: string; all: readonly Reading[] } | null = null;
/** The Logbook's page, worked out again when it was counted or something else is asked. */
let logMemo: { book: Logbook | null; key: string; model: LogbookModel } | null = null;

/** Reads what the panel showed last, once per start; meanwhile tidies what the old way left. */
function readUi(cx: AsyncContext, then: () => void): void {
  if (uiRead) return;
  cx.spawn(async () => {
    const ui = await loadUi();
    // Another copy may have been faster. Not marked before: this one can be cut short.
    if (uiRead) return;
    uiRead = true;
    ({ panelTab: lastPage, glideSpan, surprises, ownBar } = ui);
    logAsk = { ...logAsk, span: ui.logSpan, by: ui.logBy, whole: ui.logWhole };
    then();
    await removeOldTabStores();
  });
}

/**
 * Today, and the calendars and kinds of date picked in Settings, with your
 * own dates last. Demo mode has made-up dates of your own.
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

/** One of today's dates, to read while there's nothing to do but wait for a limit's reset. */
function readingFor(cfg: CockpitConfig): Reading | null {
  if (!cfg.dates.wait || hub.model().outlook?.waiting !== true) return null;
  const { today, calendars, kinds, key } = datePicks(cfg);
  if (readMemo?.key !== key) readMemo = { key, all: toRead(calendars, kinds, today) };
  return readingAt(readMemo.all, Date.now() / 1000);
}

/** Today's surprise, or a later one that a click asked for. */
function surpriseNow(): SpeedStyle {
  return surpriseOf(localDay(Date.now() / 1000) + surprises);
}

/** The speed bar's look now: the one picked in Settings, or a surprise. */
function lookNow(cfg: CockpitConfig): SpeedStyle {
  const { style } = cfg.speed;
  return style === SURPRISE.id ? surpriseNow() : style;
}

/** Opens the panel on `page` next time too; Settings isn't one it opens on by itself. */
function remember(page: Page): void {
  if (!isHomePage(page) || page === lastPage) return;
  lastPage = page;
  saveUi({ panelTab: page });
}

/** Closes the windows another has taken over from: all, or those that wait longer than `ms`. */
function closeReplaced(ms = 0): void {
  const now = Date.now();
  for (const [id, since] of replaced) {
    if (now - since < ms) continue;
    replaced.delete(id);
    closeOverlay(id);
  }
}

/** Closes the panel's window. If it had the keyboard, Herdr gives it back to the terminal. */
function closeWindow(): void {
  if (panel !== null) closeOverlay(panel.id);
  panel = null;
  handed = null;
  closeReplaced();
}

/** Gives the keyboard back to the terminal it came from, if there is one. */
function toTerminal(): void {
  const pane = focused()?.pane;
  if (pane) run("pane.focus", { pane });
}

/** Goes to an agent's pane. The sample's agents have none. */
function jumpTo(pane: string): void {
  if (!hub.demo) run("pane.focus", { pane });
}

/** Whether two asks have the switches ui.json keeps set the same way. */
function sameSwitches(a: Ask, b: Ask): boolean {
  return a.span === b.span && a.by === b.by && a.whole === b.whole;
}

/** The Logbook shows all projects and no single day the next time it opens. */
function leaveLogbook(): void {
  logAsk = { ...logAsk, project: null, day: null, all: false };
}

/** Does the panel open in the column at the side? Else it's a window. */
function opensAtSide(): boolean {
  return hub.config.panel.place === "side" && (!side.failed || sideColumn(modName()) !== null);
}

/** Is the column at the side open? */
function sideOpen(): boolean {
  return sideColumn(modName())?.hidden === false;
}

/** What Cockpit shows now, in the column at the side or in a window; null while it's closed. */
function shown(): Shown | null {
  return sideOpen() ? { page: side.page ?? lastPage, by: side.by } : panel;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** This mod's folder name: "cockpit", unless an installer had to rename it. */
function modName(): string {
  const dir = paths().modDir;
  return dir.slice(dir.lastIndexOf("/") + 1) || "cockpit";
}

/** Where the page's top left corner is in Herdr's window, from a mouse event on it. */
function cornerOf(e: { position: Corner; local_position?: Corner }): Corner | null {
  const inside = e.local_position;
  return inside ? { x: e.position.x - inside.x, y: e.position.y - inside.y } : null;
}

let serials = 0;

export default class Cockpit extends View implements HubView {
  role: Role = "panel";
  readonly serial = ++serials;
  /** The page picked for this panel; without one it shows the page shown last. */
  private picked: Page | null = null;
  private width = 0;
  private overlay: string | null = null;
  /** Opened from the strip as a window, which needs its own close button. */
  private inWindow = false;
  /** In the column at the side, which it fills. */
  private atSide = false;
  /** At the side, its × was clicked: gone from sight, and in a moment from its place too. */
  private closing = false;
  /** Where this window opened; null when it opened unseen, to be measured. */
  private at: Corner | null = null;
  /** How tall a page it opened there for, logical px. */
  private opened: number | null = null;
  /** How tall the page was drawn, logical px; the same goes for `width`. */
  private height: number | null = null;
  /** How tall Settings is with all of its content on screen; null until that was drawn. */
  private natural: number | null = null;
  /** How tall each of its lines was drawn, window px. */
  private lines: Array<number | undefined> = [];
  /**
   * The keyboard, when it's in this panel: after its key, and in a window after
   * a click. It opens without taking your keys from the terminal.
   */
  private board: Board | null = null;
  /** The parts of the panel that take long to draw; null in the status bar, and while nobody sees this one. */
  private kept: Kept | null = null;
  private readonly drawing = new Drawing();
  /** Has this copy drawn again, as it is: after a drawing that was stopped. */
  private again = (): void => {};
  /** Where the page's corner was when a press that may drag the window began. */
  private pressedFrom: Corner | null = null;
  /** The top bar's open dropdown, if any, and how wide the agent's name before them was drawn. */
  private dropdown: DropdownKind | null = null;
  private nameWidth: number | null = null;
  /** Herdr's window's drawable size when last looked at, to place and size the panel. */
  private windowSize = { width: 1280, height: 800 };
  /** The external IP was clicked to show, in this panel. */
  private revealed = false;
  /** A word above the menu for a moment: "Copied 192.168.1.24". */
  private flash: { text: string; error: boolean; at: number } | null = null;
  /** When Settings copied the path of dates.json, for its button's "Copied". */
  private copiedAt = 0;
  /** When a click changed the speed bar's look, for its name. */
  private newLookAt = 0;
  /** What the speed bar's moving look is in the middle of, and that as of the last `redraw`. */
  private readonly scene = new SceneMemory();
  private shown: Pick<PanelState, "look" | "scene"> | null = null;

  override init(_props: Props | undefined, cx: AsyncContext): void {
    const p: unknown = props();
    const given = isRecord(p) ? p : {};
    this.role = given.role === "strip" ? "strip" : "panel";
    this.atSide = given.role === "side";
    this.picked = isPage(given.page) ? given.page : null;
    this.inWindow = given.window === true;
    this.at = cornerFrom(given.at);
    this.opened = typeof given.height === "number" ? given.height : null;
    this.natural = this.opened;
    this.overlay = typeof given.overlay === "string" ? given.overlay : null;
    if (this.toSide()) return;
    if (this.overlay !== null) {
      // One panel at a time: the palette's dialog closes the window it's opened over.
      if (!this.inWindow && panel !== null) {
        closeOverlay(panel.id);
        panel = null;
      }
      // One of our own windows is known already, unless it was still open when the mod loaded again.
      panel ??= {
        id: this.overlay,
        page: this.page,
        by: null,
        spot: null,
        copy: null,
      };
    }
    if (checking()) return;
    this.again = () => cx.notify();
    cx.timer.every(this.role === "strip" ? 1000 : TICK_MS, (cx) => {
      this.kept?.tick();
      if (!this.drawing.complete) cx.notify();
    });
    // Here, so that it isn't in a drawing.
    cx.timer.every(1000, makeRoom);
    // One that opened unseen only gets measured, and is gone a moment later.
    if (this.unseen) return;
    if (this.role === "panel") {
      const board = new Board(cx, this.inWindow, (cx) => this.escape(cx), toTerminal);
      this.board = board;
      this.kept = new Kept(cx);
      if (this.atSide) this.takeOver();
      else if (!this.inWindow)
        cx.spawn(async (cx) => {
          await cx.sleep(DIALOG_MS);
          board.come(this.door);
        });
    }
    readUi(cx, () => this.redraw(cx));

    cx.spawn(async (cx) => {
      for (;;) {
        await hub.changed();
        this.redraw(cx);
      }
    });
    // The updater's news is for the panel: Settings' card and the dot in the menu.
    if (this.role === "panel") {
      cx.spawn(async (cx) => {
        for (;;) {
          await updater.changed();
          this.redraw(cx);
        }
      });
    }
    // The network's news redraws the strip only when its warning changes, and
    // the panel only while it shows the Network page.
    cx.spawn(async (cx) => {
      for (;;) {
        const light = JSON.stringify(net.light(hub.config.net.light));
        await net.changed();
        const wanted =
          this.role === "strip"
            ? JSON.stringify(net.light(hub.config.net.light)) !== light
            : this.page === "network";
        if (wanted) this.redraw(cx);
      }
    });
    cx.spawn(async (cx) => {
      for (;;) {
        this.command(await nextCommand(), cx);
        this.redraw(cx);
      }
    });
    const tick = (cx: AsyncContext) => {
      if (this.atSide) side.copy = this;
      if (this.role === "strip") hub.strips.add(this);
      for (const gone of copies.tick(this)) gone.release();
      hub.tick(this, cx);
      const n = hub.config.net;
      net.tick(this, cx, { ping: n.ping, light: n.light });
      const u = hub.config.updates;
      updater.tick(this, cx, { check: u.check, auto: u.auto }, modName());
      tickUi(this, cx);
    };
    tick(cx);
    // Every second: the hubs only work when their intervals have passed.
    cx.timer.every(1000, (cx) => {
      tick(cx);
      // Not as soon as there's news: that comes from another copy, whose tasks can't ask for parts.
      this.lookForRequests(cx);
      closeReplaced(HANDOVER_MS);
      this.closeLost();
      this.refit();
      this.board?.tick(herdrWindow()?.active !== false);
    });
    // Reset countdowns and "updated … ago" are text that ages.
    cx.timer.every(this.role === "strip" ? 30_000 : 5000, (cx) => this.redraw(cx));
  }

  override close(): void {
    this.board?.close();
    this.release();
    if (this.overlay === null || this.left) return;
    // Closed, not handed over to another window: what Settings said last is old news.
    hub.clearMessage();
    panel = null;
  }

  /** Hands on what this copy does for all of them: it closes, or a reload has stopped it. */
  private release(): void {
    copies.leave(this);
    hub.strips.delete(this);
    hub.detach(this);
    net.detach(this);
    updater.detach(this);
    detachUi(this);
    if (side.copy === this) side.copy = null;
  }

  /** The page this copy shows. */
  private get page(): Page {
    return (this.atSide ? side.page : this.picked) ?? lastPage;
  }

  /** In a window that opened unseen, to be measured. */
  private get unseen(): boolean {
    return this.inWindow && this.at === null;
  }

  /** Another window has taken over from this one, which is about to close. */
  private get left(): boolean {
    return this.overlay !== null && panel !== null && panel.id !== this.overlay;
  }

  /** Commands from keys.json, the palette or `herdr-app do cockpit.<command>`. */
  private command(c: string, cx: AsyncContext): void {
    // Herdr's own keys from pane to pane got here. There's nothing for them in the status bar.
    if (c === "focus") {
      if (this.board === null) toTerminal();
      else this.board.come(this.door);
      return;
    }
    // For an agent installing or removing Cockpit: works from the panel as well as the strip.
    if (c === "setup" || c === "remove") {
      if (c === "setup") this.addToStatusBar(cx);
      else this.takeOut(removeFromLayout, cx);
      return;
    }
    // With a strip showing, it answers; without one, the panel does.
    if (this.role === "panel" && hub.strips.size > 0) return;
    if (c === "speedtest" && !hub.demo) net.startTest();
    const page = c === "speedtest" ? "network" : c;
    if (isPage(page)) {
      if (this.role === "panel") this.go(page, cx);
      else this.show(page, cx);
    } else if (c === "panel") {
      if (this.role === "strip" || this.atSide) this.toggle(cx);
    } else if (c === "keys") this.toggleKeys(cx);
    else if (c === "waiting") this.toWaiting();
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
    } else if (c.startsWith(SHOW) && hidden.delete(c.slice(SHOW.length)))
      hub.job(this, cx, () => hub.setConfig(c.slice(SHOW.length), true));
  }

  /** A right click in the status bar hides what it's on. A click on the note about it brings that back. */
  private hide(setting: string, cx: Context): void {
    const label = fieldFor(setting)?.label;
    const group = SETTINGS_GROUPS.find((g) => g.parts.some((x) => x.settings.includes(setting)));
    // Demo mode's bar has settings of its own.
    const own = hub.shownConfig() === hub.config;
    if (!own || label === undefined || group === undefined) return;
    // Where there are no limits, that's what stands in their place.
    const spent = setting === "strip.fiveHour" && hub.model().spent !== null;
    hidden.add(setting);
    hub.job(this, cx, () => hub.setConfig(setting, false));
    notify({
      title: `Hidden: ${spent ? "What you spent" : label}`,
      body: `Click here to bring it back. Later, it's in Settings → ${group.label}${spent ? ` → ${label}` : ""}.`,
      timeout: 7000,
      action: { name: `${modName()}.${SHOW}${setting}` },
    });
  }

  /** Opens the panel on the page it showed last, or closes it when it's open. */
  private toggle(cx: Context | AsyncContext): void {
    if (shown() !== null) this.shut();
    else this.show(lastPage, cx);
  }

  /** The open panel; this one where no other is known. */
  private get openCopy(): Cockpit | null {
    return (sideOpen() ? side.copy : panel?.copy) ?? (this.role === "panel" ? this : null);
  }

  /** Takes the keyboard into the panel, which opens for it, or back to the terminal. */
  private toggleKeys(cx: AsyncContext): void {
    const open = this.openCopy;
    if (open?.board?.memory) open.leaveKeys();
    else if (open !== null) open.board?.come(open.door);
    else {
      if (shown() === null) this.show(lastPage, cx);
      const place = { at: menuItem(lastPage), trail: [] };
      if (side.copy === null || !opensAtSide()) handed = { place, last: null, stops: [] };
      else side.copy.board?.come(place.at);
    }
  }

  /** Where the keyboard comes in: at its page's name in the menu. */
  private get door(): string {
    const { page } = this;
    return menuItem(isHomePage(page) ? page : "settings");
  }

  /** Takes over the keyboard from the panel before this one, if that had it. */
  private takeOver(): void {
    if (handed !== null) this.board?.take(handed);
    handed = null;
  }

  /** Gives the keyboard back to the terminal, if this panel has it. An open dropdown closes: it needs Escape. */
  private leaveKeys(): void {
    if (!this.board?.memory) return;
    this.dropdown = null;
    this.board.leave();
  }

  /** Escape closes an open dropdown, or the window; at the side it goes back to the terminal. Herdr closes its dialogs by itself. */
  private escape(cx: Context): boolean {
    if (this.dropdown !== null) {
      this.dropdown = null;
      this.redraw(cx);
    } else if (this.inWindow) closeWindow();
    else if (this.atSide) this.leaveKeys();
    else return false;
    return true;
  }

  /** A click on the status bar item for `page`. */
  private clicked(page: Page, cx: Context): void {
    if (clickCloses(page, shown())) this.shut();
    else this.show(page, cx, page);
  }

  /** Opens the panel on `page`, or turns the open one to it; `by` is the status bar item's page. */
  private show(page: Page, cx: Context | AsyncContext, by: Page | null = null): void {
    if (shown()?.page === page) return;
    const column = sideColumn(modName());
    if (!opensAtSide()) {
      remember(page);
      // A column that's still there goes out once the window shows.
      side.leaving = column !== null;
      this.open(page, null, by);
      return;
    }
    closeWindow();
    if (side.copy === null) {
      remember(page);
      side.page = page;
    } else side.copy.go(page, cx);
    side.by = by;
    if (column?.hidden) run("layout.show", { id: column.id });
    hub.publish();
    if (column !== null) return;
    // The first time: this layout has Cockpit's strip, from before there was a column.
    this.addSide(cx, (ok) => {
      if (!ok) this.open(page, null, by);
      // While there are first steps to do, those tell it.
      else if (this.setupState() === null)
        hub.say("Cockpit opens at the side now. For a window: Settings → General.");
    });
  }

  /** Puts the column at the side in the layout, open; `then` hears whether that worked. */
  private addSide(cx: Context | AsyncContext, then: (ok: boolean) => void): void {
    const width = this.sideWidth();
    this.setup(
      (mod, cx) => openAtSide(mod, cx, width),
      cx,
      (ok) => {
        side.failed = !ok;
        then(ok);
      },
    );
  }

  /** How wide the column at the side starts in this Herdr window, logical px. */
  private sideWidth(): number {
    this.lookAround();
    return sideWidth(this.windowSize.width / this.zoom());
  }

  /**
   * The palette's "Cockpit" opens this mod in a dialog. Once Cockpit is in the
   * layout it shows at the side instead, and the dialog closes unseen.
   */
  private toSide(): boolean {
    if (this.overlay === null || this.inWindow || !opensAtSide()) return false;
    const column = sideColumn(modName());
    if (column === null && hub.strips.size === 0) return false;
    // The strip adds a column that isn't there yet: this copy won't be here to.
    if (column === null) run(`${modName()}.${lastPage}`);
    else if (column.hidden) run("layout.show", { id: column.id });
    closeOverlay(this.overlay);
    this.closing = true;
    return true;
  }

  /** Closes the panel, or hides the column it's in. */
  private shut(): void {
    leaveLogbook();
    const column = sideColumn(modName());
    if (column !== null && !column.hidden) {
      const had = Boolean(side.copy?.board?.memory);
      run("layout.hide", { id: column.id });
      if (had) toTerminal();
      hub.clearMessage();
      side.copy?.forget();
    }
    closeWindow();
  }

  /**
   * Lets go of what a window loses by closing: the column's copy lives on while it's hidden.
   * Not private: the copy that hides the column asks the one that's in it.
   */
  forget(): void {
    this.dropdown = null;
    this.revealed = false;
    this.flash = null;
  }

  /** The column's ×: the panel is gone from sight at once, and a moment later from its place. */
  private dismiss(cx: Context): void {
    if (this.closing) return;
    this.closing = true;
    this.leaveKeys();
    this.redraw(cx);
    cx.spawn(async (cx) => {
      await cx.sleep(DOUBLE_CLICK_MS);
      // Meanwhile the status bar may have turned it to another page.
      if (this.closing) this.shut();
      this.closing = false;
    });
  }

  /** Turns this panel to another page, from the menu or a link. */
  private go(page: Page, cx: Context | AsyncContext): void {
    const from = this.page;
    this.closing = false;
    if (this.left || page === from) return;
    // What Claude's card on it said last is old news.
    if (from === "settings/general") hub.clearMessage();
    this.dropdown = null;
    leaveLogbook();
    remember(page);
    if (this.inWindow) {
      this.open(page);
      return;
    }
    if (this.atSide) side.page = page;
    else this.picked = page;
    this.natural = null;
    this.lines = [];
    this.board?.turn();
    this.redraw(cx);
  }

  /**
   * Opens a window with `page`. Herdr makes a window as tall as what's in it
   * and keeps its top edge, but it's the bottom edge, with the menu on it, that
   * should stay in place. So each page opens twice: first without a height, to
   * be measured unseen, then where that height puts it. A window it takes over
   * from stays until this one shows, so there's always one to see.
   *
   * A window, unlike a popup, opens where it's told even when a key or the
   * palette opened it. It has no window `key`: that would remember where it
   * was dropped, and its top edge with it, leaving a panel that changed height
   * hanging off that.
   */
  private open(page: Page, height: number | null = null, by = panel?.by ?? null): void {
    const at = height === null ? null : this.placeFor(height);
    const id = openOverlay({
      mod: modName(),
      kind: "window",
      ...(at === null
        ? // At the bottom, out of the pointer's way, and without a frame to see.
          { width: PANEL_WIDTH - 2 * FRAME, frame: "none", at: { x: 0, y: this.windowSize.height } }
        : { width: PANEL_WIDTH, at }),
      props: { role: "panel", page, window: true, at, height },
    });
    const spot = panel?.spot ?? null;
    handed = (panel?.copy ?? this).board?.memory ?? handed;
    if (panel !== null) replaced.set(panel.id, Date.now());
    panel = { id, page, by, spot, copy: null };
  }

  /** Where a panel this tall, if there's room, belongs: just above the status bar, or where it was dragged. */
  private placeFor(height: number): Corner {
    const size = { width: PANEL_WIDTH, height: Math.min(height, this.room()) };
    return windowCorner(size, this.windowSize, this.zoom(), PANEL_MARGIN, panel?.spot ?? null);
  }

  private lookAround(): void {
    try {
      this.windowSize = window.viewport_size();
    } catch {
      // There's no window in `herdr-app mod check`.
    }
  }

  private zoom(): number {
    const z = settings().zoom;
    return typeof z === "number" && z > 0 ? z : 1;
  }

  /** The tallest the panel may be on this screen, logical px; at the side, as tall as the column. */
  private room(): number {
    const { height } = this.windowSize;
    if (this.atSide && this.height !== null) return this.height;
    return this.role === "panel" && !this.inWindow
      ? dialogRoom(height, this.zoom(), FRAME)
      : roomFor(height, this.zoom(), PANEL_MARGIN);
  }

  /** How tall the page is, logical px: a home page as it was drawn, Settings as its content. */
  private get tall(): number | null {
    return isHomePage(this.page) ? this.height : this.natural;
  }

  /**
   * How tall to draw Settings: as its content, if there's room. Null draws it
   * without a set height, to find out. A window that has to move for another
   * height keeps its own until it opened again: grown where it is, it would
   * hang over the status bar.
   */
  private settingsHeight(): number | null {
    const { at, opened, natural } = this;
    if (natural === null) return null;
    const moves = at !== null && Math.abs(this.placeFor(natural).y - at.y) > REFIT_PX;
    return Math.min(moves && opened !== null ? opened : natural, this.room());
  }

  /**
   * The mod was loaded again while one window took over from another: both are
   * there again, and nothing knows that this one was about to close.
   */
  private closeLost(): void {
    if (this.overlay !== null && this.left && !replaced.has(this.overlay))
      closeOverlay(this.overlay);
  }

  /** The page was laid out: puts its window in its place, now that its height is known. */
  private measured(cx: Context): void {
    const height = this.tall;
    // One that opened to be measured has no timer to do this.
    if (this.unseen) this.closeLost();
    // An open dropdown stretches a short panel for a moment.
    if (height === null || this.dropdown !== null || this.left || !this.inWindow) return;
    if (this.unseen) {
      this.open(this.page, height);
      return;
    }
    closeReplaced();
    if (panel !== null && panel.copy === null) {
      panel.copy = this;
      this.takeOver();
    }
    if (side.leaving) {
      side.leaving = false;
      this.setup(openInWindow, cx);
    }
    this.refit();
  }

  /**
   * Opens the window again in its place when that has changed: its page grew
   * or shrank (agents came or went), or Herdr's window or zoom did. A window
   * can't move itself. Asked every second as well, for what this left undone.
   */
  private refit(): void {
    if (this.at === null || this.left) return;
    if (this.dropdown !== null || this.pressedFrom !== null) return;
    this.lookAround();
    const height = this.tall;
    if (height === null) return;
    const to = this.placeFor(height);
    if (Math.max(Math.abs(to.x - this.at.x), Math.abs(to.y - this.at.y)) <= REFIT_PX) return;
    const now = Date.now();
    if (now - refitAt < REFIT_MS) return;
    refitAt = now;
    this.open(this.page, height);
  }

  /** Opens the notes of the version just installed, or of the newest one out. */
  private whatsNew(): void {
    const url = updater.notesUrl();
    if (url !== null) void hub.openUrl(url);
  }

  /** Whether this copy shows the speed bar in another look than the plain one. */
  private showsScene(cfg: CockpitConfig): boolean {
    return (
      this.role === "panel" &&
      this.page === "claude" &&
      cfg.panel.speed &&
      cfg.speed.style !== "bar"
    );
  }

  /** A request that finished gets an accent on the speed bar, in two steps: its first moment, and the rest. */
  private lookForRequests(cx: AsyncContext): void {
    const cfg = hub.shownConfig();
    if (!this.showsScene(cfg)) return;
    const look = lookNow(cfg);
    const requests = hub.requests();
    const fresh = this.scene.see(requests, cfg.speed.count, Date.now());
    // The heartbeat's line moves on by itself while there's a beat on it.
    const passes = look === "heartbeat" && requests.length > 0;
    if (cfg.animation === "off" || !(fresh || passes)) return;
    this.redraw(cx);
    if (!fresh) return;
    cx.spawn(async (cx) => {
      await cx.sleep(holdMs(look));
      this.scene.start();
      this.redraw(cx);
    });
  }

  /** What a warning does when clicked: jump to the agent it's about, or open its page. */
  private act(action: LightAction): void {
    if (hub.demo) return;
    if (action.kind === "focus") jumpTo(action.pane);
    else if (action.kind === "waiting") this.toWaiting();
    else void hub.openUrl(action.url);
  }

  /** Goes to the agent that has waited for you the longest, or from there to the next one that waits. */
  private toWaiting(): void {
    if (hub.demo) return;
    const waiting = hub.waitingPanes();
    // With the keyboard in Cockpit you're at none of them.
    const at = this.openCopy?.board?.memory ? null : (focused()?.pane ?? null);
    const next = nextWaiting(waiting, at);
    if (next !== null) jumpTo(next);
    else
      notify({
        title: waiting.length === 0 ? "No agent needs you right now" : "No other agent needs you",
        timeout: 3000,
      });
  }

  private panelActions(): PanelActions {
    return {
      go: (page, cx) => this.go(page, cx),
      nextStyle: (cx) =>
        hub.job(this, cx, async (cx) => {
          const { style } = hub.config.speed;
          let saved: Promise<void> | null = null;
          if (style === SURPRISE.id) {
            surprises += 1;
            saveUi({ surprises });
          } else saved = hub.setConfig("speed.style", nextStyle(style));
          this.newLookAt = Date.now();
          this.showFor(NAME_MS, cx);
          await saved;
        }),
      hideSaver: (key, cx) => {
        hiddenSaver = key;
        this.redraw(cx);
      },
      glideSpan: (span, cx) => {
        if (span === glideSpan) return;
        glideSpan = span;
        saveUi({ glideSpan: span });
        this.redraw(cx);
      },
      refresh: (cx) => {
        net.refresh();
        this.redraw(cx);
      },
      close: this.closes,
      focusAgent: jumpTo,
      toggleDropdown: (kind, cx) => {
        this.dropdown = kind;
        this.redraw(cx);
      },
      nameWidth: (width) => {
        this.nameWidth = width / this.zoom();
      },
      pick: (kind, value, target, cx) => {
        this.dropdown = null;
        this.redraw(cx);
        if (hub.demo) return;
        hub.job(this, cx, () => hub.typeInto(target.terminal, `/${kind} ${value}`, target.name));
      },
      act: (action) => this.act(action),
      addToStatusBar: (cx) => this.addToStatusBar(cx),
      showSetup: (on, cx) => {
        hub.job(this, cx, () => hub.setConfig("panel.setup", on));
      },
      ...this.connecting(),
    };
  }

  /** Connecting Claude Code, and disconnecting it. */
  private connecting(): ConnectActions & Pick<SettingsActions, "apply"> {
    const job = (cx: Context, work: () => Promise<void>) =>
      hub.job(this, cx, work, () => hub.connectEnded());
    return {
      connect: (cx) =>
        job(cx, async () => {
          await hub.now("connect");
          if (hub.connected) hub.say("Connected. Your limits come with Claude Code's next reply.");
        }),
      prepare: (cx, action) => job(cx, () => hub.prepare(action)),
      apply: (cx) => job(cx, () => hub.apply()),
      cancel: () => hub.cancel(),
    };
  }

  /** What the panel's × does; null in a dialog, which closes with Esc. */
  private get closes(): ((cx: Context) => void) | null {
    if (this.inWindow) return closeWindow;
    return this.atSide ? (cx) => this.dismiss(cx) : null;
  }

  /**
   * Changes the layout, and then tells how that went. Adding to one of Herdr's
   * own layouts switches to a copy, which can close this window: the hub keeps
   * the outcome for whichever copy shows next.
   */
  private setup(
    change: (mod: string, cx: AsyncContext) => Promise<SetupResult>,
    cx: Context | AsyncContext,
    then: (ok: boolean, cx: AsyncContext) => void | Promise<void> = () => {},
  ): void {
    if (!hub.beginSetup()) return;
    let result: SetupResult | null = null;
    hub.job(
      this,
      cx,
      async (cx) => {
        try {
          result = await change(modName(), cx);
        } catch (e) {
          result = { ok: false, text: e instanceof Error ? e.message : String(e) };
        }
        hub.endSetup(result);
        await then(result.ok, cx);
      },
      // Taking Cockpit out can close this copy halfway.
      () => {
        if (result === null) hub.endSetup(null);
      },
    );
  }

  /** Puts Cockpit in the status bar, and its column at the side when it opens there, on the page this shows. */
  private addToStatusBar(cx: Context | AsyncContext): void {
    if (hub.demo) return;
    const width = opensAtSide() ? this.sideWidth() : null;
    if (this.overlay !== null) side.page = this.page;
    this.setup(
      (mod, cx) => addToStatusBar(mod, cx, width),
      cx,
      async (ok, cx) => {
        // The column takes over from the dialog this was in.
        if (ok && width !== null && (await until(cx, sideOpen))) closeWindow();
      },
    );
  }

  /** Takes Cockpit's strip out of the layout, or all of Cockpit. */
  private takeOut(part: typeof removeFromLayout, cx: Context | AsyncContext): void {
    if (!hub.demo) this.setup(part, cx);
  }

  /** Changes the settings. If that changes where the panel opens, this one moves there. */
  private save(change: () => Promise<void>, cx: Context): void {
    const before = hub.config.panel.place;
    hub.job(this, cx, async (cx) => {
      await change();
      const { place } = hub.config.panel;
      if (place !== before) this.moveTo(place, cx);
    });
  }

  /** Goes on at the side, or in a window, with the page it's on; the old place closes once the new one shows. */
  private moveTo(place: Place, cx: AsyncContext): void {
    side.failed = false;
    const column = sideColumn(modName());
    if (place === "side") {
      // Without Cockpit in the layout there's no side to go to yet: Add comes with one.
      if (column === null && !inStatusBar(modName())) return;
      Object.assign(side, { page: this.page, by: null, leaving: false });
      handed = this.board?.memory ?? null;
      this.addSide(cx, (ok) => {
        if (ok) closeWindow();
      });
    } else if (this.atSide) {
      side.leaving = true;
      this.open(this.page);
    } else if (column !== null) this.setup(openInWindow, cx);
  }

  /** The first steps on Claude's page while one is left, or null. */
  private setupState(): SetupState | null {
    if (hub.demo || !hub.config.panel.setup) return null;
    const placed = inStatusBar(modName());
    if (placed && hub.connected !== false) return null;
    const n = hub.setupNote;
    return {
      placed,
      side: opensAtSide(),
      note: n && Date.now() - n.at < SETUP_NOTE_MS ? { text: n.text, ok: n.ok } : null,
      busy: hub.setupBusy,
      connect: hub.connect,
      own: hub.ownLine,
    };
  }

  /** The note over the panel's foot: what was typed into an agent, or "Copied …". */
  private note(): { text: string; error: boolean } | null {
    const now = Date.now();
    const n = hub.note && now - hub.note.at < NOTE_MS ? hub.note : null;
    const f = this.flash && now - this.flash.at < FLASH_MS ? this.flash : null;
    const newest = n && f ? (n.at > f.at ? n : f) : (n ?? f);
    return newest ? { text: newest.text, error: newest.error } : null;
  }

  /** The Network page's facts (the sample's in demo mode) and what its controls do. */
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
        this.redraw(cx);
      },
      reveal: (cx) => {
        this.revealed = !this.revealed;
        this.redraw(cx);
      },
      copy: (text, cx) => this.copy(text, `Copied ${text}`, cx),
    };
    return { info, actions, checked: checkedWords(check, cfg.display.clock) };
  }

  /** Copies a text, and says so above the menu for a moment. */
  private copy(text: string, said: string, cx: Context): void {
    cx.write_to_clipboard(text);
    this.flash = { text: said, error: false, at: Date.now() };
    this.showFor(FLASH_MS, cx);
  }

  /** Draws now, and again once what shows only for a moment is over. */
  private showFor(ms: number, cx: AsyncContext): void {
    this.redraw(cx);
    cx.spawn(async (cx) => {
      await cx.sleep(ms + 100);
      this.redraw(cx);
    });
  }

  /** The Dates page: the calendars and kinds picked in Settings. */
  private dates(cfg: CockpitConfig): { view: DatesView; actions: DatesActions } {
    const { today, calendars, kinds, key } = datePicks(cfg);
    if (datesMemo?.key !== key) datesMemo = { key, view: datesView(calendars, kinds, today) };
    const actions: DatesActions = {
      open: (url) => {
        if (!hub.demo) void hub.openUrl(url);
      },
      settings: (cx) => this.go("settings/dates", cx),
    };
    return { view: datesMemo.view, actions };
  }

  /** The Logbook: the page as it was asked for, of the last count (the sample's in demo mode). */
  private logbook(cfg: CockpitConfig): {
    model: LogbookModel;
    ask: Ask;
    actions: LogbookActions;
  } {
    const now = Date.now() / 1000;
    const book = hub.demo ? demoLogbook(now) : hub.logbook;
    const open = hub.demo ? DEMO_OPEN : hub.openSessions();
    const { privacy } = cfg.display;
    const tall = this.atSide || this.room() >= WHOLE_YEAR_ROOM;
    const key = JSON.stringify([logAsk, dayKey(now), privacy, tall, [...open]]);
    if (logMemo === null || logMemo.book !== book || logMemo.key !== key) {
      const around = { now, home: paths().home, privacy, open, tall };
      logMemo = { book, key, model: logbookModel(book, logAsk, around) };
    }
    const ask = (change: Partial<Ask>, cx: Context) => {
      const was = logAsk;
      logAsk = { ...logAsk, ...change };
      const { span, by, whole } = logAsk;
      if (!sameSwitches(logAsk, was)) saveUi({ logSpan: span, logBy: by, logWhole: whole });
      this.redraw(cx);
    };
    const actions: LogbookActions = {
      ask,
      go: (go, cx) => {
        if (go.kind === "project") ask({ project: go.project, all: false }, cx);
        else if (go.kind === "all") ask({ all: go.all }, cx);
        else if (go.kind === "conversations") ask({ by: "conversations", all: false }, cx);
        else if (go.kind === "copy")
          this.copy(go.command, "Copied the command that opens it again", cx);
        else jumpTo(go.pane);
      },
    };
    return { model: logMemo.model, ask: logAsk, actions };
  }

  private settingsActions(): SettingsActions {
    return {
      createDates: (cx) => hub.job(this, cx, (acx) => hub.createOwnDates(acx)),
      copyDatesPath: (cx) => {
        cx.write_to_clipboard(paths().datesFile);
        this.copiedAt = Date.now();
        this.showFor(FLASH_MS, cx);
      },
      close: this.closes,
      go: (page, cx) => this.go(page, cx),
      set: (cx, path, value) => this.save(() => hub.setConfig(path, value), cx),
      setBar: (cx, size) => {
        const now = barNow(hub.config);
        const next = size === "own" ? ownBar : barOf(size);
        if (next === null) return;
        if (sizeOf(now) === null) {
          ownBar = now;
          saveUi({ ownBar });
        }
        hub.job(this, cx, () => hub.setConfigs(next));
      },
      reset: (cx) => this.save(() => hub.resetConfig(), cx),
      ...this.connecting(),
      addToStatusBar: (cx) => this.addToStatusBar(cx),
      removeFromStatusBar: (cx) => this.takeOut(removeFromStatusBar, cx),
      checkUpdates: (cx, install) => {
        updater.checkNow(install);
        this.redraw(cx);
      },
      whatsNew: () => this.whatsNew(),
    };
  }

  /**
   * Has this copy drawn again. A drawing gets 50 ms, so what there is to show is
   * worked out here, and the parts that changed are asked for with it.
   */
  private redraw(cx: Pick<AsyncContext, "notify">): void {
    try {
      this.prepare();
    } catch {
      // The drawing fails at the same, and there Herdr shows what it is.
    }
    cx.notify();
  }

  private prepare(): void {
    hub.freshen();
    const cfg = hub.shownConfig();
    const { page, kept } = this;
    if (this.role === "strip") dotFor(cfg);
    else if (page === "dates") this.dates(cfg);
    else if (page === "logbook") this.logbook(cfg);
    else if (kept !== null) {
      if (page === "claude") readingFor(cfg);
      this.shown = this.look(cfg);
      kept.ahead(() => this.parts(cfg, kept.keep));
    }
  }

  /** The parts of the page, for `Kept.ahead`. */
  private parts(cfg: CockpitConfig, keep: Keep): void {
    const { page, width } = this;
    const p = this.colors(cfg);
    if (isHomePage(page)) {
      const { look, scene } = this.shown ?? this.look(cfg);
      panelParts(hub.model(), cfg, p, { page, width, look, scene, glideSpan, keep });
    } else settingsParts(hub.config, this.settingsWidth, p, keep);
  }

  /** The speed bar's look now, and what it's in the middle of. */
  private look(cfg: CockpitConfig): Pick<PanelState, "look" | "scene"> {
    const { tape } = hub.model();
    const moves = tape.moves && this.showsScene(cfg) && cfg.animation !== "off";
    const look = lookNow(cfg);
    const speed = { ...tape, energy: energyOf(tape) };
    return { look, scene: this.scene.show(speed, moves, Date.now(), look) };
  }

  private colors(cfg: CockpitConfig): Palette {
    const p = palette(glideMs(cfg.animation), cfg.display.colorBlind);
    // At the side the panel is part of the layout, on the terminals' own ground.
    // (A theme can have black terminals and dark text, as Herdr's Windows 98 has.)
    if (this.atSide && readable(p.background, p.foreground)) p.popover = p.chrome = p.background;
    return p;
  }

  private get settingsWidth(): number {
    return this.width || SIZE.panelWidth - 2 * FRAME;
  }

  /** As little as possible is done in here: see `redraw`, and src/ui/kept.ts for what takes long to draw. */
  override render(_cx: Context): NativeElement {
    return this.drawing.draw(() => this.picture(), this.again);
  }

  private picture(): NativeElement {
    drawFor(this.board);
    // Herdr also draws this when something about its agents changes.
    if (hub.outdated) hub.freshen();
    const cfg = hub.shownConfig();
    const p = this.colors(cfg);
    if (this.closing) {
      const el = calm(div().relative().size_full().bg(p.popover));
      return this.board?.held(el) ?? el;
    }
    this.lookAround();
    // Sizes come in window px.
    const zoom = this.zoom();
    const onSize = (size: { width: number }, cx: Context) => {
      const width = size.width / zoom;
      if (Math.round(width) === Math.round(this.width)) return;
      this.width = width;
      this.redraw(cx);
    };

    if (this.role === "strip") {
      if (this.width > 0) stripWidth = this.width;
      const strip = renderStrip(
        hub.model(),
        cfg,
        p,
        this.width,
        {
          open: (page, cx) => this.clicked(page, cx),
          act: (action) => this.act(action),
          hide: (setting, cx) => this.hide(setting, cx),
        },
        net.light(hub.config.net.light),
        dotFor(cfg),
      );
      return calm(strip).on_size_change(onSize);
    }
    // A dialog turns its pages by itself.
    if (panel?.id === this.overlay) panel.page = this.page;
    const { page, board } = this;
    const build = (again = false): NativeElement => {
      this.kept?.start(again);
      return isHomePage(page) ? this.homePage(page, cfg, p) : this.settingsPage(page, p);
    };
    const el = board?.draw({ ring: p.accent, ground: p.popover }, build) ?? build();
    return (this.inWindow ? this.dragged(el, FRAME * zoom) : calm(el))
      .when(this.unseen, (it) => it.invisible())
      .on_size_change((size, cx) => {
        onSize(size, cx);
        const height = size.height / zoom;
        if (this.atSide) {
          // The page fills the column, so it's drawn for how tall that is.
          if (height !== this.height) this.redraw(cx);
          this.height = height;
          return;
        }
        if (this.dropdown === null) this.height = height;
        this.measured(cx);
      });
  }

  /** Finds out where the window went when it's dragged by `el`; `frame` is what's around that, window px. */
  private dragged(el: NativeElement, frame: number): NativeElement {
    return el
      .on_mouse_down("left", (e) => {
        // Presses on the panel's controls stop before they get here.
        this.pressedFrom = cornerOf(e);
      })
      .on_mouse_up("left", () => {
        this.pressedFrom = null;
      })
      .on_mouse_move((e) => {
        const from = this.pressedFrom;
        if (from === null || e.pressed_button === "left") return;
        this.pressedFrom = null;
        // Herdr keeps a drag's moves and its release to itself: the first move
        // after it tells that the window went elsewhere, and where to.
        const at = cornerOf(e);
        if (at === null || Math.abs(at.x - from.x) + Math.abs(at.y - from.y) <= 2) return;
        this.at = { x: at.x - frame, y: at.y - frame };
        if (panel !== null) panel.spot = { x: this.at.x, bottom: this.at.y + e.bounds.height };
      });
  }

  /** Settings' list, or one of its groups. */
  private settingsPage(page: Page, p: Palette): NativeElement {
    const zoom = this.zoom();
    return renderSettings(
      {
        config: hub.config,
        warnings: hub.warnings,
        connect: hub.connect,
        connected: hub.connected,
        ownLine: hub.ownLine,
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
        bar: page === "settings/bar" ? this.bar(p) : null,
        group: groupOf(page),
        update: updater.state,
        updateWaiting: updater.waiting,
        surprise: surpriseNow(),
        keep: this.kept?.keep ?? unseen,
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
      {
        width: this.settingsWidth,
        fills: this.atSide,
        height: this.settingsHeight(),
        room: this.room(),
        scrolls: this.natural !== null && this.natural > this.room(),
        measured: (line, height, count, cx) => {
          const { lines } = this;
          lines.length = count;
          lines[line] = height;
          // The rest of them are told in a moment.
          if (lines.includes(undefined)) return;
          const content = lines.reduce<number>((sum, h) => sum + (h ?? 0), 0);
          const natural = Math.ceil(content / zoom - 0.01) + BARS;
          if (natural === this.natural) return;
          this.natural = natural;
          this.redraw(cx);
          this.measured(cx);
        },
      },
    );
  }

  /** The status bar's picture, for its page in Settings. */
  private bar(p: Palette): BarInfo {
    const cfg = hub.config;
    const size = sizeOf(barNow(cfg));
    const light = net.light(cfg.net.light);
    return {
      shown: barItems(hub.model(), cfg, p, stripWidth, null, light, dotFor(cfg)),
      width: stripWidth,
      picked: size ?? "own",
      own: size === null || ownBar !== null,
    };
  }

  /** Any page but Settings. */
  private homePage(page: HomePage, cfg: CockpitConfig, p: Palette): NativeElement {
    if (page === "co2" || page === "logbook") hub.watchingUse();
    const m = hub.model();
    // The agent an open dropdown was for has gone, and the dropdown with it.
    if (m.header.target === null) this.dropdown = null;
    this.shown ??= this.look(cfg);
    return renderPanel(
      m,
      cfg,
      hub.warnings,
      p,
      {
        width: this.width,
        maxHeight: this.room(),
        fills: this.atSide,
        dropdown: this.dropdown,
        nameWidth: this.nameWidth,
        note: this.note(),
        setup: this.setupState(),
        page,
        ...this.shown,
        newLook: Date.now() - this.newLookAt < NAME_MS,
        glideSpan,
        hiddenSaver,
        reading: page === "claude" ? readingFor(cfg) : null,
        network: page === "network" ? this.network(cfg) : null,
        dates: page === "dates" ? this.dates(cfg) : null,
        logbook: page === "logbook" ? this.logbook(cfg) : null,
        updateWaiting: updater.waiting,
        keep: this.kept?.keep ?? unseen,
      },
      this.panelActions(),
    );
  }
}
