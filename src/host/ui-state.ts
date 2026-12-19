// What the panel remembers between runs: the tab it showed last, in
// data/cockpit/ui.json. Herdr's localStorage keeps one store per set of a
// copy's props, and the panel's props change with its height, so it left a
// file per height and read back a different one after a restart.

import * as fs from "fs/promises";
import { readTextFile, writeTextFile } from "herdr";
import { paths } from "./env.ts";

export type RememberedTab = "claude" | "network";

const file = () => `${paths().configDir}/ui.json`;

/** The tab the panel showed last; Claude's when nothing says otherwise. */
export async function loadPanelTab(): Promise<RememberedTab> {
  const text = await readTextFile(file()).catch(() => null);
  try {
    const v: unknown = JSON.parse(text ?? "null");
    const tab =
      typeof v === "object" && v !== null
        ? Object.getOwnPropertyDescriptor(v, "panelTab")?.value
        : null;
    return tab === "network" ? "network" : "claude";
  } catch {
    return "claude";
  }
}

let saving: Promise<void> = Promise.resolve();

/** Remembers the panel's tab; saves run one after another, the last one wins. */
export function savePanelTab(tab: RememberedTab): void {
  saving = saving.then(async () => {
    try {
      await fs.mkdir(paths().configDir, { recursive: true });
      const current = await readTextFile(file()).catch(() => null);
      await writeTextFile(file(), `${JSON.stringify({ panelTab: tab }, null, 2)}\n`, current);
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
