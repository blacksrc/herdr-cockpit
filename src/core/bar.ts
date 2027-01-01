// What shows in the status bar: three ready sizes, and the person's own.

import { type CockpitConfig, getAt } from "./config.ts";

export type BarSize = "small" | "normal" | "everything";
/** What each setting of the bar is set to, by its path. */
export type BarSet = Record<string, boolean>;

const SMALL = ["strip.speed", "strip.fiveHour", "strip.range", "strip.lights"];
const NORMAL = [...SMALL, "strip.sevenDay", "strip.context", "dates.dot"];
/** All but the internet: looking after that sends requests, so it's only ever turned on by itself. */
const EVERYTHING = [...NORMAL, "strip.glide", "strip.resetTimes", "co2.strip"];

const SIZES: Record<BarSize, readonly string[]> = {
  small: SMALL,
  normal: NORMAL,
  everything: EVERYTHING,
};

export const BAR_SIZES: ReadonlyArray<{ value: BarSize; label: string }> = [
  { value: "small", label: "Small" },
  { value: "normal", label: "Normal" },
  { value: "everything", label: "Everything" },
];

/** The settings a size sets. The smart strip shows one thing, whatever is on: it goes off. */
export function barOf(size: BarSize): BarSet {
  const on = new Set(SIZES[size]);
  return {
    ...Object.fromEntries(EVERYTHING.map((path) => [path, on.has(path)])),
    "strip.smart": false,
  };
}

const PATHS = Object.keys(barOf("everything"));

/** The bar as it's set now. */
export function barNow(config: CockpitConfig): BarSet {
  return Object.fromEntries(PATHS.map((path) => [path, getAt(config, path) === true]));
}

/** Which size that is; null when it's the person's own. */
export function sizeOf(bar: BarSet): BarSize | null {
  const found = BAR_SIZES.find(({ value }) => {
    const size = barOf(value);
    return PATHS.every((path) => size[path] === bar[path]);
  });
  return found?.value ?? null;
}

/** One that was kept, from ui.json: only what's a setting of the bar today, and nothing if one is missing. */
export function keptBar(v: unknown): BarSet | null {
  const kept = PATHS.map((path) => [path, field(v, path)] as const);
  return kept.every((e): e is [string, boolean] => typeof e[1] === "boolean")
    ? Object.fromEntries(kept)
    : null;
}

function field(v: unknown, key: string): unknown {
  return typeof v === "object" && v !== null
    ? Object.getOwnPropertyDescriptor(v, key)?.value
    : null;
}
