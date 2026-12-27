import { describe, expect, it } from "vitest";
import { Unsaved } from "../src/core/unsaved.ts";

interface Ui {
  tab: string;
  span: string;
}

describe("Unsaved", () => {
  it("gives out a change once, and nothing after it's written", () => {
    const u = new Unsaved<Ui>();
    expect(u.take()).toBeNull();
    u.add({ tab: "dates" });
    const change = u.take();
    expect(change).toEqual({ tab: "dates" });
    // One save at a time.
    expect(u.take()).toBeNull();
    if (change) u.written(change);
    u.ended();
    expect(u.take()).toBeNull();
  });

  it("gives a change out again when the copy saving it closed first", () => {
    const u = new Unsaved<Ui>();
    u.add({ tab: "network" });
    expect(u.take()).toEqual({ tab: "network" });
    // Its copy closed: the save never settled, so it was never written.
    u.ended();
    expect(u.take()).toEqual({ tab: "network" });
  });

  it("keeps what changes during a save for the next one", () => {
    const u = new Unsaved<Ui>();
    u.add({ tab: "network" });
    const first = u.take();
    u.add({ span: "days" });
    u.add({ tab: "claude" });
    if (first) u.written(first);
    u.ended();
    expect(u.take()).toEqual({ tab: "claude", span: "days" });
  });

  it("stops after five failed saves, until something changes again", () => {
    const u = new Unsaved<Ui>();
    u.add({ tab: "dates" });
    for (let i = 0; i < 5; i++) {
      expect(u.take()).not.toBeNull();
      u.ended();
    }
    expect(u.take()).toBeNull();
    u.add({ span: "days" });
    expect(u.take()).toEqual({ tab: "dates", span: "days" });
  });
});
