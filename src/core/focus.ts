// Where the keyboard goes in the panel: Tab from one control to the next, the
// arrows through a group of them, and on to another one when the control it's
// on goes away. Herdr's side of it, and the ring, are in ui/keyboard.ts.

/** A control the keyboard can go to. */
export interface Stop {
  id: string;
  /** Controls that belong together, as a setting's choices do: one stop for Tab, and the arrows go through them. */
  group?: string;
  /** How many of its group are in a row, for up and down. */
  across?: number;
  /** Where the keyboard comes in: the picked one of its group, or of a dropdown. */
  door?: boolean;
  /** The way back to the page before. */
  back?: boolean;
}

const ARROWS = { left: -1, up: -1, right: 1, down: 1 } as const;
export type Arrow = keyof typeof ARROWS;
export const isArrow = (key: string): key is Arrow => Object.hasOwn(ARROWS, key);

/** Where Tab (1) or Shift-Tab (-1) goes from `at`, round in a circle; null when there's nowhere. */
export function tabFrom(stops: readonly Stop[], at: string | null, by: 1 | -1): string | null {
  // A group is one stop: where the keyboard is in it, else its door, else its first.
  const ways = new Map<string, Stop>();
  for (const stop of stops) {
    if (stop.group === undefined) continue;
    const way = ways.get(stop.group);
    if (way === undefined || stop.id === at || (stop.door && way.id !== at))
      ways.set(stop.group, stop);
  }
  const tabs = stops.filter((s) => s.group === undefined || ways.get(s.group) === s);
  if (tabs.length === 0) return null;
  const from = tabs.findIndex((s) => s.id === at);
  const to = from < 0 && by < 0 ? -1 : from + by;
  return tabs.at(to % tabs.length)?.id ?? null;
}

/** Where an arrow goes from `at`: through its group, or to the next control, as Tab does. */
export function arrowFrom(stops: readonly Stop[], at: string | null, arrow: Arrow): string | null {
  const by = ARROWS[arrow];
  const me = stops.find((s) => s.id === at);
  const group = stops.filter((s) => s.group !== undefined && s.group === me?.group);
  if (me === undefined || group.length < 2) return tabFrom(stops, at, by);
  const from = group.indexOf(me);
  const { across } = me;
  if (across === undefined || arrow === "left" || arrow === "right")
    return group.at((from + by) % group.length)?.id ?? null;
  // Up and down stay in the group. Its last row may be a short one.
  const row = (i: number): number => Math.floor(i / across);
  if (arrow === "up") return group[from - across]?.id ?? me.id;
  return row(from) === row(group.length - 1)
    ? me.id
    : (group[Math.min(from + across, group.length - 1)]?.id ?? me.id);
}

/** Where the keyboard is, and what it was on before that isn't there now, the latest last. */
export interface Place {
  at: string;
  trail: readonly string[];
}

/**
 * Where the keyboard goes when the panel shows other controls: `before` were
 * the last ones, `now` are these. It stays where it is if that's still there,
 * and while there are none at all.
 */
export function settle(before: readonly Stop[], now: readonly Stop[], place: Place): Place {
  const { at, trail } = place;
  const shown = new Set(now.map((s) => s.id));
  const rest = trail.filter((id) => !shown.has(id));
  if (shown.has(at)) return { at, trail: rest };
  // A dropdown closed, or the page it went to: back to what opened that.
  const opener = trail.findLast((id) => shown.has(id));
  if (opener !== undefined) return { at: opener, trail: rest };
  // It opened a page with a way back.
  const back = now.find((s) => s.back && !before.some((b) => b.id === s.id));
  if (back !== undefined) return { at: back.id, trail: [...trail, at] };
  // Only it is gone: on to the next one, or the one before. Another group is entered at its door.
  const was = before.findIndex((s) => s.id === at);
  const others = was < 0 ? [] : [...before.slice(was + 1), ...before.slice(0, was).toReversed()];
  const near = others.find((s) => shown.has(s.id));
  if (near !== undefined) {
    const { id, group } = near;
    const own = group === undefined || group === before[was]?.group;
    const way = own ? undefined : now.find((s) => s.group === group && s.door);
    return { at: way?.id ?? id, trail };
  }
  // It opened something with controls of its own.
  const door = now.find((s) => s.door) ?? now[0];
  return door === undefined ? place : { at: door.id, trail: [...trail, at] };
}
