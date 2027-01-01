// What the panel remembers between runs, in data/cockpit/ui.json: the page it
// showed last (never Settings), what its chart showed (a limit's glide path, or
// daily use), how the Logbook was set, the surprises clicked away, and the
// status bar of one's own that a ready size took the place of. Herdr's
// localStorage keeps one store per set of a copy's props, and the panel's props
// change with its height, so it left a file per height and read back a
// different one after a restart.

import * as fs from "fs/promises";
import type { AsyncContext } from "gpui-kit";
import { readTextFile, writeTextFile } from "herdr";
import { keptBar, type BarSet } from "../core/bar.ts";
import { BY_CHOICES, FIRST_ASK, SPAN_CHOICES, type By, type Span } from "../core/logbook-view.ts";
import { homePage, type HomePage } from "../core/pages.ts";
import { Unsaved } from "../core/unsaved.ts";
import { paths } from "./env.ts";
import { Jobs } from "./jobs.ts";

export type RememberedSpan = "fiveHour" | "sevenDay" | "days";

export interface UiState {
  /** Named for the tabs the pages once were. */
  panelTab: HomePage;
  glideSpan: RememberedSpan;
  /** The Logbook: how far back, by what, and whether its calendar shows the whole year. */
  logSpan: Span;
  logBy: By;
  logWhole: boolean;
  /** How many days "Surprise me" is ahead: one more for every click that asked for the next one. */
  surprises: number;
  /** The status bar as the person had set it before they picked one of its ready sizes. */
  ownBar: BarSet | null;
}

const file = () => `${paths().configDir}/ui.json`;

function spanOf(v: unknown): RememberedSpan {
  return v === "sevenDay" || v === "days" ? v : "fiveHour";
}

function countOf(v: unknown): number {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : 0;
}

/** ui.json's fields that make sense; for the others what a fresh Cockpit shows. */
export function parseUi(text: string | null): UiState {
  let v: unknown = null;
  try {
    v = JSON.parse(text ?? "null");
  } catch {
    // Read as empty.
  }
  const field = (key: string): unknown =>
    typeof v === "object" && v !== null ? Object.getOwnPropertyDescriptor(v, key)?.value : null;
  return {
    panelTab: homePage(field("panelTab")),
    glideSpan: spanOf(field("glideSpan")),
    logSpan: SPAN_CHOICES.find((c) => c.value === field("logSpan"))?.value ?? FIRST_ASK.span,
    logBy: BY_CHOICES.find((c) => c.value === field("logBy"))?.value ?? FIRST_ASK.by,
    logWhole: field("logWhole") === true,
    surprises: countOf(field("surprises")),
    ownBar: keptBar(field("ownBar")),
  };
}

/** What the panel showed last. */
export async function loadUi(): Promise<UiState> {
  return parseUi(await readTextFile(file()).catch(() => null));
}

async function write(change: Partial<UiState>): Promise<void> {
  await fs.mkdir(paths().configDir, { recursive: true });
  const current = await readTextFile(file()).catch(() => null);
  const next = { ...parseUi(current), ...change };
  await writeTextFile(file(), `${JSON.stringify(next, null, 2)}\n`, current);
}

const unsaved = new Unsaved<UiState>();
const jobs = new Jobs();

/** Remembers part of what the panel shows, for `tickUi` to save. */
export function saveUi(change: Partial<UiState>): void {
  unsaved.add(change);
}

/**
 * Called by every copy when it opens and every second: writes what's waiting.
 * If this copy closes first, the next one does.
 */
export function tickUi(view: object, cx: AsyncContext): void {
  const change = unsaved.take();
  if (change === null) return;
  jobs.run(
    view,
    cx,
    async () => {
      await write(change);
      unsaved.written(change);
    },
    () => unsaved.ended(),
  );
}

/** The copy `view` closed: a save it was doing is over. */
export function detachUi(view: object): void {
  jobs.release(view);
}

/** The key the panel's tab was kept under in localStorage, before ui.json. */
const OLD_KEY = "cockpit.panelTab";

/**
 * Deletes the stores the panel's tab left in Cockpit's data folder, one per
 * panel height: Herdr's localStorage files (store-<16 hex>.json) that hold
 * that one key and nothing else.
 */
export async function removeOldTabStores(): Promise<void> {
  const dir = paths().configDir;
  const names = await fs.readdir(dir).catch((): string[] => []);
  for (const name of names) {
    if (!/^store-[0-9a-f]{16}\.json$/.test(name)) continue;
    const text = await readTextFile(`${dir}/${name}`).catch(() => null);
    let keys: string[] = [];
    try {
      const v: unknown = JSON.parse(text ?? "null");
      keys = typeof v === "object" && v !== null && !Array.isArray(v) ? Object.keys(v) : [];
    } catch {
      continue;
    }
    if (keys.length === 1 && keys[0] === OLD_KEY)
      await fs.unlink(`${dir}/${name}`).catch(() => null);
  }
}
