import { describe, expect, it } from "vitest";
import { FILMS } from "../src/core/films.ts";
import { EVENINGS, firework, HOUSES, PANE, panesOf, street } from "../src/core/looks.ts";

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
