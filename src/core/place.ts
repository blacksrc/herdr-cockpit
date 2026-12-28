// Sizing and placing the panel. At the side it's a column of the layout, as
// tall as that is. Herdr makes a dialog or a window as tall as what's in it,
// and keeps a window's top edge where it opened. The panel's bottom edge, with
// the menu on it, is the one that should stay in place, so a page is measured
// first and then opened where its height puts it.

/** The column at the side, logical px: how far its edge can be dragged, and as wide as a window at first. */
export const SIDE = { min: 368, max: 640, first: 460 } as const;
/** On a small screen it starts narrower: the terminals need the room more. */
const SIDE_SHARE = 0.28;

/** How wide the column at the side opens the first time, in a Herdr window this wide. */
export function sideWidth(windowWidth: number): number {
  return Math.round(Math.max(SIDE.min, Math.min(SIDE.first, windowWidth * SIDE_SHARE)));
}

/** Agent rows the panel shows; with more, the list scrolls. */
export const MAX_ROWS = 6;

/** A window's top left corner, window px. */
export interface Corner {
  x: number;
  y: number;
}

/** Where the panel was dragged to, window px: its left edge, and the bottom edge it keeps. */
export interface Spot {
  x: number;
  bottom: number;
}

/** Gaps between the panel and the edges of Herdr's window, logical px. */
export interface Margins {
  top: number;
  right: number;
  bottom: number;
}

/** A `Corner` from a window's props, or null. */
export function cornerFrom(v: unknown): Corner | null {
  if (typeof v !== "object" || v === null) return null;
  const { x, y } = v as { x?: unknown; y?: unknown };
  return typeof x === "number" && typeof y === "number" ? { x, y } : null;
}

/**
 * Where a panel of this size (logical px) puts its top left corner in a Herdr
 * window of `room` (window px): in the bottom right corner, less the margins,
 * or with its bottom edge where it was dragged to. Its top never leaves the window.
 */
export function windowCorner(
  size: { width: number; height: number },
  room: { width: number; height: number },
  zoom: number,
  margins: Margins,
  spot: Spot | null,
): Corner {
  const height = size.height * zoom;
  if (spot !== null) return { x: spot.x, y: Math.max(0, Math.round(spot.bottom - height)) };
  return {
    x: Math.max(margins.top, Math.round(room.width - (size.width + margins.right) * zoom)),
    y: Math.max(margins.top, Math.round(room.height - margins.bottom * zoom - height)),
  };
}

/** The least the panel is drawn at, however low Herdr's window is. */
const LEAST = 160;
/** Herdr cuts off a dialog, its frame included, at this much of the window's height. */
const DIALOG_SHARE = 0.85;

/** The tallest the panel can be between the margins above and below it, logical px. */
export function roomFor(
  windowHeight: number,
  zoom: number,
  margins: Omit<Margins, "right">,
): number {
  return Math.max(LEAST, Math.floor(windowHeight / zoom - margins.bottom - margins.top));
}

/** The tallest it can be in a dialog, inside a frame of `frame` on each side, logical px. */
export function dialogRoom(windowHeight: number, zoom: number, frame: number): number {
  return Math.max(LEAST, Math.floor((windowHeight * DIALOG_SHARE) / zoom - 2 * frame));
}
