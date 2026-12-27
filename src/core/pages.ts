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

/** A page to open the panel on again, from what was saved; Claude's for anything else. */
export function homePage(v: unknown): HomePage {
  return isPage(v) && v !== "settings" ? v : "claude";
}
