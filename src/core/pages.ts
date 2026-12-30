// The panel's pages: those its menu lists, and one for each group of Settings.

import { SETTINGS_GROUPS, type SettingsGroup } from "./config.ts";

export const MENU = ["claude", "network", "dates", "co2", "logbook", "settings"] as const;

/** Claude's instruments, the network tool, the calendars' dates, the CO₂ estimate, where your use went, and Settings. */
export type MenuPage = (typeof MENU)[number];

/** Every page: "settings" is the list of its groups, "settings/speed" one of them. */
export type Page = MenuPage | `settings/${SettingsGroup}`;

/** The pages the panel opens on again: the one shown last, but never Settings. */
export type HomePage = Exclude<MenuPage, "settings">;

export const PAGE_NAMES: Readonly<Record<MenuPage, string>> = {
  claude: "Claude",
  network: "Network",
  dates: "Dates",
  co2: "CO₂",
  logbook: "Logbook",
  settings: "Settings",
};

export function isPage(v: unknown): v is Page {
  return MENU.some((page) => page === v) || SETTINGS_GROUPS.some((g) => v === `settings/${g.id}`);
}

export function isHomePage(v: unknown): v is HomePage {
  return v !== "settings" && MENU.some((page) => page === v);
}

/** A page to open the panel on again, from what was saved; Claude's for anything else. */
export function homePage(v: unknown): HomePage {
  return isHomePage(v) ? v : "claude";
}

/** The group of Settings a page is; null for its list, and for other pages. */
export function groupOf(page: Page): SettingsGroup | null {
  return SETTINGS_GROUPS.find((g) => page === `settings/${g.id}`)?.id ?? null;
}

/** What the open panel shows, and the page of the status bar item that opened it (null: a command did). */
export interface Shown {
  page: Page;
  by: Page | null;
}

/**
 * Whether a click on the status bar item for `page` closes the panel rather
 * than showing that page: it's a second click on what opened the panel,
 * wherever the menu went since, or the page is showing already.
 */
export function clickCloses(page: Page, open: Shown | null): boolean {
  return open !== null && (open.by === page || open.page === page);
}
