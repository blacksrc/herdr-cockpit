import { describe, expect, it } from "vitest";
import { clickCloses, homePage, isPage, PAGE_NAMES, PAGES } from "../src/core/pages.ts";

describe("pages", () => {
  it("names every page in the menu, Settings last", () => {
    expect(PAGES.map((p) => PAGE_NAMES[p])).toEqual(["Claude", "Network", "Dates", "Settings"]);
  });

  it("tells a page from anything else", () => {
    expect(PAGES.every(isPage)).toBe(true);
    for (const v of ["main", "", null, undefined, 3, "Claude"]) expect(isPage(v)).toBe(false);
  });

  it("shows a status bar item's page while the panel is closed or on another page", () => {
    for (const page of PAGES) expect(clickCloses(page, null)).toBe(false);
    // The gauges, with the panel open on Network from the NET light.
    expect(clickCloses("claude", { page: "network", by: "network" })).toBe(false);
    expect(clickCloses("dates", { page: "claude", by: null })).toBe(false);
  });

  it("closes the panel at a second click on the same item", () => {
    for (const page of PAGES) expect(clickCloses(page, { page, by: page })).toBe(true);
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
    for (const v of ["settings", "main", null, undefined]) expect(homePage(v)).toBe("claude");
  });
});
