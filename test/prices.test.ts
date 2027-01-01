import { describe, expect, it } from "vitest";
import { PER_DOLLAR, priceOf, usePrice, writePrice } from "../src/core/prices.ts";

const MILLION = 1_000_000;
const dollars = (price: number) => price / PER_DOLLAR;

describe("prices", () => {
  it.each([
    ["claude-opus-5-6", 4, 0.2],
    ["claude-opus-4-8", 5, 0.5],
    ["claude-sonnet-5-5", 2, 0.1],
    ["claude-haiku-5-5", 0.1, 0.01],
    ["claude-fable-5-2", 8, 0.2],
    // One Cockpit doesn't know counts as the newest Opus.
    ["something-new", 4, 0.2],
    [null, 4, 0.2],
  ])("knows what a million tokens of %s cost", (model, fresh, again) => {
    const p = priceOf(model);
    expect(dollars(p.fresh * MILLION)).toBeCloseTo(fresh);
    expect(dollars(p.again * MILLION)).toBeCloseTo(again);
  });

  it("asks more for what the cache keeps, and twice as much as for new tokens for an hour of it", () => {
    expect(dollars(writePrice("claude-opus-5-6", MILLION, 0))).toBeCloseTo(5);
    expect(dollars(writePrice("claude-opus-5-6", MILLION, MILLION))).toBeCloseTo(8);
  });

  it("adds up a message", () => {
    const e = { input: MILLION, cacheCreate: MILLION, cacheRead: MILLION, output: MILLION };
    expect(dollars(usePrice("claude-opus-5-6", e, MILLION))).toBeCloseTo(4 + 8 + 0.2 + 20);
  });
});
