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

/**
 * The left edge of a `line`-wide mark at `fraction` along the bar, kept off the
 * rounded ends (a radius of half the height) so it never pokes out past them.
 */
export function markLeft(width: number, height: number, fraction: number, line = 2): number {
  const r = height / 2;
  const at = Math.round(width * unit(fraction) - line / 2);
  const lo = Math.ceil(r - line / 2);
  const hi = Math.floor(width - r - line / 2);
  return hi < lo ? Math.round((width - line) / 2) : Math.min(hi, Math.max(lo, at));
}
