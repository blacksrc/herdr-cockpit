// `herdr` for a browser: a computer with nothing on it but the demo's files,
// kept in memory, and a window that Cockpit opens its panel in. Every function
// has the type Herdr gives it.

import type * as Herdr from "../../types/herdr/herdr.d.ts";
import { Copy, currentProps, screenScale, screenSize, setScreen, type View } from "./view.ts";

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
export const notify: typeof Herdr.notify = () => "";
export const run: typeof Herdr.run = () => null;
export const window: typeof Herdr.window = () => ({
  platform: "linux",
  titlebar: "none",
  buttons: false,
  maximized: false,
  fullscreen: false,
  active: true,
  visible: !document.hidden,
});
/** A layout with Cockpit in its status bar, where the page draws it. */
export const layout: typeof Herdr.layout = () => ({
  type: "row",
  children: [{ type: "block", content: { mod: "cockpit", props: { role: "strip" } } }],
});
export const layouts: typeof Herdr.layouts = () => ["main"];
export const shared: typeof Herdr.shared = (key) => (key === "layout" ? "main" : null);

let colors: Record<string, string> = {};
export const theme: typeof Herdr.theme = () => colors;
export function setTheme(to: Record<string, string>): void {
  colors = to;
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

// ---- windows ----------------------------------------------------------------------

let mod: (new () => View) | null = null;
let into: HTMLElement | null = null;
/** Starts the mod: its copy in the status bar is drawn in `strip`, and its windows open in `screen`. */
export function start(Mod: new () => View, screen: HTMLElement, strip: HTMLElement): Copy {
  mod = Mod;
  into = screen;
  setScreen(screen);
  return new Copy(Mod, { role: "strip" }, strip);
}

interface Open {
  frame: HTMLElement;
  copy: Copy | null;
}
const open = new Map<string, Open>();
let ids = 0;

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
