// Colors come from Herdr's theme every render, so Cockpit follows light, dark
// and any theme file. Green, amber and red are the theme's own: ansi green,
// "working" amber and "blocked" red.

import type { Color } from "gpui-kit";
import { theme } from "herdr";
import type { Level } from "../core/model.ts";

export interface Palette {
  background: Color;
  chrome: Color;
  popover: Color;
  raised: Color;
  hover: Color;
  selected: Color;
  border: Color;
  input: Color;
  foreground: Color;
  muted: Color;
  dim: Color;
  accent: Color;
  accentForeground: Color;
  solid: Color;
  solidForeground: Color;
  ok: Color;
  warn: Color;
  crit: Color;
  working: Color;
  done: Color;
  idle: Color;
  /** How long bars glide to a new value, ms; 0 jumps. From the "Bar animation" setting. */
  glide: number;
}

function isColor(v: unknown): v is Color {
  return typeof v === "string" && v.startsWith("#");
}

/** How light a #rrggbb color is, 0–1, to tell a light theme from a dark one. */
function lightness(c: Color): number {
  const n = Number.parseInt(c.slice(1, 7), 16);
  if (!Number.isFinite(n)) return 0;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** Can `text` be read on `ground`? */
export function readable(ground: Color, text: Color): boolean {
  return Math.abs(lightness(ground) - lightness(text)) > 0.4;
}

/**
 * Okabe and Ito's color-blind-safe blue, orange and vermillion, in place of
 * green, amber and red; darker on a light background so they stay readable.
 */
const COLOR_BLIND = {
  dark: { ok: "#56b4e9", warn: "#e69f00", crit: "#ff7a45" },
  light: { ok: "#0072b2", warn: "#b86e00", crit: "#d55e00" },
} as const;

export function palette(glide = 600, colorBlind = false): Palette {
  const t = theme();
  const pick = (key: string, fallback: Color): Color => {
    const v = t[key];
    return isColor(v) ? v : fallback;
  };
  const base = paletteFrom(pick, glide);
  if (!colorBlind) return base;
  const set = isLight(base) ? COLOR_BLIND.light : COLOR_BLIND.dark;
  return { ...base, ok: set.ok, warn: set.warn, crit: set.crit };
}

/** Is this a light theme? */
export const isLight = (p: Palette): boolean => lightness(p.background) > 0.5;

function paletteFrom(pick: (key: string, fallback: Color) => Color, glide: number): Palette {
  return {
    background: pick("background", "#17191d"),
    chrome: pick("chrome", "#101114"),
    popover: pick("popover", "#1d1f23"),
    raised: pick("raised", "#2c2e31"),
    hover: pick("hover", "#ffffff10"),
    selected: pick("selected", "#ffffff18"),
    border: pick("border", "#ffffff18"),
    input: pick("input", "#ffffff24"),
    foreground: pick("foreground", "#eeeeef"),
    muted: pick("muted", "#98999b"),
    dim: pick("dim", "#696a6d"),
    accent: pick("accent", "#96b2d7"),
    accentForeground: pick("accent_foreground", "#101114"),
    solid: pick("solid", "#eeeeef"),
    solidForeground: pick("solid_foreground", "#101114"),
    ok: pick("ansi2", "#a6bd91"),
    warn: pick("working", "#e5c07b"),
    crit: pick("blocked", "#f0705f"),
    working: pick("working", "#e5c07b"),
    done: pick("done", "#76a8ff"),
    idle: pick("idle", "#696a6d"),
    glide,
  };
}

export function levelColor(p: Palette, level: Level): Color {
  switch (level) {
    case "ok":
      return p.ok;
    case "warn":
      return p.warn;
    case "crit":
      return p.crit;
    default:
      return p.dim;
  }
}

/** A #rrggbb color's red, green and blue. */
function channels(c: Color): number[] {
  return [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16));
}

/** The color `t` of the way from `a` to `b`, 0–1. */
export function mix(a: Color, b: Color, t: number): Color {
  const to = channels(b);
  const mixed = channels(a).map((v, i) => Math.round(v + ((to[i] ?? v) - v) * t));
  return mixed.every((v) => v >= 0)
    ? `#${mixed.map((v) => v.toString(16).padStart(2, "0")).join("")}`
    : a;
}

/** What a see-through #rrggbbaa color looks like on `behind`; another color as it is. */
export function over(behind: Color, c: Color): Color {
  return c.length === 9 ? mix(behind, c, Number.parseInt(c.slice(7), 16) / 255) : c;
}

/** A #rrggbb color with an alpha byte added, e.g. alpha(c, "26") for a tint. */
export function alpha(c: Color, aa: string): Color {
  return c.length === 7 ? `${c}${aa}` : c;
}

/** Herdr ships Geist Mono, so readouts keep their digits in place as they change. */
export const MONO = "Geist Mono";
