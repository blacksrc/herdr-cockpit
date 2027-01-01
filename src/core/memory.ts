// Now and then Herdr's engine for mods, QuickJS, stops everything to clean up
// its memory. That takes 15 to 120 ms, since Herdr's own parts are in there
// too, and a drawing has only 50: when it falls into one, Herdr cuts that off
// and shows an error in its place. (src/ui/kept.ts has more about the limit.)
//
// The engine sees whether it's time whenever an object is made: it is once
// there's half as much more than after the last time. So with a big piece of
// memory in hand for a moment it comes to that early, and between two drawings.

/**
 * More than comes in from one look to the next, bytes. That's half a megabyte a
 * second, 2 with the looks in Settings, and up to 8 for a piece of a long
 * transcript. Not much more than needed, either: the engine has 256 in all.
 */
const ROOM = 16 * 1024 * 1024;

/** Has the engine clean up now, if it's about to. For a timer, which has 500 ms: not for a drawing or a click. */
export function makeRoom(): boolean {
  // A browser, for the web demo, cleans up beside the drawing.
  if ("document" in globalThis) return false;
  try {
    // The list is the object that's made, and the room is taken by then.
    return [new ArrayBuffer(ROOM)].length > 0;
  } catch {
    return false; // There isn't that much left.
  }
}
