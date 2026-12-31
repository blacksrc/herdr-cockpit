import { describe, expect, test } from "vitest";
import { arrowFrom, isArrow, settle, tabFrom, type Stop } from "../src/core/focus.ts";

const ids = (list: string, { group, across }: Pick<Stop, "group" | "across"> = {}): Stop[] =>
  list.split(" ").map((id) => ({ id, group, across }));
const at = (id: string, ...trail: string[]) => ({ at: id, trail });

/** Two buttons, a row of three choices with the second picked, a button, and the menu. */
const PAGE: Stop[] = [
  ...ids("model effort"),
  { id: "span-0", group: "span" },
  { id: "span-1", group: "span", door: true },
  { id: "span-2", group: "span" },
  ...ids("hide"),
  { id: "menu-claude", group: "menu", door: true },
  { id: "menu-network", group: "menu" },
];
/** Goes `times` times and lists where that was. */
const walk = (stops: Stop[], from: string | null, by: 1 | -1, times: number): string[] => {
  const seen: string[] = [];
  let now = from;
  for (let i = 0; i < times; i++) {
    now = tabFrom(stops, now, by);
    seen.push(now ?? "nowhere");
  }
  return seen;
};

describe("Tab", () => {
  test("goes through every control, once through each group, and round", () => {
    expect(walk(PAGE, null, 1, 6)).toEqual([
      "model",
      "effort",
      "span-1",
      "hide",
      "menu-claude",
      "model",
    ]);
  });

  test("Shift-Tab goes the other way, and starts at the end", () => {
    expect(walk(PAGE, null, -1, 6)).toEqual([
      "menu-claude",
      "hide",
      "span-1",
      "effort",
      "model",
      "menu-claude",
    ]);
  });

  test("leaves a group from wherever it is in there", () => {
    expect(tabFrom(PAGE, "span-0", 1)).toBe("hide");
    expect(tabFrom(PAGE, "span-2", 1)).toBe("hide");
    expect(tabFrom(PAGE, "span-2", -1)).toBe("effort");
  });

  test("comes into a group without a door at its first", () => {
    const boxes = [...ids("a"), ...ids("b c", { group: "boxes" })];
    expect(tabFrom(boxes, "a", 1)).toBe("b");
    expect(tabFrom(boxes, "a", -1)).toBe("b");
  });

  test("starts over from a control that isn't there", () => {
    expect(tabFrom(PAGE, "gone", 1)).toBe("model");
    expect(tabFrom(PAGE, "gone", -1)).toBe("menu-claude");
  });

  test("has nowhere to go on an empty page, and stays on the only control", () => {
    expect(tabFrom([], null, 1)).toBeNull();
    expect(tabFrom([], "a", -1)).toBeNull();
    expect(tabFrom(ids("a"), "a", 1)).toBe("a");
    expect(tabFrom(ids("a"), "a", -1)).toBe("a");
  });
});

describe("the arrows", () => {
  test("go through a group, and round", () => {
    expect(arrowFrom(PAGE, "span-1", "right")).toBe("span-2");
    expect(arrowFrom(PAGE, "span-2", "down")).toBe("span-0");
    expect(arrowFrom(PAGE, "span-0", "left")).toBe("span-2");
    expect(arrowFrom(PAGE, "span-1", "up")).toBe("span-0");
  });

  test("do what Tab does anywhere else", () => {
    expect(arrowFrom(PAGE, "model", "down")).toBe("effort");
    expect(arrowFrom(PAGE, "effort", "right")).toBe("span-1");
    expect(arrowFrom(PAGE, "model", "up")).toBe("menu-claude");
    expect(arrowFrom(PAGE, null, "down")).toBe("model");
    expect(arrowFrom(PAGE, "gone", "left")).toBe("menu-claude");
    expect(arrowFrom([...ids("a b"), { id: "c", group: "alone" }], "c", "right")).toBe("a");
  });

  test("up and down go a row further in a group of rows, and stop at its edges", () => {
    // Four rows of four, and one more.
    const tiles = ids("0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16", { group: "looks", across: 4 });
    expect(arrowFrom(tiles, "1", "down")).toBe("5");
    expect(arrowFrom(tiles, "5", "up")).toBe("1");
    expect(arrowFrom(tiles, "1", "up")).toBe("1");
    expect(arrowFrom(tiles, "14", "down")).toBe("16");
    expect(arrowFrom(tiles, "16", "down")).toBe("16");
    expect(arrowFrom(tiles, "16", "up")).toBe("12");
    expect(arrowFrom(tiles, "3", "right")).toBe("4");
    expect(arrowFrom(tiles, "0", "left")).toBe("16");
  });

  test("are known by their names", () => {
    expect(["left", "right", "up", "down"].every(isArrow)).toBe(true);
    expect(["tab", "enter", "toString"].some(isArrow)).toBe(false);
  });
});

describe("where the keyboard goes when the page changes", () => {
  const menu = ids("menu-claude menu-settings", { group: "menu" });

  test("it stays on a control that's still there", () => {
    expect(settle(PAGE, PAGE, at("effort"))).toEqual(at("effort"));
    expect(settle(PAGE, menu, at("menu-claude"))).toEqual(at("menu-claude"));
  });

  test("into a dropdown, to its picked line, and back to the button that opened it", () => {
    const rows = [...ids("opus"), { id: "sonnet", door: true }, ...ids("haiku")];
    const inside = settle(PAGE, rows, at("model"));
    expect(inside).toEqual(at("sonnet", "model"));
    expect(settle(rows, PAGE, at("haiku", "model"))).toEqual(at("model"));
    expect(settle(PAGE, ids("low high"), at("effort"))).toEqual(at("low", "effort"));
  });

  test("into a page with a way back, onto that, and back to the line it came from", () => {
    const list = [...ids("group-speed group-dates"), ...menu];
    const page = [{ id: "back", back: true }, ...ids("tape range"), ...menu];
    const inside = settle(list, page, at("group-dates"));
    expect(inside).toEqual(at("back", "group-dates"));
    expect(settle(page, list, at("back", "group-dates"))).toEqual(at("group-dates"));
  });

  test("two pages deep and back again", () => {
    const one = ids("a b");
    const two = [{ id: "back-1", back: true }, ...ids("c d")];
    const three = [{ id: "back-2", back: true }, ...ids("e")];
    const first = settle(one, two, at("b"));
    expect(first).toEqual(at("back-1", "b"));
    expect(settle(two, three, at("d", "b"))).toEqual(at("back-2", "b", "d"));
    expect(settle(three, two, at("back-2", "b", "d"))).toEqual(at("d", "b"));
    expect(settle(two, one, at("back-1", "b"))).toEqual(at("b"));
  });

  test("a control that goes away by itself hands on to the next one, or to the one before", () => {
    const less = PAGE.filter((s) => s.id !== "hide");
    expect(settle(PAGE, less, at("hide"))).toEqual(at("menu-claude"));
    expect(settle(ids("a b c"), ids("a b"), at("c"))).toEqual(at("b"));
    expect(settle(ids("a b c"), ids("a"), at("b"))).toEqual(at("a"));
  });

  test("into another group it goes by the door, and in its own to the next", () => {
    const next = [
      ...ids("ping"),
      { id: "menu-claude", group: "menu" },
      { id: "menu-network", group: "menu", door: true },
    ];
    expect(settle(PAGE, next, at("hide"))).toEqual(at("menu-network"));
    const rows = ids("a b c", { group: "rows" });
    expect(settle(rows, [...ids("a c", { group: "rows" })], at("b"))).toEqual(at("c"));
  });

  test("a way back that was there before isn't where a lost control leads", () => {
    const page = [{ id: "back", back: true }, ...ids("connect after")];
    const next = [{ id: "back", back: true }, ...ids("cancel after")];
    expect(settle(page, next, at("connect"))).toEqual(at("after"));
  });

  test("what it's back at is off the trail, whichever way it got there", () => {
    expect(settle(ids("menu"), ids("group menu"), at("menu", "group"))).toEqual(at("menu"));
  });

  test("a dropdown without controls leaves it where it was", () => {
    expect(settle(PAGE, [], at("model"))).toEqual(at("model"));
    expect(settle([], PAGE, at("model"))).toEqual(at("model"));
  });

  test("a new panel, whose controls nobody knew before, has a door or a first one", () => {
    expect(settle([], ids("a b"), at("x"))).toEqual(at("a", "x"));
    expect(settle([], PAGE, at("x"))).toEqual(at("span-1", "x"));
  });
});
