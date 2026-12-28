// Which strip items fit a block of a given width. Warnings outrank context and
// the 7-day gauge; an extra goes first, then reset times before any other whole
// item, and an item dropped comes back if a later drop left it room.

export interface Sized {
  /** Lower stays longer when space runs out. */
  priority: number;
  width: number;
  /** What it can shrink to, cutting its text short, before it's dropped. */
  minWidth?: number;
  /** Shown only while everything fits: it goes before even a reset time does. */
  extra?: boolean;
}

export interface FitOptions {
  gap: number;
  padding: number;
}

export function totalWidth(items: readonly Sized[], o: FitOptions): number {
  return (
    items.reduce((w, i) => w + i.width, 0) + o.gap * Math.max(0, items.length - 1) + o.padding * 2
  );
}

/**
 * The items that fit in `available`, dropping the highest priority numbers
 * first; at least one stays. One with a `minWidth` shrinks to it before it's
 * dropped (`overflow` then says by how much the shown items are too wide).
 * Then the dropped ones come back, most important first, if they fit after
 * all: dropping a wide item (the dates dot) can leave room for a narrower one
 * dropped before it (the 7-day gauge).
 */
export function fitByPriority<T extends Sized>(
  items: readonly T[],
  available: number,
  o: FitOptions,
): T[] {
  if (available <= 0) return [...items];
  let shown = [...items];
  const order = items.toSorted((a, b) => b.priority - a.priority);
  const shrunk = new Set<T>();
  const least = (list: readonly T[]) =>
    totalWidth(
      list.map((i) => (shrunk.has(i) ? { ...i, width: i.minWidth ?? i.width } : i)),
      o,
    );
  const dropped: T[] = [];
  while (shown.length > 1 && least(shown) > available) {
    const next = order[0];
    if (next === undefined) break;
    if (next.minWidth !== undefined && next.minWidth < next.width && !shrunk.has(next)) {
      shrunk.add(next);
      continue;
    }
    order.shift();
    dropped.unshift(next);
    shown = shown.filter((i) => i !== next);
  }
  for (const back of dropped) {
    const tried = items.filter((i) => i === back || shown.includes(i));
    if (least(tried) <= available) shown = tried;
  }
  return shown;
}

/** How much wider than `available` the items are: what one that shrinks has to give. */
export function overflow(items: readonly Sized[], available: number, o: FitOptions): number {
  return available <= 0 ? 0 : Math.max(0, totalWidth(items, o) - available);
}

/** All but the extras; those too when there's nothing else. */
function withoutExtras<T extends Sized>(items: readonly T[]): T[] {
  const rest = items.filter((i) => i.extra !== true);
  return rest.length > 0 ? rest : [...items];
}

/**
 * Tries the full layout, then the one without its extras, then the compact one
 * (no reset times either), then drops items.
 */
export function fitStrip<T extends Sized>(
  full: readonly T[],
  compact: readonly T[],
  available: number,
  o: FitOptions,
): T[] {
  if (available <= 0 || totalWidth(full, o) <= available) return [...full];
  for (const list of [withoutExtras(full), withoutExtras(compact)])
    if (totalWidth(list, o) <= available) return list;
  return fitByPriority(withoutExtras(compact), available, o);
}

/** About how wide a row of choices is in Settings: labels at 11.5px, padding and gaps. */
export function choicesWidth(labels: readonly string[]): number {
  return labels.reduce((w, l) => w + l.length * 6.4 + 20, 4);
}

/** Beside the choices, a hint that's longer than this wraps. */
const HINT_WIDTH = 240;

/**
 * Whether a row of choices goes under its label in Settings: beside it, the
 * label would get less room than it needs, or a hint would wrap into a column
 * of short lines.
 */
export function stackChoices(
  label: string,
  hint: string | undefined,
  labels: readonly string[],
  available: number,
): boolean {
  const room = available - choicesWidth(labels) - 12;
  return room < Math.max(label.length * 7, Math.min(HINT_WIDTH, (hint ?? "").length * 6));
}

/** Cut shorter than this, a note at the end of a row says nothing any more. */
const NOTE_MIN = 48;

/** Whether a note is worth showing in `room`: all of it fits, or enough of its beginning. */
export function noteFits(text: string, room: number): boolean {
  return room >= Math.min(NOTE_MIN, text.length * 6);
}

export interface StripItem extends Sized {
  key: string;
  /** A light that repeats a gauge (CTX and "ctx 82%"): shown only when that gauge isn't. */
  repeats?: string;
}

/**
 * fitStrip, minding lights that repeat a gauge: fit without them first, so
 * they take no room while their gauge shows; only if a gauge has to go does
 * its light come back in its place.
 */
export function fitWithRepeats<T extends StripItem>(
  full: readonly T[],
  compact: readonly T[],
  available: number,
  o: FitOptions,
): T[] {
  const plain = (list: readonly T[]) => list.filter((i) => i.repeats === undefined);
  const first = fitStrip(plain(full), plain(compact), available, o);
  const shown = new Set(first.map((i) => i.key));
  const missing = full.some((i) => i.repeats !== undefined && !shown.has(i.repeats));
  if (!missing) return first;
  const second = fitStrip(full, compact, available, o);
  const keys = new Set(second.map((i) => i.key));
  return second.filter((i) => i.repeats === undefined || !keys.has(i.repeats));
}
