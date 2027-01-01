// What tokens cost on Claude's API (Anthropic's price list, December 2026).
//
// Tokens aren't alike: one read again from the cache costs a twentieth of a new
// one, one of the answer five times as much, and a big model's more than a
// small one's. The logbook weighs use this way, and so does the price of a
// break: the limits of a plan go about as fast as this does.

import { byVersion, modelKey, modelVersion, type ModelKey } from "./catalog.ts";
import type { TokenCounts } from "./transcript.ts";

/**
 * From a version on: dollars per million new tokens, and the part of that for
 * one read again from the cache.
 */
const PRICES: Readonly<Record<ModelKey, ReadonlyArray<readonly [string, number, number]>>> = {
  fable: [
    ["5.2", 8, 0.025],
    ["5.1", 10, 0.025],
    ["0", 10, 0.1],
  ],
  opus: [
    ["5.5", 4, 0.05],
    ["4.5", 5, 0.1],
    ["0", 15, 0.1],
  ],
  sonnet: [
    ["5.5", 2, 0.05],
    ["5", 2, 0.1],
    ["0", 3, 0.1],
  ],
  haiku: [
    ["5.5", 0.1, 0.1],
    ["0", 1, 0.1],
  ],
};
/** Prices here are in thousandths of a dollar. */
export const PER_DOLLAR = 1000;
/** Against a new token: one of the answer, and one written to the cache for 5 minutes or for an hour. */
const OUTPUT = 5;
const WRITE = 1.25;
const WRITE_HOUR = 2;

/** What a new token of this model costs, and what one read again does. */
export function priceOf(model: string | null): { fresh: number; again: number } {
  const key = modelKey(model);
  // A model Cockpit doesn't know counts as the newest Opus.
  const version = key === null ? "99" : (modelVersion(model) ?? "0");
  const [, fresh = 4, part = 0.05] =
    PRICES[key ?? "opus"].find(([from]) => byVersion(version, from) <= 0) ?? [];
  return { fresh: fresh / PER_DOLLAR, again: (fresh * part) / PER_DOLLAR };
}

/** What writing tokens to the cache costs, `hour` of them for an hour. */
export function writePrice(model: string | null, tokens: number, hour: number): number {
  return ((tokens - hour) * WRITE + hour * WRITE_HOUR) * priceOf(model).fresh;
}

/** What a message costs, `cacheHour` of its cache writes kept for an hour. */
export function usePrice(model: string | null, e: TokenCounts, cacheHour: number): number {
  const { fresh, again } = priceOf(model);
  return (
    (e.input + e.output * OUTPUT) * fresh +
    writePrice(model, e.cacheCreate, cacheHour) +
    e.cacheRead * again
  );
}
