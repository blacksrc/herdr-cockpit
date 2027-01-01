// The Network page's engine, apart from Claude's. It reads the connection
// from this computer's own tools, checks whether the internet answers, and
// runs the speed test and the ping chart. Nothing reaches the network unless
// the Network page is open, you press Run test, or its warning is on.
//
// Like the Claude hub, one copy of the view (the owner) does the work, and
// every copy redraws when the engine publishes.

import type { AsyncContext } from "gpui-kit";
import { checking, exec, notify, window as herdrWindow } from "herdr";
import {
  DNS_NAME,
  LINUX_SCRIPT,
  nextLight,
  MAC_SCRIPT,
  parseLinux,
  parseMac,
  parsePing,
  pingRefused,
  parseProbe,
  parseTrace,
  PING_HOST,
  PORTAL_URL,
  TRACE6_URL,
  TRACE_URL,
  verdict,
  type Connection,
  type LightState,
  type NetLight,
  type OnlineCheck,
  type Verdict,
} from "../core/net.ts";
import { PingSeries } from "../core/ping.ts";
import {
  BUSY_PROBES,
  CURL_FORMAT,
  DOWN_SIZES,
  downloadOf,
  downUrl,
  emptyResult,
  ENOUGH_SEC,
  estimate,
  FRESH_CONNECTION,
  jitter,
  LATENCY_PROBES,
  LATENCY_URL,
  latencies,
  median,
  parseTransfers,
  STEPS,
  UP_SIZES,
  UP_URL,
  uploadOf,
  type Measurement,
  type SpeedResult,
  type SpeedRun,
  type Transfer,
} from "../core/speedtest.ts";
import { Jobs } from "./jobs.ts";

/** While the page is open: the connection's details this often, the online check this often. */
const GATHER_MS = 10_000;
const CHECK_MS = 30_000;
/** The warning's own check, and how soon a failed one is checked again before it shows. */
const LIGHT_MS = 60_000;
const CONFIRM_MS = 10_000;
/** The page counts as open this long after it was last drawn. */
const LOOK_MS = 3000;
/** Samples older than this when the chart starts again are from another look: dropped. */
const STALE_PING_MS = 10_000;

export interface NetOptions {
  /** The ping chart is on. */
  ping: boolean;
  /** The warning in the status bar is switched on. */
  light: boolean;
}

export type { NetLight } from "../core/net.ts";

type Platform = "linux" | "macos" | "other";

function platform(): Platform {
  const p = herdrWindow()?.platform;
  return p === "linux" || p === "macos" ? p : p === undefined ? "linux" : "other";
}

/** What makes it another network: the interface, this computer's address in it, the router. */
function wayOut(c: Connection | null): string {
  return [c?.device, c?.ipv4, c?.gateway].join(" ");
}

class NetHub {
  connection: Connection | null = null;
  check: OnlineCheck | null = null;
  /** The speed test running now, or the last one. */
  run: SpeedRun | null = null;
  readonly ping = new PingSeries();
  /** This system won't let Cockpit ping (no ping, or not allowed): the chart says so. */
  pingUnavailable = false;
  /** It's tried again from this time (ms). */
  private pingAgainAt = 0;
  /** Whether curl is installed (null until looked); without it probes use fetch, and there's no speed test. */
  private hasCurl: boolean | null = null;

  private readonly jobs = new Jobs();
  private owner: object | null = null;
  private lookingAt = 0;
  private lastGather = 0;
  private lastCheck = 0;
  private lastLightCheck = 0;
  private gathering = false;
  private checking = false;
  /** The last check was the warning's quick one: the open page wants the full one. */
  private quick = false;
  private pinging = false;
  private testing = false;
  private testWanted = false;
  /** The warning: showing, and a failure waiting to be confirmed. */
  private lightState: LightState = { lit: null, suspect: false };
  private waiters: Array<() => void> = [];

  changed(): Promise<void> {
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  private publish(): void {
    const waiting = this.waiters;
    this.waiters = [];
    for (const wake of waiting) wake();
  }

  detach(view: object): void {
    // Cut short, they have found nothing: the next owner looks again at once.
    if (this.owner === view && (this.gathering || this.checking)) this.refresh();
    this.jobs.release(view);
    if (this.owner === view) this.owner = null;
  }

  /** The Network page was drawn: keep its facts fresh while it shows. */
  looking(): void {
    this.lookingAt = Date.now();
  }

  get supported(): boolean {
    return platform() !== "other";
  }

  get busy(): boolean {
    return this.testing || this.testWanted;
  }

  /** Asks for a speed test; the owner starts it at its next tick, so closing the panel needn't stop it. */
  startTest(): void {
    if (this.busy || !this.supported) return;
    this.testWanted = true;
    this.publish();
  }

  /** Checks again now, for the ↻ button. */
  refresh(): void {
    this.lastGather = 0;
    this.lastCheck = 0;
    this.pingAgainAt = 0;
  }

  /** The warning that the internet is down, when it's switched on and is. */
  light(on: boolean): NetLight | null {
    return on ? this.lightState.lit : null;
  }

  verdict(): Verdict {
    return verdict(this.check);
  }

  /** Called by every copy every second; only the owner works. */
  tick(view: object, cx: AsyncContext, opts: NetOptions): void {
    if (checking() || !this.supported) return;
    if (this.owner !== null && this.owner !== view) return;
    this.owner = view;
    if (!opts.light && (this.lightState.lit || this.lightState.suspect)) {
      this.lightState = { lit: null, suspect: false };
      this.publish();
    }
    if (herdrWindow()?.visible === false) return;
    const now = Date.now();
    const open = now - this.lookingAt < LOOK_MS;

    if (this.testWanted && !this.testing) {
      this.testWanted = false;
      this.testing = true;
      this.jobs.run(
        view,
        cx,
        () => this.speedTest(),
        () => {
          this.testing = false;
          if (this.run && !["done", "failed"].includes(this.run.phase)) this.run.phase = "stopped";
          this.publish();
        },
      );
    }

    if (open && !this.gathering && now - this.lastGather >= GATHER_MS) {
      this.gathering = true;
      this.lastGather = now;
      this.jobs.run(
        view,
        cx,
        async () => {
          const before = this.connection;
          await this.gather();
          // Another network, or none: the last check was about the one before.
          if (before !== null && wayOut(before) !== wayOut(this.connection)) this.lastCheck = 0;
        },
        () => {
          this.gathering = false;
        },
      );
    }

    const lightDue =
      opts.light && now - this.lastLightCheck >= (this.lightState.suspect ? CONFIRM_MS : LIGHT_MS);
    const tabDue = open && (this.quick || now - this.lastCheck >= CHECK_MS);
    if (!this.checking && !this.testing && (tabDue || lightDue)) {
      this.checking = true;
      this.lastCheck = now;
      this.lastLightCheck = now;
      // With the page closed, the warning's check is one request unless it fails.
      const quick = !open;
      this.jobs.run(
        view,
        cx,
        async (cx) => {
          await this.checkOnline(cx, quick);
          if (opts.light) this.judgeLight();
        },
        () => {
          this.checking = false;
        },
      );
    }

    const mayPing = !this.pingUnavailable || now >= this.pingAgainAt;
    if (open && opts.ping && !this.pinging && !this.testing && mayPing) {
      this.pinging = true;
      const last = this.ping.samples.at(-1);
      if (last && now - last.t > STALE_PING_MS) this.ping.clear();
      this.jobs.run(
        view,
        cx,
        () => this.pingOnce(),
        () => {
          this.pinging = false;
        },
      );
    }
  }

  // ---- the connection -------------------------------------------------------

  private async gather(): Promise<void> {
    const mac = platform() === "macos";
    const r = await exec("sh", ["-c", mac ? MAC_SCRIPT : LINUX_SCRIPT], { timeout: 10_000 }).catch(
      () => null,
    );
    if (!r) return;
    this.connection = mac ? parseMac(r.stdout) : parseLinux(r.stdout);
    this.publish();
  }

  /** Whether curl is installed, looked up once. */
  private async curlThere(): Promise<boolean> {
    if (this.hasCurl === null) {
      const r = await exec("sh", ["-c", "command -v curl"], { timeout: 5000 }).catch(() => null);
      if (r !== null) this.hasCurl = r.code === 0;
    }
    return this.hasCurl === true;
  }

  get noCurl(): boolean {
    return this.hasCurl === false;
  }

  /** One HTTPS (or HTTP) request, timed by curl: the time to connect is about one round trip. */
  private async probe(
    url: string,
    cx: AsyncContext,
    ipv6 = false,
  ): Promise<{ code: number; ms: number | null; body: string } | null> {
    if (await this.curlThere()) {
      // -g: an IPv6 address in brackets isn't a glob.
      const args = ["-sS", "-g", "-m", "6", "--connect-timeout", "5", ...(ipv6 ? ["-6"] : [])];
      const r = await exec(
        "curl",
        [...args, "-w", "\\n@@ %{http_code} %{time_connect} %{time_appconnect} %{time_total}", url],
        { timeout: 10_000 },
      ).catch(() => null);
      const p = r ? parseProbe(r.stdout) : null;
      return p ? { code: p.code, ms: p.connect > 0 ? p.connect * 1000 : null, body: p.body } : null;
    }
    // Without curl: Herdr's own fetch, timed as a whole.
    const t0 = Date.now();
    try {
      const answer = await Promise.race([
        fetch(url).then(async (res) => ({ code: res.status, body: await res.text() })),
        cx.sleep(6000).then(() => null),
      ]);
      return answer ? { ...answer, ms: Date.now() - t0 } : null;
    } catch {
      return null;
    }
  }

  /** A ping's round trip in ms, null when it's lost, "refused" when this system won't let Cockpit ping. */
  private async pingHost(host: string): Promise<number | null | "refused"> {
    const mac = platform() === "macos";
    const args = ["-n", "-c", "1", mac ? "-t" : "-W", "1", host];
    // In English: some systems have it speak the user's language.
    const r = await exec("env", ["LC_ALL=C", "ping", ...args], { timeout: 3000 }).catch(() => null);
    if (r === null) return null;
    return pingRefused(r.code, r.stderr, mac) ? "refused" : parsePing(r.stdout);
  }

  private async resolves(name: string): Promise<boolean> {
    const r =
      platform() === "macos"
        ? await exec("dscacheutil", ["-q", "host", "-a", "name", name], { timeout: 5000 }).catch(
            () => null,
          )
        : await exec("getent", ["ahosts", name], { timeout: 5000 }).catch(() => null);
    return r !== null && r.code === 0 && /\d+\.\d+|:[0-9a-f]/i.test(r.stdout);
  }

  /**
   * Link → router → DNS → internet, plus what Cloudflare sees. `quick` (the
   * warning's check with the page closed) asks Cloudflare once, and goes
   * through the steps only when that fails.
   */
  private async checkOnline(cx: AsyncContext, quick: boolean): Promise<void> {
    await this.gather();
    const c = this.connection;
    const link = c !== null && c.device !== null;
    this.quick = false;
    if (link && quick) {
      const v4 = await this.probe(TRACE_URL, cx);
      const trace = v4 && v4.code === 200 ? parseTrace(v4.body) : null;
      if (trace) {
        this.check = {
          at: Date.now(),
          link: true,
          routerMs: null,
          routerOk: null,
          dns: null,
          internet: true,
          internetMs: v4?.ms ?? null,
          portal: false,
          trace,
          trace6: null,
        };
        this.quick = true;
        this.publish();
        return;
      }
    }
    if (!link) {
      this.check = {
        at: Date.now(),
        link: false,
        routerMs: null,
        routerOk: null,
        dns: null,
        internet: false,
        internetMs: null,
        portal: false,
        trace: null,
        trace6: null,
      };
      this.publish();
      return;
    }
    const router = c.gateway && /^\d+\.\d+\.\d+\.\d+$/.test(c.gateway) ? c.gateway : null;
    const [ping, dns, v4, v6] = await Promise.all([
      router ? this.pingHost(router) : Promise.resolve(null),
      this.resolves(DNS_NAME),
      this.probe(TRACE_URL, cx),
      c.ipv6 ? this.probe(TRACE6_URL, cx, true) : Promise.resolve(null),
    ]);
    const routerMs = ping === "refused" ? null : ping;
    const trace = v4 && v4.code === 200 ? parseTrace(v4.body) : null;
    const trace6 = v6 && v6.code === 200 ? parseTrace(v6.body) : null;
    const way = trace ? v4 : trace6 ? v6 : null;
    let internet = way !== null;
    let portal = false;
    if (!internet) {
      // Some networks block 1.1.1.1: this page answers 204 wherever the internet is open.
      const p = await this.probe(PORTAL_URL, cx);
      internet = p?.code === 204;
      portal = !internet && p !== null && p.code !== 0;
    }
    this.check = {
      at: Date.now(),
      link: true,
      routerMs,
      routerOk: router === null ? null : routerMs !== null ? true : null,
      dns,
      internet,
      internetMs: way?.ms ?? null,
      portal,
      trace,
      trace6,
    };
    this.publish();
  }

  /** Warns after two failed checks in a row; a note when it's back. */
  private judgeLight(): void {
    const before = this.lightState.lit;
    const { state, back } = nextLight(this.lightState, this.check);
    this.lightState = state;
    if (back) {
      notify({
        title: "Back online",
        body: "The internet answers again.",
        level: "success",
        timeout: 6000,
      });
    }
    if (JSON.stringify(before) !== JSON.stringify(state.lit)) this.publish();
  }

  // ---- the ping chart -------------------------------------------------------

  private async pingOnce(): Promise<void> {
    const gw = this.connection?.gateway ?? null;
    const router = gw && /^\d+\.\d+\.\d+\.\d+$/.test(gw) ? gw : null;
    const t = Date.now();
    const [r, i] = await Promise.all([
      router ? this.pingHost(router) : Promise.resolve(undefined),
      this.pingHost(PING_HOST),
    ]);
    this.pingUnavailable = i === "refused";
    if (i === "refused") this.pingAgainAt = Date.now() + CHECK_MS;
    else this.ping.add({ t, router: r === "refused" ? null : r, internet: i });
    this.publish();
  }

  // ---- the speed test -------------------------------------------------------

  /** curl's transfers; none when it failed or timed out. */
  private async curl(args: string[], timeoutMs: number): Promise<Transfer[]> {
    const r = await exec("curl", ["-sS", "--connect-timeout", "5", "-w", CURL_FORMAT, ...args], {
      timeout: timeoutMs,
    }).catch(() => null);
    return r ? parseTransfers(r.stdout) : [];
  }

  private latencyArgs(n: number): string[] {
    return [
      ...FRESH_CONNECTION,
      ...Array.from({ length: n }, () => ["-o", "/dev/null", LATENCY_URL]).flat(),
    ];
  }

  private async upload(bytes: number): Promise<Transfer[]> {
    const script =
      'head -c "$1" /dev/zero | curl -sS --connect-timeout 5 -m 60 -o /dev/null -w "$2" --data-binary @- "$3"';
    const r = await exec("sh", ["-c", script, "sh", String(bytes), CURL_FORMAT, UP_URL], {
      timeout: 70_000,
    }).catch(() => null);
    return r ? parseTransfers(r.stdout) : [];
  }

  private async speedTest(): Promise<void> {
    const result: SpeedResult = emptyResult(Date.now());
    const run: SpeedRun = { phase: "ping", step: 0, steps: STEPS, result, error: null };
    this.run = run;
    this.publish();
    const fail = (error: string) => {
      run.phase = "failed";
      run.error = error;
      this.publish();
    };
    if (!(await this.curlThere())) {
      fail("The speed test needs curl, which isn't installed.");
      return;
    }

    const idle = await this.curl(["-m", "10", ...this.latencyArgs(LATENCY_PROBES)], 30_000);
    const samples = latencies(idle);
    if (samples.length === 0) {
      fail("Couldn't reach Cloudflare's speed test (speed.cloudflare.com).");
      return;
    }
    result.pingMs = median(samples);
    result.jitterMs = jitter(samples);
    run.step = 1;
    run.phase = "down";
    this.publish();

    const downs: Measurement[] = [];
    for (const [i, size] of DOWN_SIZES.entries()) {
      // Latency while the line is busy, during the first big download.
      const busy =
        i === 1 ? this.curl(["-m", "20", ...this.latencyArgs(BUSY_PROBES)], 30_000) : null;
      const t = await this.curl(["-m", "60", "-o", "/dev/null", downUrl(size)], 70_000);
      const m = t[0] ? downloadOf(t[0]) : null;
      if (m) {
        downs.push(m);
        result.bytes += m.bytes;
        result.downMbps = estimate(downs);
      }
      if (busy) result.busyMs = median(latencies(await busy));
      run.step++;
      this.publish();
      if (m && m.seconds >= ENOUGH_SEC) break;
    }
    if (downs.length === 0) {
      fail("The download didn't get through.");
      return;
    }

    run.step = 1 + DOWN_SIZES.length;
    run.phase = "up";
    this.publish();
    const ups: Measurement[] = [];
    for (const size of UP_SIZES) {
      const t = await this.upload(size);
      const m = t[0] ? uploadOf(t[0]) : null;
      if (m) {
        ups.push(m);
        result.bytes += m.bytes;
        result.upMbps = estimate(ups);
      }
      run.step++;
      this.publish();
      if (m && m.seconds >= ENOUGH_SEC) break;
    }
    run.step = STEPS;
    run.phase = "done";
    result.at = Date.now();
    this.publish();
  }
}

export const net = new NetHub();
