// What the panel remembers between runs, in data/cockpit/ui.json: the tab it
// showed last (Claude, Network or Dates) and what its chart showed (a limit's
// glide path, or daily use). Herdr's localStorage keeps one store per set of a
// copy's props, and the panel's props change with its height, so it left a
// file per height and read back a different one after a restart.

import * as fs from "fs/promises";
import { readTextFile, writeTextFile } from "herdr";
import { paths } from "./env.ts";

export type RememberedTab = "claude" | "network" | "dates";
export type RememberedSpan = "fiveHour" | "sevenDay" | "days";

export interface UiState {
  panelTab: RememberedTab;
  glideSpan: RememberedSpan;
}

const file = () => `${paths().configDir}/ui.json`;

function tabOf(v: unknown): RememberedTab {
  return v === "network" || v === "dates" ? v : "claude";
}

function spanOf(v: unknown): RememberedSpan {
  return v === "sevenDay" || v === "days" ? v : "fiveHour";
}

/** ui.json's fields that make sense; Claude's tab and the 5-hour chart otherwise. */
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
    panelTab: tabOf(field("panelTab")),
    glideSpan: spanOf(field("glideSpan")),
  };
}

/** What the panel showed last. */
export async function loadUi(): Promise<UiState> {
  return parseUi(await readTextFile(file()).catch(() => null));
}

let saving: Promise<void> = Promise.resolve();

/** Remembers part of what the panel shows; saves run one after another, each on the file as it is. */
export function saveUi(change: Partial<UiState>): void {
  saving = saving.then(async () => {
    try {
      await fs.mkdir(paths().configDir, { recursive: true });
      const current = await readTextFile(file()).catch(() => null);
      const next = { ...parseUi(current), ...change };
      await writeTextFile(file(), `${JSON.stringify(next, null, 2)}\n`, current);
    } catch {
      // Remembered for this run only.
    }
  });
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
