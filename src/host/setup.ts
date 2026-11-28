// Putting Cockpit in the status bar from inside Herdr, and taking it out: the
// layout showing now is changed in place when it's the person's own, or, when
// it's one of Herdr's (reset at every start), copied with the strip in it.

import type { AsyncContext } from "gpui-kit";
import { layout, layouts, readTextFile, run, shared, writeTextFile } from "herdr";
import { addStrip, freeLayoutName, hasStrip, removeStrip } from "../core/setup.ts";
import { paths } from "./env.ts";

/** Herdr's own layouts: replaced at every start, so Cockpit goes into a copy of them. */
const SHIPPED = new Set(["main", "terminals", "win98"]);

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

async function until(cx: AsyncContext, test: () => boolean, ms = 3000): Promise<boolean> {
  for (let waited = 0; waited < ms; waited += 150) {
    if (test()) return true;
    await cx.sleep(150);
  }
  return test();
}

/**
 * Adds the strip to the layout showing now. A layout of Herdr's gets a copy
 * ("main-cockpit"), written as a file and switched to as the very last step:
 * a switch closes windows, the panel's included, so nothing may follow it.
 */
export async function addToStatusBar(mod: string, cx: AsyncContext): Promise<SetupResult> {
  const name = shownLayout();
  const tree = layout();
  if (hasStrip(tree, mod)) return { ok: true, text: "Cockpit is in your status bar already." };
  const placed = addStrip(tree, mod);
  if (!placed) return { ok: false, text: "Herdr didn't say which layout is showing." };
  const where =
    placed.where === "status"
      ? "at the right end of your status bar"
      : "in a bar of its own along the bottom (your layout has no status bar)";

  if (name !== "" && !SHIPPED.has(name)) {
    run("layout.set", { layout: placed.tree });
    if (await until(cx, () => hasStrip(layout(), mod)))
      return { ok: true, text: `Cockpit is ${where}.` };
    // Herdr didn't take the change (one of its own layouts?): use a copy.
  }

  const base = name || "main";
  const copy = freeLayoutName(`${base}-cockpit`, layouts());
  const file = `${paths().layoutsDir}/${copy}.json`;
  try {
    const existing = await readTextFile(file).catch(() => null);
    if (existing !== null) throw new Error(`${copy}.json exists already`);
    await writeTextFile(file, `${JSON.stringify(placed.tree, null, 2)}\n`, null);
  } catch (e) {
    return {
      ok: false,
      text: `Couldn't write ${file}: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
  await until(cx, () => layouts().includes(copy));
  run("layout.switch", { name: copy });
  return {
    ok: true,
    text: `Cockpit is ${where}, in a copy of "${base}" called "${copy}". "${base}" stays as it was.`,
  };
}

/** Takes the strip out of the layout showing now, putting its status bar back as it was. */
export async function removeFromStatusBar(mod: string, cx: AsyncContext): Promise<SetupResult> {
  const out = removeStrip(layout(), mod);
  if (!out) return { ok: true, text: "Cockpit isn't in this layout's status bar." };
  run("layout.set", { layout: out });
  const ok = await until(cx, () => !hasStrip(layout(), mod));
  return ok
    ? { ok, text: "Cockpit is out of the status bar. The panel still opens from the palette." }
    : {
        ok,
        text: "Herdr didn't take the change; remove the cockpit block from the layout by hand.",
      };
}
