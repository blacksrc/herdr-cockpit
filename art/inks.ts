import type { Ink } from "./pen.ts";

// The colors that more than one drawing has. What's to follow the theme is
// drawn as a part of one color instead.
export const WHITE: Ink = "#ffffff";
export const NIGHT: Ink = "#181d24";
export const PALE: Ink = "#e9f0fa";
export const PINK: Ink = "#f4a0b2";
export const SUN: Ink = "#ffe8aa";
export const FIRE = {
  red: "#f0705f",
  orange: "#f6a654",
  yellow: "#ffe696",
  deep: "#b83226",
} as const;
