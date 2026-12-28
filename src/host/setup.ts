// Putting Cockpit into the layout from inside Herdr, and taking it out: its
// strip in the status bar, and the column at the side its pages can open in.
// The layout showing now is changed in place when it's the person's own, or,
// when it's one of Herdr's (reset at every start), copied with Cockpit in it.

import type { AsyncContext } from "gpui-kit";
import { appHome, layout, layouts, readTextFile, run, shared, writeTextFile } from "herdr";
import {
  addSide,
  addStrip,
  copyNameFor,
  findSide,
  hasStrip,
  removeSide,
  removeStrip,
  type LayoutNode,
} from "../core/setup.ts";
import { paths } from "./env.ts";

/** Herdr's own layouts: replaced at every start, so Cockpit goes into a copy of them. */
const SHIPPED = new Set(["main", "terminals", "win98"]);

/** Takes a layout's tree, and gives the changed one; null when there's nothing to change. */
type Change = (tree: unknown, mod: string) => LayoutNode | null;

export interface SetupResult {
  ok: boolean;
  text: string;
}

/** The name of the layout showing now. */
export function shownLayout(): string {
  const name = shared("layout");
  return typeof name === "string" ? name : "";
}

export function inStatusBar(mod: string): boolean {
  return hasStrip(layout(), mod);
}

/** Cockpit's column at the side, in the layout showing now; null when that has none. */
export function sideColumn(mod: string): { id: string; hidden: boolean } | null {
  return findSide(layout(), mod);
}

/** Waits for something to be so, 3 s at most; false when it isn't by then. */
export async function until(cx: AsyncContext, test: () => boolean, ms = 3000): Promise<boolean> {
  for (let waited = 0; waited < ms; waited += 150) {
    if (test()) return true;
    await cx.sleep(150);
  }
  return test();
}

const fileOf = (name: string): string => `${paths().layoutsDir}/${name}.json`;
const why = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Is this layout one of Herdr's own? A newer Herdr may have more: it keeps a list of what it installed. */
async function isShipped(name: string): Promise<boolean> {
  if (SHIPPED.has(name)) return true;
  const list = await readTextFile(`${appHome()}/installed.json`).catch(() => null);
  return list?.includes(`"layout:${name}"`) === true;
}

/**
 * Changes the person's own layout, the one showing now, in its file: Herdr
 * shows that at once, and windows stay open. `done` tells whether it did; if
 * not, the file is put back. Null when it worked, else what went wrong.
 * (`layout.set` can't do this: it takes 16 levels, and Herdr's main layout
 * has more with a bar along the bottom.)
 */
async function rewrite(
  change: Change,
  mod: string,
  done: () => boolean,
  cx: AsyncContext,
): Promise<string | null> {
  const file = fileOf(shownLayout());
  try {
    const before = await readTextFile(file);
    const tree = change(JSON.parse(before ?? "null"), mod);
    if (tree === null) return `There's nothing to change in ${file}.`;
    const after = JSON.stringify(tree, null, 2) + (before?.endsWith("\n") ? "\n" : "");
    await writeTextFile(file, after, before);
    if (await until(cx, done)) return null;
    await writeTextFile(file, before ?? "", after);
    return "Herdr didn't take the change to your layout.";
  } catch (e) {
    return `Couldn't change ${file}: ${why(e)}`;
  }
}

/**
 * Puts Cockpit into the layout showing now. A layout of Herdr's gets a copy
 * ("main-cockpit"), written as a file and switched to as the very last step:
 * a switch ends the old layout's copies and closes their windows, so nothing
 * may follow it. (The palette's dialog stays.)
 */
async function put(
  change: Change,
  mod: string,
  there: () => boolean,
  text: string,
  cx: AsyncContext,
): Promise<SetupResult> {
  const name = shownLayout() || "main";
  if (!(await isShipped(name))) {
    const problem = await rewrite(change, mod, there, cx);
    return problem === null ? { ok: true, text: `${text}.` } : { ok: false, text: problem };
  }

  const tree = change(layout(), mod);
  if (!tree) return { ok: false, text: "Herdr didn't say which layout is showing." };
  const copy = copyNameFor(name, layouts());
  const file = fileOf(copy);
  try {
    const existing = await readTextFile(file).catch(() => null);
    if (existing !== null) throw new Error(`${copy}.json exists already`);
    await writeTextFile(file, `${JSON.stringify(tree, null, 2)}\n`, null);
  } catch (e) {
    return { ok: false, text: `Couldn't write ${file}: ${why(e)}` };
  }
  await until(cx, () => layouts().includes(copy));
  run("layout.switch", { name: copy });
  return {
    ok: true,
    text: `${text}, in a copy of "${name}" called "${copy}". "${name}" stays as it was.`,
  };
}

/** Takes Cockpit, or a part of it, out of the layout showing now, and puts that back as it was. */
async function take(
  change: Change,
  mod: string,
  gone: () => boolean,
  text: string,
  cx: AsyncContext,
): Promise<SetupResult> {
  const problem = await rewrite(change, mod, gone, cx);
  return problem === null ? { ok: true, text } : { ok: false, text: problem };
}

/** Adds the strip to the layout showing now, and the column at the side when that gets a `width`. */
export async function addToStatusBar(
  mod: string,
  cx: AsyncContext,
  width: number | null,
): Promise<SetupResult> {
  if (inStatusBar(mod)) return { ok: true, text: "Cockpit is in your status bar already." };
  const where =
    addStrip(layout(), mod)?.where === "bottom"
      ? "in a bar of its own along the bottom (your layout has no status bar)"
      : "at the right end of your status bar";
  const change: Change = (tree) => {
    const placed = addStrip(tree, mod)?.tree ?? null;
    return width === null ? placed : (addSide(placed ?? tree, mod, width) ?? placed);
  };
  const there = () => inStatusBar(mod) && (width === null || sideColumn(mod) !== null);
  const text = `Cockpit is ${where}${width === null ? "" : ", and opens at the side"}`;
  return put(change, mod, there, text, cx);
}

/** Takes the strip out of the layout showing now, putting its status bar back as it was. */
export async function removeFromStatusBar(mod: string, cx: AsyncContext): Promise<SetupResult> {
  const gone = () => !inStatusBar(mod);
  if (gone()) return { ok: true, text: "Cockpit isn't in this layout's status bar." };
  const text = "Cockpit is out of the status bar. The panel still opens from the palette.";
  return take(removeStrip, mod, gone, text, cx);
}

/** Shows the column at the side; a layout that has none gets one, this wide. */
export async function openAtSide(
  mod: string,
  cx: AsyncContext,
  width: number,
): Promise<SetupResult> {
  const there = () => sideColumn(mod) !== null;
  const text = "Cockpit opens at the side now";
  const result = there()
    ? { ok: true, text: `${text}.` }
    : await put((tree) => addSide(tree, mod, width), mod, there, text, cx);
  // Herdr may remember it hidden, from an earlier time.
  const column = sideColumn(mod);
  if (column?.hidden) run("layout.show", { id: column.id });
  return result;
}

/** Takes the column out of the layout showing now, for a panel that opens in a window. */
export async function openInWindow(mod: string, cx: AsyncContext): Promise<SetupResult> {
  const gone = () => sideColumn(mod) === null;
  const text = "Cockpit opens in a window now.";
  return gone() ? { ok: true, text } : take(removeSide, mod, gone, text, cx);
}

/** Takes all of Cockpit out of the layout showing now, in one go: its copies in there end with it. */
export async function removeFromLayout(mod: string, cx: AsyncContext): Promise<SetupResult> {
  const gone = () => !inStatusBar(mod) && sideColumn(mod) === null;
  if (gone()) return { ok: true, text: "Cockpit isn't in this layout." };
  const change: Change = (tree) => {
    const bare = removeStrip(tree, mod);
    return removeSide(bare ?? tree, mod) ?? bare;
  };
  const text = "Cockpit is out of the layout. The panel still opens from the palette.";
  return take(change, mod, gone, text, cx);
}
