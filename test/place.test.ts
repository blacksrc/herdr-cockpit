import { describe, expect, it } from "vitest";
import {
  cornerFrom,
  dialogRoom,
  roomFor,
  SIDE,
  sideWidth,
  windowCorner,
} from "../src/core/place.ts";

const MARGINS = { top: 8, right: 10, bottom: 40 };
const ROOM = { width: 1920, height: 1200 };
const panel = (height: number) => ({ width: 460, height });

describe("sideWidth", () => {
  it("starts the column as wide as the panel's window", () => {
    for (const w of [1680, 1920, 3840]) expect(sideWidth(w)).toBe(460);
  });

  it("starts narrower on a small screen, but never narrower than it can be dragged", () => {
    expect(sideWidth(1440)).toBe(403);
    expect(sideWidth(1280)).toBe(SIDE.min);
    expect(sideWidth(800)).toBe(SIDE.min);
  });
});

describe("windowCorner", () => {
  it("puts the panel in the bottom right corner, just above the status bar", () => {
    expect(windowCorner(panel(500), ROOM, 1, MARGINS, null)).toEqual({ x: 1450, y: 660 });
  });

  it("keeps the bottom edge in place whatever the page's height", () => {
    for (const h of [200, 468.4, 802, 1152]) {
      const { x, y } = windowCorner(panel(h), ROOM, 1, MARGINS, null);
      expect(x).toBe(1450);
      expect(Math.abs(y + h - 1160)).toBeLessThanOrEqual(0.5);
    }
  });

  it("scales with Herdr's zoom", () => {
    expect(windowCorner(panel(500), ROOM, 1.5, MARGINS, null)).toEqual({ x: 1215, y: 390 });
  });

  it("never goes above or left of the margin", () => {
    const small = { width: 400, height: 400 };
    expect(windowCorner(panel(640), small, 1, MARGINS, null)).toEqual({ x: 8, y: 8 });
  });

  it("keeps a dragged panel's left and bottom edge", () => {
    const spot = { x: 300, bottom: 900 };
    expect(windowCorner(panel(500), ROOM, 1, MARGINS, spot)).toEqual({ x: 300, y: 400 });
    expect(windowCorner(panel(800), ROOM, 1, MARGINS, spot)).toEqual({ x: 300, y: 100 });
    expect(windowCorner(panel(500), ROOM, 1.5, MARGINS, spot)).toEqual({ x: 300, y: 150 });
  });

  it("keeps a dragged panel's top in the window when its next page is too tall to end there", () => {
    expect(windowCorner(panel(950), ROOM, 1, MARGINS, { x: 300, bottom: 900 }).y).toBe(0);
  });
});

describe("cornerFrom", () => {
  it("reads where a window opened from its props", () => {
    expect(cornerFrom({ x: 120, y: 90 })).toEqual({ x: 120, y: 90 });
  });

  it("takes anything else for a window that opened unseen", () => {
    for (const v of [null, undefined, 7, "x", {}, { x: 1 }, { x: "1", y: 2 }])
      expect(cornerFrom(v)).toBeNull();
  });
});

describe("roomFor", () => {
  it("is the height between the margins", () => {
    expect(roomFor(1200, 1, MARGINS)).toBe(1152);
    expect(roomFor(1200, 2, MARGINS)).toBe(552);
  });

  it("never shrinks to nothing", () => {
    expect(roomFor(100, 1, MARGINS)).toBe(160);
  });
});

describe("dialogRoom", () => {
  it("is what Herdr leaves a dialog, less its frame", () => {
    // Measured: a dialog that wants more is 425 px tall in a window of 500, and 890 in one of 1048.
    expect(dialogRoom(500, 1, 1)).toBe(423);
    expect(dialogRoom(1048, 1, 1)).toBe(888);
    expect(dialogRoom(1048, 1.3, 1)).toBe(683);
  });

  it("stays drawable in a tiny window", () => {
    expect(dialogRoom(100, 1, 1)).toBe(160);
  });
});
