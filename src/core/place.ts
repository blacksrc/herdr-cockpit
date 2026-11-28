// Sizing and placing the panel. Herdr makes a dialog or a window as tall as
// what's in it, and keeps a window's top edge where it opened. The panel opens
// just above the status bar, so whoever opens it works out first how tall it
// will be: from its last measured height, give or take the agents since.

/** Agent rows the panel shows; with more, the list scrolls. */
export const MAX_ROWS = 6;

/** Rows' worth of height the agent list takes: the "no agent" line is one row tall. */
export function rowSlots(agents: number): number {
  return agents <= 0 ? 1 : Math.min(agents, MAX_ROWS);
}

/** The panel's main page as last measured. */
export interface PanelFit {
  /** Its height, logical px. */
  height: number;
  /** The agent list's row slots at the time (0 with the list switched off). */
  rows: number;
}

/**
 * How tall the main page will be with `rows` row slots: its last measured
 * height, give or take the rows that came or went since, or `base` plus the
 * rows before it was ever measured.
 */
export function expectedHeight(
  fit: PanelFit | null,
  rows: number,
  rowPx: number,
  base: number,
): number {
  return fit ? fit.height + (rows - fit.rows) * rowPx : base + rows * rowPx;
}

/**
 * Where a window `height` tall (logical px) puts its top edge, in window px,
 * to end `bottom` above the bottom of Herdr's window; never above `margin`.
 */
export function topFor(
  viewportHeight: number,
  height: number,
  zoom: number,
  bottom: number,
  margin: number,
): number {
  return Math.max(margin, Math.round(viewportHeight - (height + bottom) * zoom));
}

/** The tallest the panel can be between `margin` at the top and `bottom`, logical px. */
export function roomFor(
  viewportHeight: number,
  zoom: number,
  bottom: number,
  margin: number,
): number {
  return Math.max(160, Math.floor(viewportHeight / zoom - bottom - margin));
}
