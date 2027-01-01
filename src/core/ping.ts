// The ping chart's numbers: one ping a second to your router and to the
// internet (Cloudflare's 1.1.1.1), kept for a few minutes. Lag spikes show on
// one line or both: on the router's, it's your Wi-Fi or cable; on the
// internet's alone, it's past your router.

/** Samples kept: three minutes at one a second. */
export const PING_KEEP = 180;

export interface PingSample {
  /** When, ms. */
  t: number;
  /** Round trips, ms; null when lost, undefined when not pinged (no router known). */
  router: number | null | undefined;
  internet: number | null;
}

export interface PingStats {
  avg: number | null;
  /** Share of pings lost, 0–1; null with none sent. */
  loss: number | null;
  /** Enough of them were lost to worry: one or two are normal, above all on Wi-Fi. */
  lossy: boolean;
}

/** So many lost pings, among those kept, are worth amber. */
const LOSSY = 3;

export class PingSeries {
  private readonly items: PingSample[] = [];

  constructor(private readonly keep = PING_KEEP) {}

  add(s: PingSample): void {
    this.items.push(s);
    if (this.items.length > this.keep) this.items.splice(0, this.items.length - this.keep);
  }

  clear(): void {
    this.items.length = 0;
  }

  get samples(): readonly PingSample[] {
    return this.items;
  }

  stats(which: "router" | "internet"): PingStats {
    const sent = this.items.map((s) => s[which]).filter((v) => v !== undefined);
    if (sent.length === 0) return { avg: null, loss: null, lossy: false };
    const got = sent.filter((v): v is number => v !== null);
    const lost = sent.length - got.length;
    return {
      avg: got.length === 0 ? null : got.reduce((a, b) => a + b, 0) / got.length,
      loss: lost / sent.length,
      lossy: lost >= LOSSY,
    };
  }
}

/** The chart's top, ms: a round number above most pings, so one spike doesn't flatten the rest. */
export function chartTop(samples: readonly PingSample[]): number {
  const all = samples
    .flatMap((s) => [s.router, s.internet])
    .filter((v): v is number => typeof v === "number");
  if (all.length === 0) return 50;
  const sorted = all.toSorted((a, b) => a - b);
  const high = sorted[Math.floor(0.95 * (sorted.length - 1))] ?? 0;
  for (const step of [10, 20, 50, 100, 200, 500, 1000, 2000]) if (high <= step * 0.9) return step;
  return 5000;
}
