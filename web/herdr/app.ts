// `herdr` for a browser: a computer with nothing on it but the demo's files,
// kept in memory, and a window with a layout that Cockpit is in. Every function
// has the type Herdr gives it.

import type * as Herdr from "../../types/herdr/herdr.d.ts";
import {
  Copy,
  currentProps,
  redraw,
  screenScale,
  screenSize,
  setScreen,
  type Props,
  type View,
} from "./view.ts";

export type { AgentInfo } from "../../types/herdr/herdr.d.ts";

// ---- the computer ---------------------------------------------------------------

/** The demo's files, by path. They're gone when the page is. */
export const files = new Map<string, string>();
const HOME = "/home/you";
export const home: typeof Herdr.home = () => HOME;
export const appHome: typeof Herdr.appHome = () => `${HOME}/.config/herdr-app`;
export const checking: typeof Herdr.checking = () => false;

export const readTextFile: typeof Herdr.readTextFile = async (path) => files.get(path) ?? null;
export const writeTextFile: typeof Herdr.writeTextFile = async (path, text, expected) => {
  if ((files.get(path) ?? null) !== expected) throw new Error("the file changed meanwhile");
  files.set(path, text);
  if (path === layoutFile) queueMicrotask(showLayout);
  return null;
};
/** Only Cockpit itself changes files here, so there's never news of a change. */
export const watchFolder: typeof Herdr.watchFolder = () =>
  Object.assign(new Promise<string[]>(() => {}), { cancel() {} });
/** There are no programs. Cockpit copes, as on a computer that lacks them. */
export const exec: typeof Herdr.exec = async (program) => {
  throw new Error(`the demo has no ${program}`);
};
/** Nor is there an internet: the build puts this in the place of `fetch`. */
export const fetch = async (url: string): Promise<never> => {
  throw new Error(`the demo asks nothing of ${url}`);
};

// ---- Herdr ------------------------------------------------------------------------

export const props: typeof Herdr.props = currentProps;
export const agents: typeof Herdr.agents = () => [];
export const focused: typeof Herdr.focused = () => null;
export const settings: typeof Herdr.settings = () => ({ zoom: 1 });
export const window: typeof Herdr.window = () => ({
  platform: "linux",
  titlebar: "none",
  buttons: false,
  maximized: false,
  fullscreen: false,
  active: true,
  visible: !document.hidden,
});
let colors: Record<string, string> = {};
export const theme: typeof Herdr.theme = () => colors;
export function setTheme(to: Record<string, string>): void {
  colors = to;
  redraw();
}

let waiting: ((command: string) => void)[] = [];
export const nextCommand: typeof Herdr.nextCommand = () =>
  new Promise((done) => void waiting.push(done));
/** `herdr-app do cockpit.<command>`. */
export function command(name: string): void {
  const all = waiting;
  waiting = [];
  for (const done of all) done(name);
}

// ---- the layout ---------------------------------------------------------------------

const LAYOUT = "main-cockpit";
/** The layout that shows. A change to its file shows at once, as in Herdr. */
export const layoutFile = `${appHome()}/layouts/${LAYOUT}.json`;
export const layouts: typeof Herdr.layouts = () => ["main", LAYOUT];
export const shared: typeof Herdr.shared = (key) => (key === "layout" ? LAYOUT : null);

interface LayoutNode {
  id?: string;
  size?: { px?: number };
  min?: number;
  max?: number;
  hidden?: boolean;
  content?: { mod?: string; props?: Props };
  children?: LayoutNode[];
}
let shown: LayoutNode = {};
export const layout: typeof Herdr.layout = () => shown;

/** What Herdr remembers of blocks apart from the layout's file, by their ids. */
const hidden = new Set<string>();
const dragged = new Map<string, number>();
export const run: typeof Herdr.run = (name, args) => {
  const id = String(args?.id);
  if (name === "layout.hide") hidden.add(id);
  else if (name === "layout.show") hidden.delete(id);
  else return null;
  queueMicrotask(showLayout);
  return null;
};

/** Where the page draws the mod's blocks, by their role, and the copies in there. */
interface Place {
  at: HTMLElement;
  copy: Copy | null;
  node: LayoutNode | null;
}
const places = new Map<string, Place>();
const flat = (n: LayoutNode): LayoutNode[] => [n, ...(n.children ?? []).flatMap(flat)];

/**
 * Shows the layout as its file has it. The mod's copy in a block starts the
 * first time that shows, and ends when the layout no longer has it.
 */
function showLayout(): void {
  shown = JSON.parse(files.get(layoutFile) ?? "{}");
  const nodes = flat(shown);
  for (const node of nodes) {
    if (node.id === undefined) continue;
    node.hidden = hidden.has(node.id);
    const px = dragged.get(node.id);
    if (px !== undefined) node.size = { px };
  }
  for (const [role, place] of places) {
    place.node = nodes.find((n) => n.content?.props?.role === role) ?? null;
    place.at.hidden = place.node?.hidden !== false;
    if (place.node === null) {
      place.copy?.close();
      place.copy = null;
    } else if (!place.at.hidden && mod !== null) {
      place.at.style.setProperty("--width", `${place.node.size?.px}px`);
      place.copy ??= new Copy(mod, place.node.content?.props ?? {}, place.at);
    }
  }
  redraw();
}

let mod: (new () => View) | null = null;
let into: HTMLElement | null = null;
/** Counts the windows and notes. */
let ids = 0;
/** Starts the mod in the layout: its blocks are drawn `where` their roles say, its windows open in `screen`. */
export function start(
  Mod: new () => View,
  screen: HTMLElement,
  where: Record<string, HTMLElement>,
): void {
  mod = Mod;
  into = screen;
  setScreen(screen);
  for (const [role, at] of Object.entries(where)) places.set(role, { at, copy: null, node: null });
  showLayout();
}

/** Dragging `edge` makes the block with this role, on its right, wider or narrower. */
export function stretch(edge: HTMLElement, role: string): void {
  let from = { x: 0, width: 0 };
  edge.addEventListener("pointerdown", (e) => {
    from = { x: e.clientX, width: places.get(role)?.at.offsetWidth ?? 0 };
    edge.setPointerCapture(e.pointerId);
  });
  edge.addEventListener("pointermove", (e) => {
    const { id, min = 0, max = Infinity } = places.get(role)?.node ?? {};
    if (id === undefined || !edge.hasPointerCapture(e.pointerId)) return;
    const px = from.width - (e.clientX - from.x) / screenScale();
    dragged.set(id, Math.round(Math.min(max, Math.max(min, px))));
    showLayout();
  });
}

// ---- notes ------------------------------------------------------------------------

/** A note at the top right, for a while. A click on it runs its action. */
export const notify: typeof Herdr.notify = ({ title, body, timeout = 6000, action }) => {
  const id = `note-${++ids}`;
  const note = document.createElement("button");
  note.className = "note";
  const head = document.createElement("b");
  head.textContent = title;
  note.append(head, body ?? "");
  const end = (): void => note.remove();
  note.addEventListener("click", () => {
    end();
    if (action) command(action.name.slice(action.name.indexOf(".") + 1));
  });
  setTimeout(end, timeout);
  into?.append(note);
  return id;
};

// ---- windows ----------------------------------------------------------------------

interface Open {
  frame: HTMLElement;
  copy: Copy | null;
}
const open = new Map<string, Open>();

export const openOverlay: typeof Herdr.openOverlay = (spec) => {
  const id = `overlay-${++ids}`;
  if (mod === null || into === null) return id;
  const frame = document.createElement("div");
  frame.className = spec.frame === "none" ? "window bare" : "window";
  const at = typeof spec.at === "object" ? spec.at : { x: 0, y: 0 };
  frame.style.left = `${at.x}px`;
  frame.style.top = `${at.y}px`;
  frame.style.width = `${spec.width ?? 460}px`;
  frame.addEventListener("pointerdown", (e) => drag(frame, e));
  into.append(frame);
  const me: Open = { frame, copy: null };
  open.set(id, me);
  // The one who asked gets the id before the window is drawn.
  const Mod = mod;
  queueMicrotask(() => {
    if (open.has(id)) me.copy = new Copy(Mod, { ...spec.props, overlay: id }, frame);
  });
  return id;
};
export const closeOverlay: typeof Herdr.closeOverlay = (id) => {
  const me = open.get(id);
  open.delete(id);
  me?.copy?.close();
  me?.frame.remove();
  return null;
};

/**
 * A press on the panel that none of its controls stopped drags its window. As
 * in Herdr, the view hears nothing of the drag's moves, nor of its release.
 */
function drag(frame: HTMLElement, down: PointerEvent): void {
  // A finger scrolls the page instead.
  if (down.button !== 0 || down.pointerType === "touch") return;
  const [x, y] = [frame.offsetLeft, frame.offsetTop];
  const [size, scale] = [screenSize(), screenScale()];
  let moved = false;
  const move = (e: PointerEvent): void => {
    const [dx, dy] = [(e.clientX - down.clientX) / scale, (e.clientY - down.clientY) / scale];
    moved ||= Math.abs(dx) + Math.abs(dy) > 3;
    if (!moved) return;
    e.stopPropagation();
    frame.style.left = `${Math.min(size.width - 60, Math.max(60 - frame.offsetWidth, x + dx))}px`;
    frame.style.top = `${Math.min(size.height - 40, Math.max(0, y + dy))}px`;
  };
  const up = (e: PointerEvent): void => {
    removeEventListener("pointermove", move, true);
    removeEventListener("pointerup", up, true);
    if (moved) e.stopPropagation();
  };
  addEventListener("pointermove", move, true);
  addEventListener("pointerup", up, true);
}
