// The panel's pages, as its menu lists them.

export const PAGES = ["claude", "network", "dates", "settings"] as const;

/** Claude's instruments, the network tool, the calendars' dates, and Settings. */
export type Page = (typeof PAGES)[number];

/** The pages the panel opens on again: the one shown last, but never Settings. */
export type HomePage = Exclude<Page, "settings">;

export const PAGE_NAMES: Readonly<Record<Page, string>> = {
  claude: "Claude",
  network: "Network",
  dates: "Dates",
  settings: "Settings",
};

export function isPage(v: unknown): v is Page {
  return PAGES.some((page) => page === v);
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

/** A page to open the panel on again, from what was saved; Claude's for anything else. */
export function homePage(v: unknown): HomePage {
  return isPage(v) && v !== "settings" ? v : "claude";
}
