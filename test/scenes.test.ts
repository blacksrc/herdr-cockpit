import { describe, expect, it } from "vitest";
import type { Level } from "../src/core/model.ts";
import {
  CREST_COLUMNS,
  dancingBars,
  energyOf,
  FADE_MS,
  fireEnd,
  FLAME_STEP,
  HEART_EDGE,
  heartLine,
  flames,
  FLIGHT_MS,
  holdMs,
  landscape,
  LAST_COLUMNS,
  lastFlames,
  lastWave,
  lastWaveAt,
  lowSea,
  nextStyle,
  paceOf,
  passing,
  requestSize,
  rowSink,
  runnerOf,
  sampleState,
  SceneMemory,
  seaCrest,
  seaEnd,
  seaFrames,
  seaLift,
  seaStand,
  sparksOf,
  SPEED_STYLES,
  STAR_MS,
  starRows,
  SWELL,
  swellAt,
  waveAt,
  waveSway,
  waveTop,
  styleInfo,
  surpriseOf,
  type FinishedRequest,
  type Pace,
  type Runner,
  type SpeedStyle,
  type StarRow,
  type WaveLayer,
} from "../src/core/scenes.ts";

const T0 = 1_798_440_000_000;
const done = (ago: number, tokens = 1000): FinishedRequest => ({ t: T0 - ago, tokens });
const speedAt = (energy: number, level: Level = "ok") => ({ energy, fraction: energy / 2, level });

/** How high a frame of blocks is at each column, 0 to 16. */
const levels = (low: string, high: string) =>
  low.split("").map((c, i) => " ▁▂▃▄▅▆▇█".indexOf(c) + " ▁▂▃▄▅▆▇█".indexOf(high[i] ?? " "));

/** The heights of every column of every frame of a line. */
const rows = (list: string[]) => list.flatMap((l) => levels(l, ""));

const tallest = (row: 0 | 1 | 2, pace: Pace) =>
  Math.max(...flames(row, 428, pace).map((f) => f.high));

/** All of a row's flames, those that travel with the fire's end too, by where they are. */
const burning = (row: 0 | 1 | 2, width: number, pace: Pace) => {
  const end = fireEnd(width);
  const last = lastFlames(row, pace).map(({ x, ...flame }) => Object.assign(flame, { x: end + x }));
  return [...flames(row, end, pace), ...last];
};

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

/** The longest star of a row, in columns. */
const longest = (row: StarRow) =>
  Math.max(...(row.list[0]?.split(" ") ?? []).map((star) => star.length));

/** A layer's surface, every 2 px over some of its waves. */
const surface = (layer: WaveLayer, pace: Pace | "calm") =>
  Array.from({ length: 400 }, (_, i) => waveAt(layer, i * 2, pace));

/** How many columns differ between two frames. */
const change = (list: readonly string[], a: number, b: number) =>
  (list[a] ?? "").split("").filter((c, i) => c !== list[b]?.[i]).length;

const lowestSea = (pace: Pace) => {
  const { low, high } = seaFrames(52, pace);
  return Math.min(...low.flatMap((l, k) => levels(l, high[k] ?? "")));
};

const crestLevels = (size: number, pace: Pace) => {
  const w = seaCrest(size, pace);
  return levels(w.low[0] ?? "", w.high[0] ?? "");
};

describe("the looks", () => {
  it("start with the plain bar, each with a name and a line about it", () => {
    expect(SPEED_STYLES[0]?.id).toBe("bar");
    expect(new Set(SPEED_STYLES.map((s) => s.name)).size).toBe(SPEED_STYLES.length);
    for (const s of SPEED_STYLES) expect(s.about.length).toBeGreaterThan(20);
    expect(styleInfo("tide").name).toBe("Tide");
  });

  it("come one after the other with each click, and round again", () => {
    const seen: SpeedStyle[] = ["bar"];
    while (seen.length <= SPEED_STYLES.length) seen.push(nextStyle(seen.at(-1) ?? "bar"));
    expect(seen).toEqual([...SPEED_STYLES.map((s) => s.id), "bar"]);
  });
});

describe("Surprise me", () => {
  const moving: SpeedStyle[] = SPEED_STYLES.map((s) => s.id).filter((id) => id !== "bar");
  /** The looks of so many days in a row, by their place in Settings. */
  const places = (from: number) => moving.map((_, i) => moving.indexOf(surpriseOf(from + i)));

  it("shows every look that moves before one comes again, whatever day it starts", () => {
    for (const day of [0, 20_816, 20_817, 20_825])
      expect(places(day).toSorted((a, b) => a - b)).toEqual(moving.map((_, i) => i));
  });

  it("doesn't go through them in the order Settings has", () => {
    const list = places(20_816);
    const steps = list.slice(1).map((at, i) => Math.abs(at - (list[i] ?? at)));
    expect(Math.min(...steps)).toBeGreaterThan(1);
  });
});

describe("energyOf", () => {
  it("is the speed against the speed limit, and a little more past it", () => {
    expect(energyOf({ perMin: 3000, limitPerMin: 6000, fraction: 0.1 })).toBe(0.5);
    expect(energyOf({ perMin: 6600, limitPerMin: 6000, fraction: 0.1 })).toBeCloseTo(1.1);
    expect(energyOf({ perMin: 60_000, limitPerMin: 6000, fraction: 1 })).toBe(1.25);
  });

  it("goes by the scale without a limit", () => {
    expect(energyOf({ perMin: 3000, limitPerMin: null, fraction: 0.3 })).toBe(0.3);
  });

  it("is nothing without a speed, and at its most with nothing left to use", () => {
    expect(energyOf({ perMin: null, limitPerMin: 6000, fraction: 0 })).toBe(0);
    expect(energyOf({ perMin: 0, limitPerMin: 0, fraction: 0 })).toBe(0);
    expect(energyOf({ perMin: 10, limitPerMin: 0, fraction: 0.01 })).toBe(1.25);
  });
});

describe("paceOf", () => {
  it("has three steps", () => {
    expect([0, 0.39, 0.4, 0.84, 0.85, 1.25].map((e) => paceOf(e, null))).toEqual([
      0, 0, 1, 1, 2, 2,
    ]);
  });

  it("doesn't go back and forth with a speed that hovers around a step", () => {
    expect(paceOf(0.39, 1)).toBe(1);
    expect(paceOf(0.35, 1)).toBe(0);
    expect(paceOf(0.83, 2)).toBe(2);
    expect(paceOf(0.8, 2)).toBe(1);
    expect(paceOf(0.1, 2)).toBe(0);
  });
});

describe("requestSize", () => {
  it("grows a step with each ten times the tokens, from a quarter to one", () => {
    const sizes = [1, 300, 3000, 30_000, 1_000_000].map((n) => requestSize(n, "new"));
    expect(sizes).toEqual(sizes.toSorted((a, b) => a - b));
    expect(sizes[0]).toBe(0.25);
    expect(sizes[4]).toBe(1);
    expect((sizes[2] ?? 0) - (sizes[1] ?? 0)).toBeCloseTo((sizes[3] ?? 0) - (sizes[2] ?? 0));
  });

  it("minds that all tokens are far more than new ones", () => {
    expect(requestSize(120_000, "all")).toBeLessThan(0.75);
    expect(requestSize(120_000, "new")).toBe(1);
  });
});

describe("passing", () => {
  const response = 2400;
  /** How much of the way a spring has done after so long. */
  const share = (ms: number): number => {
    const a = (2 * Math.PI * ms) / response;
    return 1 - (1 + a) * Math.exp(-a);
  };

  it("tells when a glide is between two places, as its spring moves", () => {
    for (const [from, to] of [
      [0, 400],
      [300, 80],
    ] as const) {
      const at = (part: number) => from + part * (to - from);
      for (const [a, b] of [
        [0.1, 0.4],
        [0.8, 0.3],
        [0.5, 0.95],
      ] as const) {
        const span = passing([at(a), at(b)], { from, to, response });
        expect(share(span?.delay ?? 0)).toBeCloseTo(Math.min(a, b), 2);
        expect(share((span?.delay ?? 0) + (span?.duration ?? 0))).toBeCloseTo(Math.max(a, b), 2);
      }
    }
  });

  it("begins at once where it starts, and ends in time", () => {
    const span = passing([50, 900], { from: 100, to: 300, response });
    expect(span?.delay).toBe(0);
    expect(span?.duration).toBeGreaterThan(1000);
    expect(span?.duration).toBeLessThan(response);
  });

  it("is nothing where the glide doesn't get to", () => {
    expect(passing([50, 90], { from: 100, to: 300, response })).toBeNull();
    expect(passing([310, 350], { from: 100, to: 300, response })).toBeNull();
    expect(passing([310, 350], { from: 300, to: 100, response })).toBeNull();
    expect(passing([50, 150], { from: 100, to: 100, response })).toBeNull();
  });
});

describe("SceneMemory", () => {
  it("starts one accent for the requests that finished since the last look", () => {
    const m = new SceneMemory();
    expect(m.see([done(9000)], "new", T0)).toBe(false);
    expect(m.see([done(9000)], "new", T0)).toBe(false);
    expect(m.see([done(9000), done(800, 4000), done(200, 6000)], "new", T0)).toBe(true);
    const { accents } = m.show(speedAt(0.5, "ok"), true, T0);
    const { fraction } = speedAt(0.5, "ok");
    const size = requestSize(10_000, "new");
    expect(accents).toEqual([{ id: T0 - 200, size, since: T0, first: true, fraction, slot: 0 }]);
    m.start();
    expect(m.show(speedAt(0.5, "ok"), true, T0 + 40).accents[0]?.first).toBe(false);
    expect(m.show(speedAt(0.5, "ok"), true, T0 + 5000).accents).toEqual([]);
  });

  it("remembers how far the speed was when an accent began, and before it last changed", () => {
    const m = new SceneMemory();
    m.see([], "new", T0);
    const [slow, fast] = [speedAt(0.4, "ok"), speedAt(0.8, "ok")];
    expect(m.show(slow, true, T0).from).toBe(0);
    m.see([done(100)], "new", T0 + 1000);
    expect(m.show(fast, true, T0 + 1000).accents[0]?.fraction).toBe(fast.fraction);
    m.start();
    const { from, accents } = m.show(slow, true, T0 + 1500);
    expect(accents[0]?.fraction).toBe(fast.fraction);
    expect(from).toBe(fast.fraction);
    expect(m.show(slow, true, T0 + 2000).from).toBe(fast.fraction);
  });

  it("has a place for each accent that it keeps, and uses the free ones again", () => {
    const m = new SceneMemory();
    m.see([], "new", T0);
    const places = (ms: number): number[] => {
      m.start();
      m.see([done(100 - ms)], "new", T0 + ms);
      return m.show(speedAt(0.5, "ok"), true, T0 + ms).accents.map((a) => a.slot);
    };
    expect(places(200)).toEqual([0]);
    expect(places(400)).toEqual([0, 1]);
    expect(places(600)).toEqual([0, 1, 2]);
    expect(places(800)).toEqual([0, 1, 2, 3]);
    // There are four places: the oldest accent gives way.
    expect(places(1000)).toEqual([1, 2, 3, 0]);
    m.show(speedAt(0.5, "ok"), true, T0 + 8000);
    expect(places(9000)).toEqual([0]);
  });

  it("gives none for a request that was only read late", () => {
    const m = new SceneMemory();
    m.see([], "new", T0);
    expect(m.see([done(45_000)], "new", T0)).toBe(false);
  });

  it("fades to another pace or color, and then forgets the layer behind", () => {
    const m = new SceneMemory();
    const calm = { pace: 0, level: "ok", moves: true };
    const fast = { pace: 2, level: "warn", moves: true };
    expect(m.show(speedAt(0.2, "ok"), true, T0)).toMatchObject({ layers: [calm, null], front: 0 });
    expect(m.show(speedAt(0.25, "ok"), true, T0 + 1000)).toMatchObject({
      layers: [calm, null],
      front: 0,
    });
    expect(m.show(speedAt(0.9, "warn"), true, T0 + 2000)).toMatchObject({
      layers: [calm, fast],
      front: 1,
    });
    expect(m.show(speedAt(0.9, "warn"), true, T0 + 2100)).toMatchObject({
      layers: [calm, fast],
      front: 1,
    });
    expect(m.show(speedAt(0.9, "warn"), true, T0 + 2100 + FADE_MS)).toMatchObject({
      layers: [null, fast],
      front: 1,
    });
  });

  it("reaches to where it glides back from until it's there", () => {
    const m = new SceneMemory();
    const reach = (energy: number, ms: number) => m.show(speedAt(energy), true, T0 + ms).reach;
    expect(reach(0.8, 0)).toBe(0.4);
    expect(reach(1, 1000)).toBe(0.5);
    expect(reach(0.6, 2000)).toBe(0.5);
    expect(reach(0.6, 4500)).toBe(0.5);
    expect(reach(0.6, 4700)).toBe(0.3);
    // It falls a little with every redraw, a second apart: what it was before that is soon over.
    const falls = [5000, 6000, 7000, 8000, 9000].map((ms, i) => reach(0.5 - i / 10, ms));
    expect(falls).toEqual([0.3, 0.3, 0.3, 0.25, 0.2]);
  });

  it("drops its accents when it stands still", () => {
    const m = new SceneMemory();
    m.see([], "new", T0);
    m.see([done(100)], "new", T0);
    expect(m.show(speedAt(0, "ok"), false, T0)).toMatchObject({
      layers: [{ moves: false }, null],
      accents: [],
    });
    expect(sampleState(false).layers[0]?.moves).toBe(false);
  });

  it("gives a kick more time to get there than a wave needs to be drawn", () => {
    expect(holdMs("tide")).toBeLessThan(100);
    expect(holdMs("flight")).toBeGreaterThan(120);
  });
});

describe("the race", () => {
  it("has a faster animal for more speed, and the rocket past the limit", () => {
    const runners = [0, 0.2, 0.25, 0.5, 0.55, 0.8].map((e) => runnerOf(e, "ok", null));
    expect(runners).toEqual(["snail", "snail", "turtle", "turtle", "rabbit", "rabbit"]);
    expect(runnerOf(0.85, "warn", null)).toBe("cheetah");
    expect(runnerOf(1.25, "crit", "cheetah")).toBe("rocket");
    // Without a known limit nothing gets amber or red: the cheetah is the fastest there is.
    expect(runnerOf(1.25, "ok", null)).toBe("cheetah");
  });

  it("doesn't swap back and forth at a speed that hovers", () => {
    let was: Runner | null = null;
    const now = (energy: number) => (was = runnerOf(energy, "ok", was));
    expect([0.24, 0.25, 0.24, 0.22, 0.2].map(now)).toEqual([
      "snail",
      "turtle",
      "turtle",
      "turtle",
      "snail",
    ]);
    expect(runnerOf(0.98, "warn", "rocket")).toBe("cheetah");
  });

  it("fades when another one runs, but not when the look is picked", () => {
    const m = new SceneMemory();
    const at = (energy: number, ms: number, style: SpeedStyle) =>
      m.show(speedAt(energy), true, T0 + ms, style);
    expect(at(0.3, 0, "tide")).toMatchObject({ layers: [{ runner: null }, null], front: 0 });
    expect(at(0.3, 1000, "race")).toMatchObject({ layers: [{ runner: "turtle" }, null], front: 0 });
    expect(at(0.2, 2000, "race")).toMatchObject({
      layers: [{ runner: "turtle" }, { runner: "snail" }],
      front: 1,
    });
    expect(at(0.2, 2100, "tide")).toMatchObject({ layers: [null, { runner: null }], front: 1 });
  });
});

describe("the last wave", () => {
  it("rises to its crest, and runs out to nothing", () => {
    const { from, crest, to } = lastWave(0.5, 400, 100);
    const top = (crest - from) / (to - from);
    expect([lastWaveAt(0), lastWaveAt(top), lastWaveAt(1)]).toEqual([0, 1, 0]);
    const high = Array.from({ length: 101 }, (_, i) => lastWaveAt(i / 100));
    const at = Math.round(top * 100);
    expect(high.slice(0, at + 1)).toEqual(high.slice(0, at + 1).toSorted((a, b) => a - b));
    expect(high.slice(at)).toEqual(high.slice(at).toSorted((a, b) => b - a));
  });

  it("is next to nothing at the speed, and ends a little past it", () => {
    for (const speed of [0.02, 0.1, 0.5, 0.99]) {
      const { from, to } = lastWave(speed, 400, 100);
      expect(to - from).toBe(100);
      expect(to).toBeGreaterThan(speed * 400);
      expect(to).toBeLessThan(speed * 400 + 20);
      expect(lastWaveAt((speed * 400 - from) / (to - from))).toBeLessThan(0.25);
    }
  });

  it("is gone without a speed, past the bar's end at the scale's end, and short in a short bar", () => {
    expect(lastWave(0, 400, 100).to).toBe(0);
    expect(lastWave(1, 400, 100).from).toBe(400);
    const { from, to } = lastWave(0.5, 100, 100);
    expect(to - from).toBeCloseTo(35);
  });
});

describe("Tide", () => {
  it("fills every column of every frame with water", () => {
    for (const pace of [0, 1, 2] as const) {
      const sea = seaFrames(52, pace);
      expect(sea.low.length).toBeGreaterThan(20);
      expect(sea.high).toHaveLength(sea.low.length);
      expect(sea.foam).toHaveLength(sea.low.length);
      for (const [k, low] of sea.low.entries()) {
        const at = levels(low, sea.high[k] ?? "");
        expect(at).toHaveLength(52);
        expect(Math.min(...at)).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("goes round without a jump, faster and higher at a faster pace", () => {
    const steps = ([0, 1, 2] as const).map((pace) => {
      const { low, high } = seaFrames(52, pace);
      const n = low.length;
      const all = low.map((_, k) => change(low, k, (k + 1) % n) + change(high, k, (k + 1) % n));
      expect(all.at(-1)).toBeLessThanOrEqual(Math.max(...all.slice(0, -1)));
      return { change: mean(all), height: mean(low.flatMap((l, k) => levels(l, high[k] ?? ""))) };
    });
    const [changes, heights] = [steps.map((s) => s.change), steps.map((s) => s.height)];
    expect(changes).toEqual(changes.toSorted((a, b) => a - b));
    expect(heights).toEqual(heights.toSorted((a, b) => a - b));
  });

  it("stays low beyond the speed", () => {
    const low = rows(lowSea(52));
    expect(Math.min(...low)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...low)).toBeLessThanOrEqual(4);
  });

  it("is made once for each width and pace", () => {
    expect(seaFrames(52, 1)).toBe(seaFrames(52, 1));
    expect(seaFrames(16, 1).low[0]).toHaveLength(16);
  });

  it("rises and falls between two paces' seas", () => {
    expect(seaLift(0.62, 1)).toBeCloseTo(0);
    expect(seaLift(0.8, 1)).toBeGreaterThan(0);
    expect(seaLift(0.9, 2)).toBeLessThan(0);
  });

  it("ends in a wave as high as its highest ones, that never leaves a wall", () => {
    for (const pace of [0, 1, 2] as const) {
      const [sea, end] = [seaFrames(52, pace), seaEnd(LAST_COLUMNS, pace)];
      expect(end.low).toHaveLength(sea.low.length);
      const highest = Math.max(...sea.low.flatMap((l, k) => levels(l, sea.high[k] ?? "")));
      const { from, crest } = lastWave(0.5, 52, LAST_COLUMNS);
      const top = Math.round(crest - from);
      for (const [k, low] of end.low.entries()) {
        const at = levels(low, end.high[k] ?? "");
        // The sea is drawn up to the crest: at most a step or two of it stand out there.
        expect(at[top]).toBeGreaterThanOrEqual(highest - 2);
        expect(at.slice(top)).toEqual(at.slice(top).toSorted((a, b) => b - a));
        expect(at.at(-1)).toBeLessThanOrEqual(1);
      }
    }
  });

  it("sends a wave through that's higher for a bigger request, with its sides under water", () => {
    for (const pace of [0, 1, 2] as const) {
      const wave = crestLevels(1, pace);
      expect(wave).toHaveLength(CREST_COLUMNS);
      expect(wave[0]).toBeLessThanOrEqual(lowestSea(pace) + 1);
      expect(wave.at(-1)).toBe(wave[0]);
      expect(Math.max(...crestLevels(0.3, pace))).toBeLessThan(Math.max(...wave));
    }
  });
});

describe("Flight", () => {
  const land = landscape(52);

  it("rolls every line by one column to the left at a time", () => {
    for (const [list, every] of [
      [land.near, 1],
      [land.far, 2],
      [land.clouds, 3],
    ] as const) {
      expect(list).toHaveLength(60 * every);
      for (const [k, line] of list.entries()) {
        expect(line).toHaveLength(52);
        const next = list[(k + every) % list.length] ?? "";
        expect(next.slice(0, 51)).toBe(line.slice(1));
      }
    }
  });

  it("keeps the hills under the clouds, and has gaps between the clouds", () => {
    expect(Math.max(...rows(land.near))).toBeLessThanOrEqual(6);
    expect(Math.max(...rows(land.far))).toBeLessThanOrEqual(8);
    expect(rows(land.clouds)).toContain(0);
    expect(Math.max(...rows(land.clouds))).toBe(4);
  });

  it("flies faster at a faster pace", () => {
    expect([...FLIGHT_MS]).toEqual(FLIGHT_MS.toSorted((a, b) => b - a));
  });
});

describe("Fire", () => {
  it("has flames as far as the fire goes that flicker, each in its own time", () => {
    for (const row of [0, 1, 2] as const) {
      const list = burning(row, 428, 2);
      expect(list.at(-1)?.x).toBeGreaterThan(428 - 1.5 * FLAME_STEP);
      expect(list.at(-1)?.x).toBeLessThan(428);
      for (const f of list) {
        expect(f.low).toBeGreaterThan(0);
        expect(f.low).toBeLessThan(f.high);
        expect(f.high).toBeLessThanOrEqual(1);
        expect(f.period).toBeGreaterThan(400);
      }
      expect(new Set(list.map((f) => f.period)).size).toBeGreaterThan(20);
    }
  });

  it("burns higher at a faster pace, and highest at the back", () => {
    expect(tallest(0, 0)).toBeLessThan(tallest(0, 1));
    expect(tallest(0, 1)).toBeLessThan(tallest(0, 2));
    expect(tallest(1, 2)).toBeLessThan(tallest(0, 2));
    expect(tallest(2, 2)).toBeLessThan(tallest(1, 2));
  });

  it("keeps the flames that travel with its end in line with those that stay", () => {
    for (const width of [5, 40, 133, 260, 428]) {
      for (const row of [0, 1, 2] as const) {
        const at = burning(row, width, 1).map((f) => f.x);
        const steps = at.slice(1).map((x, i) => Math.round((x - (at[i] ?? 0)) * 10) / 10);
        expect(new Set(steps)).toEqual(new Set([FLAME_STEP]));
      }
    }
  });

  it("gets lower towards its end, and is out of sight without a speed", () => {
    for (const row of [0, 1, 2] as const) {
      const sunk = lastFlames(row, 1).map((f) => f.sunk);
      expect(sunk).toEqual(sunk.toSorted((a, b) => a - b));
      expect(sunk.at(-1)).toBeGreaterThan(0.03);
      for (const f of lastFlames(row, 1)) expect(f.sunk).toBeLessThan(f.low);
      for (const f of burning(row, 0, 0)) expect(f.x + f.width / 2).toBeLessThanOrEqual(0);
    }
  });

  it("burns lower with less speed", () => {
    expect(rowSink(0, 0.85, 1)).toBeCloseTo(0);
    expect(rowSink(0, 1.25, 2)).toBe(0);
    for (const row of [0, 1, 2] as const) {
      expect(rowSink(row, 0.5, 1)).toBeGreaterThan(0);
      expect(rowSink(row, 0.4, 1)).toBeLessThan(Math.min(...flames(row, 428, 1).map((f) => f.low)));
    }
  });

  it("sends up more sparks for a bigger request", () => {
    expect([0.25, 0.5, 0.75, 1].map(sparksOf)).toEqual([5, 8, 9, 9]);
  });
});

describe("Equalizer", () => {
  const bars = dancingBars(428, 36, 2);

  it("has as many bars as fit, in the middle, in order on the scale", () => {
    expect(bars).toHaveLength(53);
    const last = bars.at(-1);
    expect(bars[0]?.x).toBeGreaterThanOrEqual(0);
    expect(bars[0]?.x).toBeCloseTo(428 - (last?.x ?? 0) - (last?.width ?? 0));
    const at = bars.map((b) => b.at);
    expect(at).toEqual(at.toSorted((a, b) => a - b));
    expect(at.every((v) => v > 0 && v < 1)).toBe(true);
    expect(dancingBars(100, 32, 0).length).toBeGreaterThan(10);
  });

  it("keeps them between their rest and the top, also when they jump", () => {
    for (const b of bars) {
      expect(b.low).toBeGreaterThan(b.rest);
      expect(b.high).toBeGreaterThan(b.low);
      expect(Math.max(b.high, b.jump)).toBeLessThan(36);
      expect(b.jump).toBeGreaterThan(b.high * 0.8);
    }
  });

  it("dances higher at a faster pace", () => {
    const highs = ([0, 1, 2] as const).map((pace) => dancingBars(428, 36, pace)[3]?.high ?? 0);
    expect(highs).toEqual(highs.toSorted((a, b) => a - b));
    expect(new Set(highs).size).toBe(3);
  });
});

describe("Stars", () => {
  it("fly to the left, the near ones faster", () => {
    // Whole columns a frame at the fastest pace: 3 near, 1.5 in between, 0.75 far.
    for (const { depth, list } of starRows(205, 2)) {
      const by = [3, 1.5, 0.75][depth] ?? 0;
      const [first = "", fourth = ""] = [list[0], list[4]];
      expect(first).toHaveLength(205);
      expect(fourth.slice(0, 205 - by * 4)).toBe(first.slice(by * 4));
      expect(first.trim()).not.toBe("");
    }
  });

  it("stretch the faster you go, the near ones most", () => {
    const at = ([0, 1, 2] as const).map((pace) => starRows(205, pace).map(longest));
    for (const i of starRows(205, 0).keys()) {
      const lengths = at.map((l) => l[i] ?? 0);
      expect(lengths).toEqual(lengths.toSorted((a, b) => a - b));
      expect(new Set(lengths).size).toBe(3);
    }
    expect([...STAR_MS]).toEqual(STAR_MS.toSorted((a, b) => b - a));
    const near = starRows(205, 2).filter((row) => row.depth === 0);
    const others = starRows(205, 2).filter((row) => row.depth > 0);
    expect(Math.min(...near.map(longest))).toBeGreaterThan(Math.max(...others.map(longest)));
  });

  it("need few enough frames to hand over in one go", () => {
    for (const pace of [0, 1, 2] as const) {
      const frames = starRows(205, pace).reduce((sum, row) => sum + row.list.length, 0);
      expect(frames).toBeLessThan(2000);
    }
  });
});

describe("Waves", () => {
  it("rises with the speed up to the limit, and stays in the picture", () => {
    expect(seaStand(0)).toBeCloseTo(0.3);
    expect(seaStand(0.5)).toBeCloseTo(0.45);
    expect(seaStand(1.25)).toBe(seaStand(1));
    // The sea's middle at most, and the highest wave over it.
    expect(36 * (1 - seaStand(1)) + Math.min(...surface(0, 2))).toBeGreaterThan(0);
  });

  it("has higher waves at a faster pace, and calm ones beyond the speed", () => {
    for (const layer of [0, 1, 2] as const) {
      const heights = (["calm", 0, 1, 2] as const).map((pace) => {
        const at = surface(layer, pace);
        return Math.max(...at) - Math.min(...at);
      });
      expect(heights).toEqual(heights.toSorted((a, b) => a - b));
      expect(new Set(heights).size).toBe(4);
      expect(waveSway(layer).sway).toBeGreaterThan(0);
    }
  });

  it("ends in waves as high as each layer's highest, so that none stands out where it's cut", () => {
    for (const layer of [0, 1, 2] as const) {
      for (const pace of [0, 1, 2] as const) {
        const highest = -Math.min(...surface(layer, pace));
        expect(waveTop(layer, pace)).toBeGreaterThan(highest - 0.5);
        expect(waveTop(layer, pace)).toBeLessThan(highest + 2);
      }
    }
  });

  it("sends a swell through that's higher for a bigger request, with its sides under water", () => {
    for (const layer of [0, 1, 2] as const) {
      for (const pace of [0, 1, 2] as const) {
        const trough = Math.max(...surface(layer, pace));
        expect(swellAt(layer, -SWELL, pace, 1)).toBeGreaterThan(trough);
        expect(swellAt(layer, SWELL, pace, 1)).toBeGreaterThan(trough);
        expect(swellAt(layer, 0, pace, 1)).toBeLessThan(swellAt(layer, 0, pace, 0.3));
      }
      expect(swellAt(layer, 0, 0, 0.3)).toBeLessThan(Math.min(...surface(layer, 0)));
    }
  });
});

const beatsOf = (recent: FinishedRequest[]) => {
  const m = new SceneMemory();
  m.see(recent, "new", T0);
  return m.show(speedAt(0.5), true, T0).beats;
};

/** The highest point of a single beat, half a minute ago. */
const peakOf = (size: number) => {
  const { line } = heartLine([{ ago: 30_000, size }], 428, 36);
  const [x, y] = line.reduce((high, point) => (point[1] < high[1] ? point : high));
  return { x, y };
};

describe("Heartbeat", () => {
  it("has a beat for each request of the last minute, a bigger one for more tokens", () => {
    expect(new SceneMemory().show(speedAt(0.5), true, T0).beats).toEqual([]);
    const beats = beatsOf([done(70_000), done(50_000, 300), done(20_000, 9000)]);
    expect(beats.map((b) => b.ago)).toEqual([50_000, 20_000]);
    expect(beats[1]?.size).toBeGreaterThan(beats[0]?.size ?? 1);
  });

  it("makes one beat of requests that finish together", () => {
    const beats = beatsOf([done(9000, 500), done(8700, 500), done(4000, 1000)]);
    expect(beats.map((b) => b.ago)).toEqual([9000, 4000]);
    expect(beats[0]?.size).toBeCloseTo(beats[1]?.size ?? 0);
  });

  it("moves its beats on with the time, and drops them after a minute", () => {
    const m = new SceneMemory();
    m.see([done(1000)], "new", T0);
    const ago = (ms: number) => m.show(speedAt(0.5), true, T0 + ms).beats.map((b) => b.ago);
    expect([0, 10_000, 58_999].map(ago)).toEqual([[1000], [11_000], [59_999]]);
    expect(ago(59_000)).toEqual([]);
  });

  it("draws a line from a minute ago to now, inside its picture", () => {
    expect(heartLine([], 428, 36)).toEqual({
      line: [
        [0, 0.7 * 36],
        [428 - HEART_EDGE, 0.7 * 36],
      ],
      now: [428 - HEART_EDGE, 0.7 * 36],
    });
    // Beats at both ends, close to each other, and as high as they get.
    const beats = [60_000, 59_000, 30_000, 29_200, 28_400, 500, 0].map((ago) => ({ ago, size: 1 }));
    for (const [width, height] of [
      [428, 36],
      [98, 30],
    ] as const) {
      const { line, now } = heartLine(beats, width, height);
      const xs = line.map(([x]) => x);
      expect(xs).toEqual(xs.toSorted((a, b) => a - b));
      expect(xs[0]).toBe(0);
      expect(line.at(-1)).toEqual(now);
      expect(line.every(([, y]) => y > 0 && y < height)).toBe(true);
    }
  });

  it("beats higher for a bigger request, where it finished", () => {
    expect(peakOf(1).y).toBeLessThan(peakOf(0.4).y);
    expect(peakOf(1).x).toBeCloseTo((428 - HEART_EDGE) / 2, -1);
  });
});
