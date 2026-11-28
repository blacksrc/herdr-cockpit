import { describe, expect, it } from "vitest";
import { fillWidth, markLeft } from "../src/core/bars.ts";

describe("fillWidth", () => {
  it("is nothing at zero, and full at one", () => {
    expect(fillWidth(212, 6, 0)).toBe(0);
    expect(fillWidth(212, 6, 1)).toBe(212);
  });

  it("never draws a fill narrower than the bar is tall, so its ends stay round", () => {
    // 1% of a 212px bar is 2px: a square chip at 6px tall.
    expect(fillWidth(212, 6, 0.01)).toBe(6);
    expect(fillWidth(48, 4, 0.05)).toBe(4);
    expect(fillWidth(212, 6, 0.5)).toBe(106);
  });

  it("stays inside the bar for any input", () => {
    expect(fillWidth(212, 6, 1.7)).toBe(212);
    expect(fillWidth(212, 6, -0.2)).toBe(0);
    expect(fillWidth(212, 6, Number.NaN)).toBe(0);
    expect(fillWidth(4, 6, 0.5)).toBe(4);
    expect(fillWidth(0, 6, 0.5)).toBe(0);
  });
});

describe("markLeft", () => {
  it("centres a 2px line on the fraction", () => {
    expect(markLeft(400, 10, 0.5)).toBe(199);
  });

  it("keeps the line off the rounded ends", () => {
    // A 10px tall bar has 5px round ends: the line stays within 4..394.
    expect(markLeft(400, 10, 0)).toBe(4);
    expect(markLeft(400, 10, 1)).toBe(394);
    expect(markLeft(400, 10, 0.995)).toBe(394);
  });

  it("puts it in the middle of a bar too short to have a straight part", () => {
    expect(markLeft(8, 10, 0.9)).toBe(3);
  });
});
