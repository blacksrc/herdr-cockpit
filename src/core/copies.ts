// Which copies of the view are running. Cockpit shows in more than one place
// (the status bar, the column at the side, a window), and one of its copies
// does the reading for all of them. Herdr closes a copy that goes away, and
// that hands its work on. But when files change again while a reload is under
// way (an update moves several in), Herdr replaces the copies it just started
// without closing them: their timers and calls simply stop. So every copy says
// each second that it's there, and one that stays silent while another says so
// a few times is gone.

/** Another copy has ticked this often since it last did: it has stopped. */
const SILENT_TICKS = 3;

export class Copies<T extends object> {
  /** For each copy, how often each other one has ticked since it last did. */
  private readonly silent = new Map<T, Map<T, number>>();

  /**
   * `copy` is running, as it says every second. Returns the copies that have
   * stopped, once each. Counted in ticks, not in time: after the computer
   * slept, or while Herdr was busy, they're all late together.
   */
  tick(copy: T): T[] {
    this.silent.set(copy, new Map());
    const gone: T[] = [];
    for (const [other, since] of this.silent) {
      if (other === copy) continue;
      const ticks = (since.get(copy) ?? 0) + 1;
      since.set(copy, ticks);
      if (ticks >= SILENT_TICKS) gone.push(other);
    }
    for (const other of gone) this.silent.delete(other);
    return gone;
  }

  /** `copy` has closed. */
  leave(copy: T): void {
    this.silent.delete(copy);
  }
}
