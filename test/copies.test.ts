import { describe, expect, it } from "vitest";
import { Copies } from "../src/core/copies.ts";

const [strip, side, dialog] = [{ is: "strip" }, { is: "side" }, { is: "dialog" }];

describe("the copies that are running", () => {
  it("finds one that a reload stopped without closing it, once", () => {
    const copies = new Copies();
    expect(copies.tick(side)).toEqual([]);
    expect(copies.tick(strip)).toEqual([]);
    expect(copies.tick(strip)).toEqual([]);
    expect(copies.tick(strip)).toEqual([side]);
    expect(copies.tick(strip)).toEqual([]);
  });

  it("leaves copies alone that tick in turn, however many and in any order", () => {
    const copies = new Copies();
    const seconds = [
      [strip, side, dialog],
      [side, strip, dialog],
      [dialog, side, strip],
      [strip, dialog, side],
    ];
    for (let i = 0; i < 40; i++)
      for (const copy of seconds[i % seconds.length] ?? []) expect(copies.tick(copy)).toEqual([]);
  });

  it("doesn't count what several others say together", () => {
    const copies = new Copies();
    copies.tick(side);
    // Two others, two ticks each: neither has seen it miss three.
    for (const copy of [strip, dialog, strip, dialog]) expect(copies.tick(copy)).toEqual([]);
    expect(copies.tick(side)).toEqual([]);
  });

  it("counts from the start for one that ticks again", () => {
    const copies = new Copies();
    copies.tick(side);
    copies.tick(strip);
    copies.tick(strip);
    copies.tick(side);
    expect(copies.tick(strip)).toEqual([]);
    expect(copies.tick(strip)).toEqual([]);
    expect(copies.tick(strip)).toEqual([side]);
    // Slow, not stopped: it's simply there again.
    expect(copies.tick(side)).toEqual([]);
    expect(copies.tick(strip)).toEqual([]);
  });

  it("finds two that stopped together, and forgets one that closed", () => {
    const copies = new Copies();
    copies.tick(side);
    copies.tick(dialog);
    copies.tick(strip);
    copies.tick(strip);
    expect(copies.tick(strip)).toEqual([side, dialog]);
    copies.tick(side);
    copies.leave(side);
    for (let i = 0; i < 5; i++) expect(copies.tick(strip)).toEqual([]);
  });
});
