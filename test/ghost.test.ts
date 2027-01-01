import { describe, expect, it } from "vitest";
import type { CountMode } from "../src/core/config.ts";
import {
  findWindow,
  MIN_WINDOWS,
  parseWindows,
  priceOfUsed,
  recordWindow,
  serializeWindows,
  usedAt,
  usualCost,
  usualWindow,
  WEEK_SHAPE,
  type Used,
  type WindowRecord,
} from "../src/core/ghost.ts";
import { countTokens } from "../src/core/transcript.ts";

const H = 3600;
// A window that resets on the hour; it opened five hours before.
const RESET = 1_795_828_800;
const OPEN = RESET - 5 * H;

/** A finished window that used `pct(minutes)`, sampled every 30 minutes. */
function finished(resetsAt: number, pct: (m: number) => number): WindowRecord {
  const samples: Array<[number, number]> = [];
  for (let m = 10; m <= 300; m += 30) samples.push([m, pct(m)]);
  return { resetsAt, samples };
}

describe("recordWindow", () => {
  it("starts a window with its first reading, minutes after it opened", () => {
    expect(recordWindow([], RESET, OPEN + 12 * 60, 3)).toEqual([
      { resetsAt: RESET, samples: [[12, 3]] },
    ]);
  });

  it("adds a sample when the limit moves, or every few minutes", () => {
    const one = recordWindow([], RESET, OPEN + 600, 3) ?? [];
    expect(recordWindow(one, RESET, OPEN + 660, 3)).toBeNull();
    expect(recordWindow(one, RESET, OPEN + 660, 4)?.[0]?.samples).toEqual([
      [10, 3],
      [11, 4],
    ]);
    expect(recordWindow(one, RESET, OPEN + 900, 3)?.[0]?.samples).toHaveLength(2);
  });

  it("notes the tokens used here by then, and keeps them while they aren't known", () => {
    const used = { input: 10, cacheCreate: 2000, cacheRead: 90_000, output: 300 };
    const one = recordWindow([], RESET, OPEN + 600, 3, undefined, used) ?? [];
    expect(one[0]?.used).toEqual({ ...used, pct: 3 });
    const two = recordWindow(one, RESET, OPEN + 900, 5) ?? [];
    expect(two[0]?.samples).toHaveLength(2);
    expect(two[0]?.used).toEqual({ ...used, pct: 3 });
    const three = recordWindow(two, RESET, OPEN + 1200, 7, undefined, used) ?? [];
    expect(three[0]?.used?.pct).toBe(7);
  });

  it("ignores a reading of a window that has reset", () => {
    expect(recordWindow([], RESET, RESET + 5, 40)).toBeNull();
  });

  it("keeps the newest windows, oldest first", () => {
    let windows: WindowRecord[] = [];
    for (let i = 0; i < 40; i++) {
      const reset = RESET + i * 5 * H;
      windows = recordWindow(windows, reset, reset - 4 * H, 10) ?? windows;
    }
    expect(windows).toHaveLength(30);
    expect(windows[0]?.resetsAt).toBe(RESET + 10 * 5 * H);
    expect(windows[29]?.resetsAt).toBe(RESET + 39 * 5 * H);
  });
});

describe("recordWindow, weekly", () => {
  const WEEK_OPEN = RESET - 7 * 24 * H;

  it("counts minutes from the week's opening, and samples every 30 minutes", () => {
    const one = recordWindow([], RESET, WEEK_OPEN + 2 * 24 * H, 20, WEEK_SHAPE) ?? [];
    expect(one).toEqual([{ resetsAt: RESET, samples: [[2880, 20]] }]);
    expect(recordWindow(one, RESET, WEEK_OPEN + 2 * 24 * H + 20 * 60, 20, WEEK_SHAPE)).toBeNull();
    expect(
      recordWindow(one, RESET, WEEK_OPEN + 2 * 24 * H + 30 * 60, 20, WEEK_SHAPE)?.[0]?.samples,
    ).toEqual([
      [2880, 20],
      [2910, 20],
    ]);
  });

  it("keeps this week and the two before", () => {
    let weeks: WindowRecord[] = [];
    for (let i = 0; i < 5; i++) {
      const reset = RESET + i * 7 * 24 * H;
      weeks = recordWindow(weeks, reset, reset - H, 10, WEEK_SHAPE) ?? weeks;
    }
    expect(weeks.map((w) => w.resetsAt)).toEqual([2, 3, 4].map((i) => RESET + i * 7 * 24 * H));
    expect(parseWindows(serializeWindows([...weeks, ...weeks]), WEEK_SHAPE)).toHaveLength(3);
  });
});

describe("a reset reported a little differently", () => {
  it("is the same window", () => {
    const one = recordWindow([], RESET, OPEN + 600, 3) ?? [];
    const two = recordWindow(one, RESET + 50, OPEN + 900, 4);
    expect(two).toEqual([
      {
        resetsAt: RESET,
        samples: [
          [10, 3],
          [15, 4],
        ],
      },
    ]);
    expect(findWindow(two ?? [], RESET - 90)?.resetsAt).toBe(RESET);
    expect(findWindow(two ?? [], RESET + 5 * H)).toBeUndefined();
  });
});

describe("usedAt", () => {
  const samples: Array<[number, number]> = [
    [60, 20],
    [120, 30],
  ];

  it("goes straight from nothing at the opening, between samples, and flat after", () => {
    expect(usedAt(samples, 0)).toBe(0);
    expect(usedAt(samples, 30)).toBe(10);
    expect(usedAt(samples, 90)).toBe(25);
    expect(usedAt(samples, 250)).toBe(30);
  });
});

const steady = (r: number) => finished(r, (m) => Math.round(m / 4));

describe("usualWindow", () => {
  it(`waits for ${MIN_WINDOWS} finished windows`, () => {
    const two = [steady(RESET - 10 * H), steady(RESET - 5 * H)];
    expect(usualWindow(two, RESET + 60)).toBeNull();
    const three = [...two, steady(RESET)];
    expect(usualWindow(three, RESET + 60)?.count).toBe(3);
  });

  it("is the median at each point", () => {
    const windows = [
      finished(RESET - 10 * H, () => 10),
      finished(RESET - 5 * H, () => 50),
      finished(RESET, () => 30),
    ];
    const usual = usualWindow(windows, RESET + 60);
    expect(usual?.points[0]).toEqual([0, 0]);
    expect(usual?.points.find(([m]) => m === 150)?.[1]).toBe(30);
    expect(usual?.points.at(-1)).toEqual([300, 30]);
  });

  it("leaves out the window still open, and ones seen only late", () => {
    const late: WindowRecord = {
      resetsAt: RESET - 15 * H,
      samples: [
        [200, 60],
        [250, 70],
        [290, 75],
      ],
    };
    const open = steady(RESET + 5 * H);
    const windows = [late, steady(RESET - 10 * H), steady(RESET - 5 * H), open];
    expect(usualWindow(windows, RESET + 60)).toBeNull();
  });
});

/** So many tokens, counted this way. */
const by = (mode: CountMode) => (used: Used) => countTokens(used, mode);

describe("usualCost", () => {
  /** A window that used `perPct` new tokens for each of `pct` points. */
  const spent = (i: number, perPct: number, pct = 40): WindowRecord => ({
    ...finished(RESET + i * 5 * H, () => pct),
    used: { pct, input: 0, cacheCreate: perPct * pct, cacheRead: perPct * pct * 9, output: 0 },
  });
  const later = RESET + 100 * 5 * H;

  it("is the middle one of the last five windows, whichever way tokens are counted", () => {
    const windows = [900, 900, 900, 10, 20, 30, 40, 500].map((k, i) => spent(i, k));
    expect(usualCost(windows, later, by("new"))).toBe(30);
    expect(usualCost(windows, later, by("all"))).toBe(300);
    expect(usualCost(windows, later, by("output"))).toBeNull();
  });

  it("tells the price too, from the tokens where a window has none on record", () => {
    // A million tokens written for an hour cost $8 with the newest Opus, and 9 million read again $1.80.
    expect(usualCost([spent(0, 1_000_000)], later, priceOfUsed)).toBeCloseTo(9800);
    const used = { pct: 40, input: 0, cacheCreate: 1, cacheRead: 1, output: 1, price: 200 };
    expect(usualCost([{ ...spent(0, 1), used }], later, priceOfUsed)).toBe(5);
  });

  it("leaves out the window that's still open, and ones that say too little", () => {
    const windows = [
      spent(0, 50),
      { ...spent(1, 70), used: undefined },
      spent(2, 3, 2),
      spent(3, 900),
    ];
    expect(usualCost(windows, RESET + 2.5 * 5 * H, by("new"))).toBe(50);
    expect(usualCost([], later, by("new"))).toBeNull();
  });
});

describe("windows.json", () => {
  it("reads back what it wrote", () => {
    const used = { pct: 57, input: 1, cacheCreate: 2, cacheRead: 3, output: 4 };
    const windows = [steadyWindow(), { ...steadyWindow(), resetsAt: RESET + 5 * H, used }];
    expect(parseWindows(serializeWindows(windows))).toEqual(windows);
  });

  it("does without token counts it can't read", () => {
    const text = JSON.stringify({
      windows: [{ resetsAt: RESET, samples: [], used: { pct: 5, input: "many" } }],
    });
    expect(parseWindows(text)).toEqual([{ resetsAt: RESET, samples: [] }]);
  });

  it("skips what it can't read", () => {
    expect(parseWindows(null)).toEqual([]);
    expect(parseWindows("{oops")).toEqual([]);
    const text = JSON.stringify({
      windows: [
        { resetsAt: "soon", samples: [] },
        {
          resetsAt: RESET,
          samples: [
            [1, 2],
            ["x", 3],
          ],
        },
      ],
    });
    expect(parseWindows(text)).toEqual([{ resetsAt: RESET, samples: [[1, 2]] }]);
  });
});

function steadyWindow(): WindowRecord {
  return finished(RESET, (m) => Math.round(m / 5));
}
