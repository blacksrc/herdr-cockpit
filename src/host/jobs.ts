// Background work a copy of the view starts, made safe to cut short. A copy
// that closes (a layout switch closes them all) cancels its pending calls,
// even a detached task's: their promises never settle, so a job can stop
// half-way and its `finally` never run. A busy mark would then stay set and
// that work never run again. So a job's `end` runs exactly once: when it
// finishes or fails, or when its copy closes first.

import type { AsyncContext, Context } from "gpui-kit";

interface Job {
  readonly owner: object;
  readonly end: () => void;
  ended: boolean;
}

export class Jobs {
  private readonly running = new Set<Job>();

  get size(): number {
    return this.running.size;
  }

  /** Runs `body` for `owner` (the copy whose `cx` this is); `end` follows it, however it stops. */
  run(
    owner: object,
    cx: Context,
    body: (cx: AsyncContext) => Promise<void>,
    end: () => void = () => {},
  ): void {
    const job: Job = { owner, end, ended: false };
    this.running.add(job);
    cx.spawn(async (cx) => {
      try {
        await body(cx);
      } catch (e) {
        console.log(`cockpit: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        this.finish(job);
      }
    });
  }

  /** The copy `owner` closed: its jobs are over, finished or not. */
  release(owner: object): void {
    // Deleting from a Set while iterating it is safe.
    for (const job of this.running) if (job.owner === owner) this.finish(job);
  }

  private finish(job: Job): void {
    this.running.delete(job);
    if (job.ended) return;
    job.ended = true;
    job.end();
  }
}
