// One scale for every size in Cockpit's views, matched to Herdr's own mods:
// lists at 12.5–13px, meta text at 11, section titles at 11.5 medium dim,
// 28–30px rows, 8px corners on rows and cards.

/** Text sizes, px. */
export const TEXT = {
  /** Tick labels and light pills. */
  micro: 10.5,
  /** Secondary lines: resets, hints, cache, column heads. */
  meta: 11,
  /** Section titles, as Herdr's "Agents" header. */
  section: 11.5,
  /** Rows, labels and values. */
  body: 12.5,
  /** Window titles. */
  title: 14,
  /** The answer at the top of Claude's page, and today's CO₂. */
  hero: 26,
  /** Herdr's status bar. */
  strip: 11.8,
} as const;

/** Spacing, px; `section` is between a page's sections. */
export const SPACE = { xs: 4, sm: 6, md: 8, lg: 12, xl: 16, section: 20 } as const;

/** Corner radii, px. `window` is the inside of Herdr's own frame around the panel. */
export const RADIUS = { sm: 4, md: 6, lg: 8, window: 7 } as const;

/** Fixed sizes, px. */
export const SIZE = {
  /** Height of a page's top bar, and of the menu along the panel's bottom edge. */
  header: 44,
  menu: 40,
  /** Settings' gear at the menu's end, and the width of its place. */
  menuIcon: 16,
  menuGear: 52,
  /** Square of an icon button, and the icon in it. */
  iconButton: 26,
  icon: 15,
  /** Height of buttons and of a list row. */
  button: 26,
  row: 28,
  /** An agent row with its "now doing" line. */
  row2: 40,
  /** The speed bar's height, plain, and with a moving look. */
  tape: 10,
  band: 36,
  /** The arrow at the speed limit, under the speed bar, and under the status bar's. */
  limitArrow: { width: 10, height: 6 },
  limitArrowSmall: { width: 5, height: 3 },
  /** Padding of the panel's content. */
  pad: 16,
  /** The panel's width; its height follows what it shows. */
  panelWidth: 460,
  /** The tallest the panel gets when the screen's size isn't known. */
  panelHeight: 640,
  /** The effort dropdown, and the model one, with six versions in a row. */
  dropdownWidth: 220,
  modelsWidth: 292,
} as const;

/**
 * Lines up a smaller text with a bigger one in a row. GPUI gives each line a
 * box 1.618 × its size tall and doesn't align baselines itself: with the boxes'
 * bottoms aligned (`items_end`), Geist's baseline sits 0.454 × the size above
 * the bottom, so the smaller text needs lifting by the difference.
 */
export function baselineLift(big: number, small: number): number {
  return Math.round(0.454 * (big - small) * 10) / 10;
}

/** The small words beside a big number, or a plain one, on its baseline. */
export const HERO_LIFT = baselineLift(TEXT.hero, TEXT.meta);
export const BODY_LIFT = baselineLift(TEXT.body, TEXT.meta);
