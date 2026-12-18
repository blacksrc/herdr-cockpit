// The speed test, against the servers behind speed.cloudflare.com, timed by
// curl. Latency is a fresh connection's handshake (one round trip, with no
// server work in it); a download's speed is its body over the time after the
// first byte; an upload's is its body over the time from sending to the
// answer. As Cloudflare's own test does, it takes the 90th percentile of
// several runs.

/**
 * curl's numbers for each transfer, on a line of their own: "@@ code down up
 * namelookup connect pretransfer starttransfer total". It starts with a
 * newline: a `-w` value starting with "@" names a file to read the format from.
 */
export const CURL_FORMAT =
  "\\n@@ %{http_code} %{size_download} %{size_upload} %{time_namelookup} %{time_connect} %{time_pretransfer} %{time_starttransfer} %{time_total}\\n";
/** Latency probes: each on a new connection, so each has a handshake to time. */
export const FRESH_CONNECTION: readonly string[] = ["--http1.1", "-H", "Connection: close"];

export const LATENCY_URL = "https://speed.cloudflare.com/__down?bytes=0";
export const UP_URL = "https://speed.cloudflare.com/__up";

export function downUrl(bytes: number): string {
  return `https://speed.cloudflare.com/__down?bytes=${bytes}`;
}

/** Downloads, then uploads, smallest first: about 60 MB in all. */
export const DOWN_SIZES: readonly number[] = [1e6, 10e6, 10e6, 25e6];
export const UP_SIZES: readonly number[] = [1e6, 5e6, 5e6];
/** Requests for the latency, idle and while busy. */
export const LATENCY_PROBES = 10;
export const BUSY_PROBES = 8;
/** A transfer that took this long is enough: bigger ones after it are skipped (a slow line). */
export const ENOUGH_SEC = 6;
/** Transfers shorter than this say more about the start than the speed: left out when there are longer ones. */
const SHORTEST_SEC = 0.1;

export interface Transfer {
  code: number;
  down: number;
  up: number;
  namelookup: number;
  connect: number;
  pretransfer: number;
  starttransfer: number;
  total: number;
}

/** Each transfer's numbers from curl's output (CURL_FORMAT lines). */
export function parseTransfers(text: string): Transfer[] {
  const out: Transfer[] = [];
  for (const line of text.split("\n")) {
    const m = /^@@ (\d+)((?: [\d.]+){7})\s*$/.exec(line.trim());
    if (!m) continue;
    const [down, up, namelookup, connect, pretransfer, starttransfer, total] = (m[2] ?? "")
      .trim()
      .split(" ")
      .map(Number);
    out.push({
      code: Number(m[1]),
      down: down ?? 0,
      up: up ?? 0,
      namelookup: namelookup ?? 0,
      connect: connect ?? 0,
      pretransfer: pretransfer ?? 0,
      starttransfer: starttransfer ?? 0,
      total: total ?? 0,
    });
  }
  return out;
}

export interface Measurement {
  bytes: number;
  seconds: number;
}

export function downloadOf(t: Transfer): Measurement | null {
  const seconds = t.total - t.starttransfer;
  return t.code === 200 && t.down > 0 && seconds > 0 ? { bytes: t.down, seconds } : null;
}

export function uploadOf(t: Transfer): Measurement | null {
  const seconds = t.total - t.pretransfer;
  return t.code === 200 && t.up > 0 && seconds > 0 ? { bytes: t.up, seconds } : null;
}

/** Handshake times, ms, of the answered requests that made a new connection. */
export function latencies(ts: readonly Transfer[]): number[] {
  return ts
    .filter((t) => t.code === 200 && t.connect > t.namelookup)
    .map((t) => (t.connect - t.namelookup) * 1000);
}

export function mbps(m: Measurement): number {
  return (m.bytes * 8) / m.seconds / 1e6;
}

/** The `p`th percentile (0–100) of `values`, interpolated; null when empty. */
export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = values.toSorted((a, b) => a - b);
  const at = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  const a = sorted[lo] ?? 0;
  const b = sorted[hi] ?? a;
  return a + (b - a) * (at - lo);
}

export function median(values: readonly number[]): number | null {
  return percentile(values, 50);
}

/** How much the latency wobbles: the mean difference between one request and the next, ms. */
export function jitter(samples: readonly number[]): number | null {
  if (samples.length < 2) return null;
  let sum = 0;
  for (let i = 1; i < samples.length; i++)
    sum += Math.abs((samples[i] ?? 0) - (samples[i - 1] ?? 0));
  return sum / (samples.length - 1);
}

/** The speed the measurements add up to, Mbit/s: the 90th percentile, of the long enough ones. */
export function estimate(ms: readonly Measurement[]): number | null {
  const long = ms.filter((m) => m.seconds >= SHORTEST_SEC);
  return percentile((long.length > 0 ? long : ms).map(mbps), 90);
}

export interface SpeedResult {
  /** When it ran, ms. */
  at: number;
  pingMs: number | null;
  jitterMs: number | null;
  /** Latency while the download ran: how much a busy line lags. */
  busyMs: number | null;
  downMbps: number | null;
  upMbps: number | null;
  /** Data the test used, down and up. */
  bytes: number;
}

export type SpeedPhase = "ping" | "down" | "up" | "done" | "failed" | "stopped";

export interface SpeedRun {
  phase: SpeedPhase;
  /** Steps done, of all: for the progress line. */
  step: number;
  steps: number;
  result: SpeedResult;
  error: string | null;
}

export const STEPS = 1 + DOWN_SIZES.length + UP_SIZES.length;

export function emptyResult(at: number): SpeedResult {
  return { at, pingMs: null, jitterMs: null, busyMs: null, downMbps: null, upMbps: null, bytes: 0 };
}

/** What the run is doing, for the line under the button. */
export function phaseText(run: SpeedRun): string {
  switch (run.phase) {
    case "ping":
      return "Measuring latency…";
    case "down":
      return `Measuring download… (${run.step} of ${run.steps})`;
    case "up":
      return `Measuring upload… (${run.step} of ${run.steps})`;
    case "failed":
      return run.error ?? "The test failed.";
    case "stopped":
      return "Stopped before it finished.";
    default:
      return "";
  }
}

/** "52 MB". */
export function formatBytes(bytes: number): string {
  const mb = bytes / 1e6;
  return mb >= 10 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
}
