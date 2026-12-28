import { describe, expect, it } from "vitest";
import { FILMS } from "../src/core/films.ts";
import {
  BOLTS,
  COLUMN_HIGH,
  EVENINGS,
  feast,
  firework,
  FISH_KINDS,
  heapAt,
  HOPS,
  HOUSES,
  lightning,
  NODS,
  PAN,
  PANE,
  panesOf,
  pops,
  REEF,
  school,
  SPINS,
  street,
  TAILS,
  TUMBLES,
  wag,
} from "../src/core/looks.ts";

describe("the city", () => {
  it("has houses from one end to the other, next to each other", () => {
    const houses = street(428);
    expect(houses[0]?.x).toBeLessThan(0);
    for (const [i, { x, kind }] of houses.entries())
      expect(houses[i + 1]?.x ?? x + (HOUSES[kind]?.width ?? 0) + 1).toBe(
        x + (HOUSES[kind]?.width ?? 0) + 1,
      );
    const last = houses.at(-1);
    expect((last?.x ?? 0) + (HOUSES[last?.kind ?? 0]?.width ?? 0)).toBeGreaterThanOrEqual(427);
  });

  it("has windows that are in their house, and in its picture", () => {
    for (const house of HOUSES) {
      const panes = panesOf(house);
      expect(panes.length).toBeGreaterThan(1);
      for (const { x, y } of panes) {
        expect(x + PANE.width).toBeLessThan(house.width);
        expect(y + PANE.height).toBeLessThan(house.height + 0.5);
        expect(x + PANE.width).toBeLessThan(FILMS.windows.width);
        expect(y + PANE.height).toBeLessThan(FILMS.windows.height);
      }
    }
    expect(FILMS.windows.poses).toBe(HOUSES.length * EVENINGS);
  });

  it("has a firework over the lit houses, the same one with every redraw", () => {
    const id = 1_798_440_000_123;
    expect(firework({ id, size: 0.5 }, 200)).toEqual(firework({ id, size: 0.5 }, 200));
    expect(firework({ id, size: 0.5 }, 200)).toHaveLength(2);
    expect(firework({ id, size: 0.9 }, 200)).toHaveLength(3);
    for (let i = 0; i < 200; i++)
      for (const lit of [0, 90, 428])
        for (const { x, y } of firework({ id: id + i * 7919, size: 1 }, lit)) {
          expect(x).toBeGreaterThan(10);
          expect(x).toBeLessThan(Math.max(70, lit));
          expect(y).toBeGreaterThan(8);
          expect(y).toBeLessThan(14);
        }
  });
});

describe("the aquarium", () => {
  it("has fish from one end to the other, and never two next to each other at the same height", () => {
    for (const wide of [100, 428, 900]) {
      const fish = school(wide);
      expect(fish).toEqual(school(wide));
      expect(fish.length).toBeGreaterThan(wide / 25);
      for (const [i, f] of fish.entries()) {
        const next = fish[i + 1];
        expect(f.y).toBeGreaterThan(5);
        expect(f.y).toBeLessThan(28);
        expect(f.kind).toBeLessThan(FISH_KINDS);
        if (next === undefined) continue;
        expect(next.x).toBeGreaterThan(f.x + 5);
        expect(Math.abs(next.y - f.y)).toBeGreaterThan(5);
        expect(next.kind).not.toBe(f.kind);
      }
      expect(fish.at(-1)?.x).toBeLessThan(wide);
    }
  });

  it("has tails that go from one side to the other, and films with all of their ways", () => {
    for (let late = 0; late < 48; late++)
      expect(wag(late).toSorted((a, b) => a - b)).toEqual([0, 1, 1, 2, 2, 3, 3, 4]);
    expect(wag(0)).not.toEqual(wag(1));
    expect(FILMS.fish.poses).toBe(FISH_KINDS * TAILS * 2);
    expect(FILMS.leader.poses).toBe(TAILS * 2 + 1);
    expect(FILMS.reef.width).toBe(REEF + 2);
  });

  it("drops food all over the water up to the speed, more for a bigger request", () => {
    const id = 1_798_440_000_123;
    expect(feast({ id, size: 0.5 }, 300)).toEqual(feast({ id, size: 0.5 }, 300));
    expect(feast({ id, size: 1 }, 300).length).toBeGreaterThan(
      feast({ id, size: 0.3 }, 300).length,
    );
    const crumbs = feast({ id, size: 1 }, 300);
    expect(crumbs.filter((c) => c.bubble).length).toBe(4);
    for (const c of crumbs) {
      expect(c.x).toBeGreaterThanOrEqual(12);
      expect(c.x).toBeLessThan(300);
    }
    expect((crumbs.at(-1)?.x ?? 0) - (crumbs[0]?.x ?? 0)).toBeGreaterThan(200);
  });
});

describe("the popcorn", () => {
  it("slopes down to its end, and is higher at more speed", () => {
    for (const energy of [0.2, 0.6, 1]) {
      expect(heapAt(-4, energy)).toBe(0);
      for (let behind = 0; behind < 40; behind += 4)
        expect(heapAt(behind + 4, energy)).toBeGreaterThan(heapAt(behind, energy) - 1);
    }
    for (const behind of [0, 20, 100, 400])
      expect(heapAt(behind, 1)).toBeGreaterThan(heapAt(behind, 0.3));
  });

  it("leaves room for what flies out of it, and there's none when nobody works", () => {
    for (let behind = 0; behind < 430; behind += 7) {
      expect(heapAt(behind, 0)).toBe(0);
      for (const energy of [0.05, 0.5, 1, 1.4]) {
        expect(heapAt(behind, energy)).toBeGreaterThanOrEqual(0);
        expect(heapAt(behind, energy)).toBeLessThan(Math.min(COLUMN_HIGH, PAN - 9));
      }
    }
  });

  it("pops out of the heap for a request, more of it for a bigger one", () => {
    const [small, big] = [0.1, 1].map((size) => pops({ id: 5, size }, 200));
    expect(big?.length).toBeGreaterThan(small?.length ?? 0);
    for (const o of [...(small ?? []), ...(big ?? [])]) {
      expect(o.behind).toBeGreaterThanOrEqual(10);
      expect(o.behind).toBeLessThanOrEqual(190);
      expect(o.high).toBeLessThan(PAN);
      expect(o.at + 2 * o.ms).toBeLessThan(1100);
    }
    expect(pops({ id: 5, size: 1 }, 200)).toEqual(big);
    expect(pops({ id: 6, size: 1 }, 200)).not.toEqual(big);
  });

  it("pops out of a short heap too", () => {
    for (const o of pops({ id: 1, size: 1 }, 4)) expect(o.behind).toBeLessThanOrEqual(30);
  });

  it("has a picture for every hop, turn and color", () => {
    for (const name of ["heap", "heap-caramel", "heap-chili"] as const)
      expect(FILMS[name].poses).toBe(2 * HOPS);
    expect(FILMS.corn.poses).toBe(3 * SPINS);
  });
});

describe("the storm", () => {
  it("has more lightning for a bigger request, one bolt after the other", () => {
    expect(lightning({ id: 3, size: 0.1 }, 300)).toHaveLength(1);
    expect(lightning({ id: 3, size: 1 }, 300)).toHaveLength(3);
    for (let id = 1; id < 40; id++) {
      const times = lightning({ id, size: 1 }, 300).map((b) => b.at);
      expect(times[0]).toBe(0);
      expect(Math.min(...times.slice(1).map((at, i) => at - (times[i] ?? 0)))).toBeGreaterThan(80);
      // The last one has gone before the request is forgotten.
      expect(Math.max(...times) + 600).toBeLessThan(2600);
    }
  });

  it("strikes where it rains, each time somewhere else and with another bolt", () => {
    for (let id = 1; id < 40; id++) {
      const bolts = lightning({ id, size: 1 }, 300);
      for (const { x, kind } of bolts) {
        expect(x).toBeGreaterThanOrEqual(14);
        expect(x).toBeLessThanOrEqual(280);
        expect(kind).toBeGreaterThanOrEqual(0);
        expect(kind).toBeLessThan(BOLTS);
      }
      expect(new Set(bolts.map((b) => b.kind)).size).toBe(bolts.length);
      expect(lightning({ id, size: 1 }, 300)).toEqual(bolts);
    }
    for (const { x } of lightning({ id: 1, size: 1 }, 2)) expect(x).toBeLessThanOrEqual(34);
  });

  it("has a picture for every nod, turn and bolt", () => {
    expect(FILMS.cow.poses).toBe(2 * NODS);
    expect(FILMS["cow-flies"].poses).toBe(TUMBLES);
    expect(FILMS.bolt.poses).toBe(BOLTS);
  });
});
