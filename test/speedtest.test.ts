import { describe, expect, it } from "vitest";
import { chartTop, PingSeries } from "../src/core/ping.ts";
import {
  downloadOf,
  estimate,
  formatBytes,
  jitter,
  latencies,
  median,
  parseTransfers,
  percentile,
  uploadOf,
} from "../src/core/speedtest.ts";

describe("parseTransfers", () => {
  it("reads curl's numbers for each transfer", () => {
    const text =
      "\n@@ 200 0 0 0.004 0.022 0.050 0.068 0.069\n@@ 200 10000000 0 0.000 0.020 0.010 0.030 0.430\nnoise";
    const ts = parseTransfers(text);
    expect(ts).toHaveLength(2);
    // The handshakes, past the name lookups: 18 and 20 ms.
    expect(latencies(ts).map(Math.round)).toEqual([18, 20]);
    // 10 MB in the 0.4 s after the first byte: 200 Mbit/s.
    expect(downloadOf(ts[1] ?? ts[0]!)).toEqual({ bytes: 10_000_000, seconds: 0.4 });
  });

  it("times an upload from sending to the answer, and skips failures", () => {
    const [up, failed] = parseTransfers(
      "@@ 200 0 5000000 0 0.004 0.010 0.900 1.010\n@@ 503 0 0 0 0.004 0.01 0.02 0.03",
    );
    expect(uploadOf(up!)).toEqual({ bytes: 5_000_000, seconds: 1 });
    expect(uploadOf(failed!)).toBeNull();
    expect(latencies([failed!])).toEqual([]);
  });
});

describe("the numbers", () => {
  it("takes percentiles, medians and jitter", () => {
    expect(percentile([1, 2, 3, 4, 5], 90)).toBeCloseTo(4.6);
    expect(median([5, 1, 3])).toBe(3);
    expect(percentile([], 50)).toBeNull();
    expect(jitter([10, 14, 12])).toBe(3);
    expect(jitter([10])).toBeNull();
  });

  it("estimates the speed from the long enough transfers", () => {
    const quick = { bytes: 1e6, seconds: 0.02 }; // 400 Mbit/s on paper: too short to count
    const runs = [quick, { bytes: 10e6, seconds: 0.4 }, { bytes: 25e6, seconds: 1 }];
    expect(estimate(runs)).toBeCloseTo(200);
    expect(estimate([quick])).toBeCloseTo(400);
    expect(estimate([])).toBeNull();
  });

  it("writes data sizes", () => {
    expect([formatBytes(52.4e6), formatBytes(1.25e6)]).toEqual(["52 MB", "1.3 MB"]);
  });
});

describe("PingSeries", () => {
  it("keeps the newest samples and counts losses", () => {
    const s = new PingSeries(3);
    s.add({ t: 1, router: 2, internet: 10 });
    s.add({ t: 2, router: null, internet: 20 });
    s.add({ t: 3, router: 4, internet: null });
    s.add({ t: 4, router: 6, internet: 30 });
    expect(s.samples.map((x) => x.t)).toEqual([2, 3, 4]);
    expect(s.stats("router")).toEqual({ avg: 5, loss: 1 / 3, lossy: false });
    expect(s.stats("internet")).toEqual({ avg: 25, loss: 1 / 3, lossy: false });
  });

  it("leaves out a router never pinged", () => {
    const s = new PingSeries();
    s.add({ t: 1, router: undefined, internet: 12 });
    expect(s.stats("router")).toEqual({ avg: null, loss: null, lossy: false });
  });

  it("worries about the third lost ping, not about one or two", () => {
    const s = new PingSeries();
    const lossy = [];
    for (let t = 0; t < 60; t++) {
      s.add({ t, router: 2, internet: t % 15 === 3 ? null : 20 });
      if (t % 15 === 3) lossy.push(s.stats("internet").lossy);
    }
    expect(lossy).toEqual([false, false, true, true]);
    expect(s.stats("router").lossy).toBe(false);
  });

  it("tops the chart above most pings, not the odd spike", () => {
    const samples = Array.from({ length: 40 }, (_, i) => ({
      t: i,
      router: 3,
      internet: i === 5 ? 900 : 15,
    }));
    expect(chartTop(samples)).toBe(20);
    expect(chartTop([])).toBe(50);
  });
});
