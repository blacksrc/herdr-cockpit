// Where a bar's parts go, in whole pixels. Herdr clips a bar's contents to a
// rectangle, not to its rounded ends, so each part keeps itself inside them:
// a fill is a pill of its own, and a mark stays on the straight middle.

function unit(fraction: number): number {
  return Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0;
}

/**
 * The fill's width: nothing at zero, and otherwise never narrower than the bar
 * is tall, so a sliver of 1% still has round ends instead of a square chip.
 */
export function fillWidth(width: number, height: number, fraction: number): number {
  const f = unit(fraction);
  if (f === 0 || width <= 0) return 0;
  return Math.min(width, Math.max(Math.min(height, width), Math.round(width * f)));
}

/** The left edge of a `size`-wide mark whose middle is at `fraction` along the bar, kept within the bar's ends. */
export function markLeft(width: number, size: number, fraction: number): number {
  return Math.max(0, Math.min(width - size, Math.round(width * unit(fraction) - size / 2)));
}
