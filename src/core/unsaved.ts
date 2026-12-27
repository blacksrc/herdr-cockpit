// Changes on their way to a file. The copy of the view that starts a save may
// close before it's done (the panel's window opens again when its height
// changes), and a closing copy's calls never settle. So a change waits here
// until it's written, whichever copy gets it done.

/** Failed or cut-short saves in a row before it waits for the next change. */
const MAX_TRIES = 5;

export class Unsaved<T extends object> {
  private waiting: Partial<T> = {};
  private writing = false;
  private tries = 0;

  /** Keeps a change until it's written; a newer value for the same thing wins. */
  add(change: Partial<T>): void {
    this.waiting = { ...this.waiting, ...change };
    this.tries = 0;
  }

  /**
   * What to write now, or null: nothing waits, a save is under way, or saving
   * keeps failing. After it, call `ended` however the save stops.
   */
  take(): Partial<T> | null {
    if (this.writing || this.tries >= MAX_TRIES) return null;
    if (Object.keys(this.waiting).length === 0) return null;
    this.writing = true;
    this.tries++;
    return this.waiting;
  }

  /** `change` is in the file. What came in while it was written still waits. */
  written(change: Partial<T>): void {
    if (this.waiting === change) this.waiting = {};
  }

  /** The save stopped: done, failed, or cut short by its copy closing. */
  ended(): void {
    this.writing = false;
  }
}
