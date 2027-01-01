import { describe, expect, it } from "vitest";
import { SETTINGS_GROUPS } from "../src/core/config.ts";
import {
  clickCloses,
  groupOf,
  homePage,
  isHomePage,
  isPage,
  MENU,
  PAGE_NAMES,
  type Page,
} from "../src/core/pages.ts";

const GROUP_PAGES: readonly Page[] = SETTINGS_GROUPS.map((g) => `settings/${g.id}` as const);

describe("pages", () => {
  it("names every page in the menu: Claude's first, then the others, Settings last", () => {
    expect(MENU.map((p) => PAGE_NAMES[p])).toEqual([
      "Claude",
      "Logbook",
      "CO₂",
      "Network",
      "Dates",
      "Settings",
    ]);
  });

  it("tells a page from anything else", () => {
    expect([...MENU, ...GROUP_PAGES].every(isPage)).toBe(true);
    for (const v of ["main", "", null, undefined, 3, "Claude", "settings/", "settings/gauges"])
      expect(isPage(v)).toBe(false);
  });

  it("has a page for each group of Settings", () => {
    expect(GROUP_PAGES.map(groupOf)).toEqual(SETTINGS_GROUPS.map((g) => g.id));
    for (const page of MENU) expect(groupOf(page)).toBeNull();
  });

  it("shows a status bar item's page while the panel is closed or on another page", () => {
    for (const page of MENU) expect(clickCloses(page, null)).toBe(false);
    // The gauges, with the panel open on Network from the internet warning.
    expect(clickCloses("claude", { page: "network", by: "network" })).toBe(false);
    expect(clickCloses("dates", { page: "claude", by: null })).toBe(false);
    // "connect Claude" is about General, not the group that's open.
    expect(clickCloses("settings/general", { page: "settings/speed", by: "claude" })).toBe(false);
  });

  it("closes the panel at a second click on the same item", () => {
    for (const page of MENU) expect(clickCloses(page, { page, by: page })).toBe(true);
    // Opened from the gauges, then turned to Dates in the menu.
    expect(clickCloses("claude", { page: "dates", by: "claude" })).toBe(true);
  });

  it("closes the panel when the item's page is showing already", () => {
    expect(clickCloses("dates", { page: "dates", by: "claude" })).toBe(true);
    expect(clickCloses("network", { page: "network", by: null })).toBe(true);
  });

  it("opens on the page shown last, but never on Settings by itself", () => {
    expect(homePage("network")).toBe("network");
    expect(homePage("dates")).toBe("dates");
    expect(homePage("co2")).toBe("co2");
    expect(homePage("logbook")).toBe("logbook");
    for (const v of ["settings", ...GROUP_PAGES, "main", null, undefined]) {
      expect(isHomePage(v)).toBe(false);
      expect(homePage(v)).toBe("claude");
    }
  });
});
