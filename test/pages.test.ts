import { describe, expect, it } from "vitest";
import { homePage, isPage, PAGE_NAMES, PAGES } from "../src/core/pages.ts";

describe("pages", () => {
  it("names every page in the menu, Settings last", () => {
    expect(PAGES.map((p) => PAGE_NAMES[p])).toEqual(["Claude", "Network", "Dates", "Settings"]);
  });

  it("tells a page from anything else", () => {
    expect(PAGES.every(isPage)).toBe(true);
    for (const v of ["main", "", null, undefined, 3, "Claude"]) expect(isPage(v)).toBe(false);
  });

  it("opens on the page shown last, but never on Settings by itself", () => {
    expect(homePage("network")).toBe("network");
    expect(homePage("dates")).toBe("dates");
    for (const v of ["settings", "main", null, undefined]) expect(homePage(v)).toBe("claude");
  });
});
