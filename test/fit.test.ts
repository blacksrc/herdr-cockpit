import { describe, expect, it } from "vitest";
import {
  fitByPriority,
  fitStrip,
  fitWithRepeats,
  noteFits,
  overflow,
  stackChoices,
  totalWidth,
} from "../src/core/fit.ts";

const o = { gap: 10, padding: 5 };
const item = (key: string, priority: number, width: number) => ({ key, priority, width });
const keys = (list: Array<{ key: string }>) => list.map((i) => i.key);

describe("totalWidth", () => {
  it("adds widths, gaps between and padding on both sides", () => {
    expect(totalWidth([item("a", 0, 100), item("b", 1, 50)], o)).toBe(100 + 50 + 10 + 10);
    expect(totalWidth([], o)).toBe(10);
  });
});

describe("fitByPriority", () => {
  const items = [
    item("speed", 0, 100),
    item("5h", 1, 80),
    item("pace", 2, 40),
    item("ctx", 3, 50),
    item("7d", 4, 80),
  ];

  it("keeps everything when there's room, in order", () => {
    expect(keys(fitByPriority(items, 1000, o))).toEqual(["speed", "5h", "pace", "ctx", "7d"]);
  });

  it("drops the 7-day gauge, then context, before a warning light", () => {
    // speed + 5h + pace + ctx = 270, plus 3 gaps and the padding: exactly 310.
    expect(keys(fitByPriority(items, 310, o))).toEqual(["speed", "5h", "pace", "ctx"]);
    expect(keys(fitByPriority(items, 250, o))).toEqual(["speed", "5h", "pace"]);
  });

  it("always keeps at least one item", () => {
    expect(keys(fitByPriority(items, 10, o))).toEqual(["speed"]);
  });

  it("brings back an item a later drop left room for", () => {
    // Dropping the 7-day gauge isn't enough for the wide dates dot; once the
    // dot goes too, the gauge fits again: 100 + 80 + 80, 2 gaps, padding = 290.
    const busy = [
      item("speed", 0, 100),
      item("5h", 1, 80),
      item("dates", 3.5, 120),
      item("7d", 4, 80),
    ];
    expect(keys(fitByPriority(busy, 300, o))).toEqual(["speed", "5h", "7d"]);
    // With room for the dot alone, the gauge stays out.
    expect(keys(fitByPriority(busy, 330, o))).toEqual(["speed", "5h", "dates"]);
  });

  it("shrinks an item that can before dropping it, after the ones ahead of it go", () => {
    const dot = { ...item("dates", 3.5, 120), minWidth: 90 };
    const busy = [item("speed", 0, 100), item("5h", 1, 80), dot, item("7d", 4, 80)];
    // Without the gauge the dot needs 330 at full width, 300 shrunk.
    const shown = fitByPriority(busy, 310, o);
    expect(keys(shown)).toEqual(["speed", "5h", "dates"]);
    expect(overflow(shown, 310, o)).toBe(20);
    // Too narrow even shrunk: the dot goes and the gauge comes back.
    expect(keys(fitByPriority(busy, 295, o))).toEqual(["speed", "5h", "7d"]);
    expect(overflow(busy, 1000, o)).toBe(0);
    expect(overflow(busy, 0, o)).toBe(0);
  });

  it("keeps everything before the width is known", () => {
    expect(fitByPriority(items, 0, o)).toHaveLength(5);
  });
});

describe("fitStrip", () => {
  const full = [item("speed", 0, 100), item("5h", 1, 120), item("7d", 4, 120)];
  const compact = [item("speed", 0, 100), item("5h", 1, 80), item("7d", 4, 80)];

  it("shows reset times when they fit", () => {
    expect(keys(fitStrip(full, compact, 500, o))).toEqual(["speed", "5h", "7d"]);
    expect(fitStrip(full, compact, 500, o)[1]?.width).toBe(120);
  });

  it("drops reset times before whole items", () => {
    const shown = fitStrip(full, compact, 300, o);
    expect(keys(shown)).toEqual(["speed", "5h", "7d"]);
    expect(shown[1]?.width).toBe(80);
  });

  it("drops items when even the compact strip is too wide", () => {
    expect(keys(fitStrip(full, compact, 220, o))).toEqual(["speed", "5h"]);
  });

  it("drops an extra before the reset times, and doesn't bring it back in their place", () => {
    const co2 = { ...item("co2", 5, 40), extra: true };
    // All of it needs 420, without the extra 370; compact, 340 with it.
    const shown = (w: number) => fitStrip([...full, co2], [...compact, co2], w, o);
    expect(keys(shown(420))).toEqual(["speed", "5h", "7d", "co2"]);
    expect(keys(shown(419))).toEqual(["speed", "5h", "7d"]);
    expect(shown(419)[1]?.width).toBe(120);
    expect(keys(shown(350))).toEqual(["speed", "5h", "7d"]);
    expect(shown(350)[1]?.width).toBe(80);
    expect(keys(shown(220))).toEqual(["speed", "5h"]);
    // Everything else switched off: the last item stays, as any other would.
    expect(keys(fitStrip([co2], [co2], 30, o))).toEqual(["co2"]);
  });
});

describe("stackChoices", () => {
  const W = 426;
  const long = "What the setting does, in more words than fit on one line";

  it("stacks wide choices that would squeeze a hint", () => {
    expect(stackChoices("Count", long, ["New tokens", "All tokens", "Output only"], W)).toBe(true);
    expect(stackChoices("Refresh every", long, ["1 s", "2 s", "5 s", "15 s", "30 s"], W)).toBe(
      true,
    );
  });

  it("keeps choices beside a label that has room", () => {
    expect(stackChoices("Bar animation", long, ["Off", "Quick", "Smooth"], W)).toBe(false);
    expect(
      stackChoices("Show the context of", undefined, ["Focused agent", "Fullest agent"], W),
    ).toBe(false);
    expect(stackChoices("Show", undefined, ["What's left", "What's used"], W)).toBe(false);
    expect(stackChoices("Average over", undefined, ["1 min", "2 min", "5 min"], W)).toBe(false);
  });

  it("keeps choices beside a hint that fits on its line, also in a narrow column", () => {
    const hint = "Where you see its pages";
    for (const width of [336, W])
      expect(stackChoices("Cockpit opens", hint, ["At the side", "In a window"], width)).toBe(
        false,
      );
  });

  it("stacks anything in a narrow panel", () => {
    expect(stackChoices("Show", undefined, ["What's left", "What's used"], 200)).toBe(true);
  });
});

const strip = { gap: 14, padding: 12 };
const five = (w: number) => ({ key: "fiveHour", priority: 1, width: w });
const seven = (w: number) => ({ key: "sevenDay", priority: 4, width: w });

describe("noteFits", () => {
  it('shows a note whole, or cut to a few words, but never as a lonely "…"', () => {
    expect(noteFits("· faster than usual", 120)).toBe(true);
    expect(noteFits("· faster than usual", 60)).toBe(true);
    expect(noteFits("· faster than usual", 20)).toBe(false);
    expect(noteFits("· faster than usual", -8)).toBe(false);
    expect(noteFits("· ok", 30)).toBe(true);
  });
});

describe("fitWithRepeats", () => {
  const speed = { key: "speed", priority: 0, width: 134 };
  const ctx = { key: "context", priority: 3, width: 47 };
  const pace = { key: "light-pace", priority: 2, width: 38 };
  const ctxLight = { key: "light-context", priority: 2, width: 31, repeats: "context" };
  const full = [speed, five(128), seven(115), ctx, pace, ctxLight];
  const compact = [speed, five(82), seven(82), ctx, pace, ctxLight];

  it("gives a repeating light no room while its gauge shows, so reset times fit", () => {
    // Without the CTX light the full strip is 542px: it fits 580.
    const shown = fitWithRepeats(full, compact, 580, strip);
    expect(shown.map((i) => i.key)).toEqual([
      "speed",
      "fiveHour",
      "sevenDay",
      "context",
      "light-pace",
    ]);
    expect(shown.find((i) => i.key === "fiveHour")?.width).toBe(128);
  });

  it("brings the light back when its gauge has to go", () => {
    const shown = fitWithRepeats(full, compact, 330, strip);
    expect(shown.map((i) => i.key)).toContain("light-context");
    expect(shown.map((i) => i.key)).not.toContain("context");
  });
});
