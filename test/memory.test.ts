import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeRoom } from "../src/core/memory.ts";

describe("making room in the engine's memory", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is for Herdr only, not for a browser", () => {
    expect(makeRoom()).toBe(true);
    vi.stubGlobal("document", {});
    expect(makeRoom()).toBe(false);
  });

  it("does nothing when there's too little left", () => {
    vi.stubGlobal("ArrayBuffer", function none() {
      throw new Error("out of memory");
    });
    expect(makeRoom()).toBe(false);
  });

  it("has the room in hand when the object is made, in the built file too", () => {
    // Rolldown folds lines. In another shape the room would be gone by then, and nothing would tell.
    const built = readFileSync(new URL("../mods/cockpit/main.js", import.meta.url), "utf8");
    expect(built).toContain("[new ArrayBuffer(ROOM)]");
  });
});
