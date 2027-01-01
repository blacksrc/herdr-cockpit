// The speed tape's numbers: tokens per minute over a sliding window, and a
// round scale end that fits both the speed and the speed limit.

import type { CountMode } from "./config.ts";
import { niceCeil } from "./format.ts";
import type { FinishedRequest } from "./scenes.ts";
import { countTokens, type TokenCounts } from "./transcript.ts";

/** A set that forgets its oldest entries past `max`: message ids already counted. */
export class BoundedSet<T> {
  private readonly items = new Set<T>();
  private readonly order: T[] = [];
  private head = 0;

  constructor(private readonly max: number) {}

  has(v: T): boolean {
    return this.items.has(v);
  }

  /** Adds `v`; false when it was already there. */
  add(v: T): boolean {
    if (this.items.has(v)) return false;
    this.items.add(v);
    this.order.push(v);
    while (this.items.size > this.max) {
      const old = this.order[this.head++];
      if (old !== undefined) this.items.delete(old);
    }
    if (this.head > 4096 && this.head * 2 > this.order.length) {
      this.order.splice(0, this.head);
      this.head = 0;
    }
    return true;
  }

  get size(): number {
    return this.items.size;
  }
}

export interface MeterEvent extends TokenCounts {
  /** Milliseconds since the epoch. */
  t: number;
  /** What it costs (see prices.ts). */
  price: number;
}

/** Token events in time order, kept for `keepMs`. */
export class SpeedMeter {
  private events: MeterEvent[] = [];

  constructor(private readonly keepMs: number) {}

  add(e: MeterEvent): void {
    let i = this.events.length;
    while (i > 0 && (this.events[i - 1]?.t ?? 0) > e.t) i--;
    this.events.splice(i, 0, e);
  }

  prune(nowMs: number): void {
    const cutoff = nowMs - this.keepMs;
    let i = 0;
    while (i < this.events.length && (this.events[i]?.t ?? 0) < cutoff) i++;
    if (i > 0) this.events.splice(0, i);
  }

  /** Tokens in (fromMs, toMs]. */
  sum(fromMs: number, toMs: number, mode: CountMode): number {
    let total = 0;
    for (const e of this.events) {
      if (e.t > fromMs && e.t <= toMs) total += countTokens(e, mode);
    }
    return total;
  }

  /** The same by kind of token, for whichever way they're counted. */
  counts(fromMs: number, toMs: number): TokenCounts {
    const total: TokenCounts = { input: 0, cacheCreate: 0, cacheRead: 0, output: 0 };
    for (const e of this.events) {
      if (e.t <= fromMs || e.t > toMs) continue;
      total.input += e.input;
      total.cacheCreate += e.cacheCreate;
      total.cacheRead += e.cacheRead;
      total.output += e.output;
    }
    return total;
  }

  /** What they cost, in (fromMs, toMs]. */
  price(fromMs: number, toMs: number): number {
    let total = 0;
    for (const e of this.events) if (e.t > fromMs && e.t <= toMs) total += e.price;
    return total;
  }

  /** The requests that finished within the last `spanMs`, oldest first; those that count for nothing left out. */
  recent(nowMs: number, spanMs: number, mode: CountMode): FinishedRequest[] {
    const out: FinishedRequest[] = [];
    for (let i = this.events.length - 1; i >= 0; i--) {
      const e = this.events[i];
      if (e === undefined || e.t <= nowMs - spanMs) break;
      const tokens = countTokens(e, mode);
      if (e.t <= nowMs && tokens > 0) out.push({ t: e.t, tokens });
    }
    return out.toReversed();
  }

  perMinute(nowMs: number, windowMs: number, mode: CountMode): number {
    if (windowMs <= 0) return 0;
    return this.sum(nowMs - windowMs, nowMs, mode) / (windowMs / 60_000);
  }

  /**
   * The highest per-minute speed in any `windowMs` window ending at an event
   * within the last `spanMs`. One pass: the events are in time order, so the
   * window slides along them.
   */
  peak(nowMs: number, windowMs: number, spanMs: number, mode: CountMode): number {
    if (windowMs <= 0) return 0;
    const ev = this.events;
    let best = 0;
    let sum = 0;
    let first = 0;
    for (const e of ev) {
      if (e.t > nowMs) break;
      sum += countTokens(e, mode);
      for (let old = ev[first]; old !== undefined && old.t <= e.t - windowMs; old = ev[first]) {
        sum -= countTokens(old, mode);
        first++;
      }
      if (e.t > nowMs - spanMs) best = Math.max(best, sum);
    }
    return best / (windowMs / 60_000);
  }

  /**
   * Tokens added up from `fromMs`, at `steps` + 1 evenly spaced moments up to
   * `toMs`: the shape of use over a stretch of time, for a chart.
   */
  cumulative(
    fromMs: number,
    toMs: number,
    steps: number,
    mode: CountMode,
  ): Array<{ t: number; tokens: number }> {
    if (steps <= 0 || toMs <= fromMs) return [];
    const out: Array<{ t: number; tokens: number }> = [];
    let total = 0;
    let i = 0;
    const ev = this.events;
    while (i < ev.length && (ev[i]?.t ?? 0) <= fromMs) i++;
    for (let k = 0; k <= steps; k++) {
      const at = fromMs + ((toMs - fromMs) * k) / steps;
      for (let e = ev[i]; e !== undefined && e.t <= at; e = ev[i]) {
        total += countTokens(e, mode);
        i++;
      }
      out.push({ t: at / 1000, tokens: total });
    }
    return out;
  }

  get size(): number {
    return this.events.length;
  }
}

/** The tape's scale end: a round number with headroom above the speed and the limit. */
export function tapeScale(peak: number, limit: number | null, fixed: number | null): number {
  if (fixed !== null) return fixed;
  return niceCeil(Math.max(1000, peak * 1.15, (limit ?? 0) * 1.25));
}

function isNiceStep(step: number): boolean {
  if (!Number.isFinite(step) || step <= 0) return false;
  const m = step / 10 ** Math.floor(Math.log10(step));
  return [1, 2, 2.5, 5, 10].some((n) => Math.abs(m - n) < 1e-9);
}

/**
 * Where the tape's labels go: 5 or 4 equal steps, whichever makes every label
 * a round number (25k: 0, 5k … 25k, not 6.3k and 18.8k).
 */
export function scaleTicks(scaleMax: number): number[] {
  const steps = [5, 4].find((n) => isNiceStep(scaleMax / n) && !(n === 5 && scaleMax / n < 1)) ?? 4;
  return Array.from({ length: steps + 1 }, (_, i) => (scaleMax * i) / steps);
}
