import { describe, expect, it } from "vitest";
import { expectedHeight, MAX_ROWS, roomFor, rowSlots, topFor } from "../src/core/place.ts";

describe("rowSlots", () => {
  it("counts the agents up to six", () => {
    expect(rowSlots(1)).toBe(1);
    expect(rowSlots(4)).toBe(4);
    expect(rowSlots(MAX_ROWS)).toBe(6);
    expect(rowSlots(11)).toBe(6);
  });

  it("gives the no-agent line a row", () => {
    expect(rowSlots(0)).toBe(1);
  });
});

describe("expectedHeight", () => {
  it("adds the rows to a guess before the panel was measured", () => {
    expect(expectedHeight(null, 3, 28, 470)).toBe(470 + 3 * 28);
  });

  it("adjusts the last measured height for agents that came or went", () => {
    const fit = { height: 560, rows: 4 };
    expect(expectedHeight(fit, 4, 28, 470)).toBe(560);
    expect(expectedHeight(fit, 6, 28, 470)).toBe(616);
    expect(expectedHeight(fit, 1, 28, 470)).toBe(476);
  });

  it("leaves rows out when the list is switched off", () => {
    expect(expectedHeight({ height: 300, rows: 0 }, 0, 28, 470)).toBe(300);
  });
});

describe("topFor", () => {
  it("puts the bottom edge just above the status bar", () => {
    // 1200px window, a 500px panel ending 40px above the bottom.
    expect(topFor(1200, 500, 1, 40, 8)).toBe(660);
  });

  it("scales with Herdr's zoom", () => {
    expect(topFor(1200, 500, 1.5, 40, 8)).toBe(390);
  });

  it("never goes above the margin", () => {
    expect(topFor(400, 640, 1, 40, 8)).toBe(8);
  });
});

describe("roomFor", () => {
  it("is the height between the margins", () => {
    expect(roomFor(1200, 1, 40, 8)).toBe(1152);
    expect(roomFor(1200, 2, 40, 8)).toBe(552);
  });

  it("never shrinks to nothing", () => {
    expect(roomFor(100, 1, 40, 8)).toBe(160);
  });
});
