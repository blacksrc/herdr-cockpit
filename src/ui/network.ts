// The panel's Network page: whether this computer is online and where it
// breaks, a speed test, a live ping chart, and the connection's details. It
// is a plain network tool: nothing in it is about Claude.

import { div, type Color, type Context, type NativeElement } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import type { ClockStyle } from "../core/config.ts";
import { formatClock, hoverText } from "../core/format.ts";
import {
  formatMbps,
  formatMs,
  kindName,
  MASK,
  type Connection,
  type OnlineCheck,
  type Trace,
  type Verdict,
} from "../core/net.ts";
import { chartTop, PING_KEEP, type PingSample, type PingStats } from "../core/ping.ts";
import { formatBytes, phaseText, type SpeedRun } from "../core/speedtest.ts";
import { told } from "../core/spoken.ts";
import { aloud, control } from "./controls.ts";
import type { Lines } from "./lines.ts";
import { bar, button, pingChart, sectionTitle } from "./parts.ts";
import { alpha, levelColor, MONO, type Palette } from "./theme.ts";
import { SPACE, TEXT } from "./tokens.ts";

export interface NetworkInfo {
  /** Linux or macOS: the tools it reads are there. */
  supported: boolean;
  connection: Connection | null;
  check: OnlineCheck | null;
  verdict: Verdict;
  run: SpeedRun | null;
  testing: boolean;
  noCurl: boolean;
  ping: {
    on: boolean;
    /** This system won't let Cockpit ping. */
    unavailable: boolean;
    samples: readonly PingSample[];
    router: PingStats;
    internet: PingStats;
  };
  /** Show the external IP as dots until it's clicked. */
  hideIp: boolean;
  /** It was clicked, in this panel. */
  revealed: boolean;
  clock: ClockStyle;
}

export interface NetworkActions {
  runTest(cx: Context): void;
  /** Shows the external IP, or hides it again. */
  reveal(cx: Context): void;
  copy(text: string, cx: Context): void;
}

const LABEL_W = 78;
const CHART_H = 56;
const BAR_H = 8;
/** "About 60 MB": what the speed test uses, said before it runs. */
const TEST_SIZE = "about 60 MB";

function dot(color: Color, size = 8): NativeElement {
  return div()
    .flex_none()
    .size(size)
    .rounded(size / 2)
    .bg(color);
}

/** One step of the online check: ✓, ✗, or ? when it can't tell. */
function step(label: string, ok: boolean | null, p: Palette, tip: string): NativeElement {
  const mark = ok === true ? "✓" : ok === false ? "✗" : "?";
  const color = ok === true ? p.ok : ok === false ? p.crit : p.dim;
  const said = ok === true ? "yes" : ok === false ? "no" : "unknown";
  return h_flex()
    .id(`net-step-${label}`)
    .flex_none()
    .gap(3)
    .items_center()
    .tooltip(hoverText(tip))
    .child(aloud(label, "list_item", `${label}: ${said}. ${tip}`))
    .child(div().text_color(p.muted).child(label))
    .child(div().text_color(color).font_semibold().child(mark));
}

function status(info: NetworkInfo, p: Palette): NativeElement {
  const c = info.check;
  const v = info.verdict;
  const color = v.level === "idle" ? p.dim : levelColor(p, v.level);
  const steps = c
    ? [
        step("Link", c.link, p, "A network connection with a way to the internet."),
        step(
          "Router",
          c.routerOk,
          p,
          c.routerOk === true
            ? `Your router answered a ping in ${formatMs(c.routerMs ?? 0)}.`
            : "Your router didn't answer a ping. Many don't, so this alone isn't a problem.",
        ),
        step(
          "DNS",
          c.dns,
          p,
          c.dns === null
            ? "Not looked at without a connection."
            : c.dns
              ? "Names resolve to addresses."
              : "Names don't resolve.",
        ),
        step(
          "Internet",
          c.link ? c.internet : null,
          p,
          c.trace || c.trace6
            ? "Cloudflare (1.1.1.1) answered over HTTPS."
            : c.internet
              ? "Cloudflare answered, though not at 1.1.1.1: this network seems to block that address."
              : "Cloudflare (1.1.1.1) didn't answer.",
        ),
      ]
    : [];
  return v_flex()
    .id("net-status")
    .gap(SPACE.sm)
    .child(
      h_flex()
        .gap(SPACE.md)
        .items_center()
        .tooltip(hoverText(v.detail))
        .child(aloud("online", "paragraph", told(v.text, v.detail)))
        .child(dot(color))
        .child(div().text_size(TEXT.body).font_medium().text_color(p.foreground).child(v.text)),
    )
    .when(steps.length > 0, (el) =>
      el.child(
        h_flex()
          .pl(16)
          .gap(SPACE.lg + 2)
          .text_size(TEXT.meta)
          .children(steps),
      ),
    )
    .when(v.level === "crit" || v.level === "warn", (el) =>
      el.child(
        div().pl(16).text_size(TEXT.meta).text_color(p.muted).whitespace_normal().child(v.detail),
      ),
    );
}

/** The scale's end for the speed bars: a round number above the faster of the two. */
function barTop(mbps: number): number {
  for (const top of [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10_000])
    if (mbps <= top) return top;
  return 25_000;
}

function speedRow(
  id: string,
  arrow: string,
  label: string,
  mbps: number | null,
  top: number,
  width: number,
  color: Color,
  p: Palette,
): NativeElement {
  const barW = Math.max(80, width - 24 - 76 - 88);
  const value = mbps === null ? "—" : formatMbps(mbps);
  return h_flex()
    .id(id)
    .h(22)
    .gap(SPACE.md)
    .items_center()
    .child(aloud(id, "paragraph", `${label}: ${mbps === null ? "not measured" : value}`))
    .child(div().w(16).text_size(TEXT.title).text_color(p.muted).child(arrow))
    .child(div().w(72).text_size(TEXT.meta).text_color(p.muted).child(label))
    .child(bar(`${id}-bar`, barW, BAR_H, mbps === null ? 0 : Math.min(1, mbps / top), color, p))
    .child(
      div()
        .flex_1()
        .min_w(0)
        .font_family(MONO)
        .text_size(TEXT.body)
        .text_color(mbps === null ? p.dim : p.foreground)
        .child(value),
    );
}

function speedTest(info: NetworkInfo, width: number, p: Palette, a: NetworkActions): NativeElement {
  const run = info.run;
  const r = run?.result ?? null;
  const top = barTop(Math.max(r?.downMbps ?? 0, r?.upMbps ?? 0, 1));
  const label = info.testing ? "Testing…" : run ? "Run again" : "Run test";
  const latency = [
    r?.pingMs != null ? `latency ${formatMs(r.pingMs)}` : null,
    r?.jitterMs != null ? `jitter ${formatMs(r.jitterMs)}` : null,
    r?.busyMs != null ? `when busy ${formatMs(r.busyMs)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const note = !run
    ? `Download, upload and latency against Cloudflare's servers: ${TEST_SIZE}${info.connection?.metered ? ", on a metered connection" : ""}.`
    : run.phase === "done"
      ? `${formatClock(r?.at ? r.at / 1000 : 0, info.clock)} · used ${formatBytes(r?.bytes ?? 0)} · Cloudflare`
      : phaseText(run);
  const under = info.noCurl ? "The speed test needs curl, which isn't installed." : note;
  const runButton = info.testing
    ? div().id("net-test").flex_none().px(SPACE.lg).text_size(12).text_color(p.dim).child(label)
    : button(
        "net-test",
        label,
        run ? "quiet" : "solid",
        p,
        (cx) => a.runTest(cx),
        run ? "Run the speed test again" : "Run the speed test",
      );
  return v_flex()
    .id("net-speed")
    .gap(SPACE.xs)
    .child(
      h_flex()
        .items_center()
        .child(sectionTitle("Speed test", p))
        .child(div().flex_1())
        .child(info.noCurl ? div() : runButton),
    )
    .when(run !== null, (el) =>
      el
        .child(speedRow("net-down", "↓", "Download", r?.downMbps ?? null, top, width, p.accent, p))
        .child(speedRow("net-up", "↑", "Upload", r?.upMbps ?? null, top, width, p.done, p)),
    )
    .when(latency !== "", (el) =>
      el.child(
        div()
          .pl(24)
          .text_size(TEXT.meta)
          .text_color(p.muted)
          .child(latency)
          .child(aloud("latency", "paragraph", latency)),
      ),
    )
    .child(
      div()
        .pl(run ? 24 : 0)
        .text_size(TEXT.meta)
        .text_color(run?.phase === "failed" ? p.crit : p.dim)
        .whitespace_normal()
        .child(under)
        .child(aloud("test", "paragraph", under)),
    );
}

function stats(name: string, s: PingStats, color: Color, p: Palette): NativeElement {
  const words =
    s.avg === null && s.loss === null
      ? "—"
      : `${s.avg === null ? "no answer" : formatMs(s.avg)}${s.loss ? ` · ${Math.round(s.loss * 100)}% lost` : ""}`;
  return h_flex()
    .flex_none()
    .gap(SPACE.xs + 1)
    .items_center()
    .child(
      aloud(name, "paragraph", `Ping to the ${name}: ${words === "—" ? "nothing yet" : words}`),
    )
    .child(div().w(10).h(2).bg(color))
    .child(div().text_color(p.muted).child(name))
    .child(
      div()
        .text_color(s.lossy ? p.warn : p.foreground)
        .child(words),
    );
}

function pings(info: NetworkInfo, width: number, p: Palette): NativeElement {
  const samples = info.ping.samples;
  const none = info.ping.unavailable
    ? "This system doesn't let Cockpit ping: the ping command is missing or not allowed."
    : info.testing
      ? "Paused while the speed test runs."
      : "Starting…";
  return v_flex()
    .id("net-ping")
    .gap(SPACE.sm)
    .child(
      h_flex()
        .items_center()
        .gap(SPACE.lg)
        .child(sectionTitle("Ping", p))
        .child(div().flex_1())
        .text_size(TEXT.meta)
        .child(stats("router", info.ping.router, p.muted, p))
        .child(stats("internet", info.ping.internet, p.accent, p)),
    )
    .child(
      samples.length === 0 || info.ping.unavailable
        ? div()
            .h(CHART_H)
            .text_size(TEXT.meta)
            .text_color(p.dim)
            .whitespace_normal()
            .child(none)
            .child(aloud("ping", "paragraph", none))
        : pingChart({
            id: "net-ping-chart",
            width,
            height: CHART_H,
            samples,
            slots: PING_KEEP,
            top: chartTop(samples),
            router: alpha(p.muted, "cc"),
            internet: p.accent,
            p,
          }),
    );
}

/** A row of the connection's details; a value that's an address copies on click. */
function row(
  id: string,
  label: string,
  value: string,
  p: Palette,
  opts: { copy?: string; extra?: () => NativeElement; dim?: boolean; a?: NetworkActions } = {},
): NativeElement {
  const text = div()
    .min_w(0)
    .text_color(opts.dim ? p.dim : p.foreground)
    .child(div().truncate().child(value));
  const { copy, a, extra } = opts;
  return h_flex()
    .id(id)
    .h(22)
    .gap(SPACE.md)
    .items_center()
    .text_size(TEXT.body)
    .child(div().flex_none().w(LABEL_W).text_size(TEXT.meta).text_color(p.muted).child(label))
    .child(
      copy && a
        ? control(
            `${id}-value`,
            text.hover((s) => s.text_color(p.accent)).tooltip("Click to copy"),
            { name: `${label}: ${value}. Copy it`, bare: true },
            (cx) => a.copy(copy, cx),
          )
        : text.child(aloud(id, "paragraph", `${label}: ${value === MASK ? "hidden" : value}`)),
    )
    .when(extra !== undefined, (el) => el.child(extra?.() ?? div()));
}

function linkWords(c: Connection): string {
  const rate =
    c.rateMbps === null
      ? null
      : c.rateMbps >= 1000
        ? `${c.rateMbps / 1000} Gbit/s`
        : `${Math.round(c.rateMbps)} Mbit/s`;
  if (c.kind === "wifi")
    return [
      c.ssid ?? "network name hidden",
      c.signal === null ? null : `signal ${Math.round(c.signal)}%`,
      c.band,
      rate,
    ]
      .filter(Boolean)
      .join(" · ");
  return [c.device, rate].filter(Boolean).join(" · ");
}

function external(
  label: string,
  t: Trace,
  info: NetworkInfo,
  p: Palette,
  a: NetworkActions,
  id: string,
): NativeElement {
  const hidden = info.hideIp && !info.revealed;
  const toggle = (): NativeElement =>
    control(
      `${id}-reveal`,
      div()
        .flex_none()
        .text_size(TEXT.meta)
        .text_color(p.dim)
        .hover((s) => s.text_color(p.foreground))
        .child(hidden ? "show" : "hide"),
      { name: `${hidden ? "Show" : "Hide"} the external address`, bare: true },
      (cx) => a.reveal(cx),
    );
  return row(id, label, hidden ? MASK : `${t.ip}${t.loc ? ` · ${t.loc}` : ""}`, p, {
    ...(hidden ? {} : { copy: t.ip }),
    a,
    ...(info.hideIp ? { extra: toggle } : {}),
  });
}

/** The connection's details, a row each. */
function details(info: NetworkInfo, p: Palette, a: NetworkActions): NativeElement[] {
  const c = info.connection;
  const check = info.check;
  const rows: NativeElement[] = [];
  if (!c || c.device === null) {
    rows.push(row("net-none", "Network", c ? "no connection" : "reading…", p, { dim: true }));
  } else {
    rows.push(row("net-link", kindName(c.kind), linkWords(c), p));
    if (c.ipv4) rows.push(row("net-ip4", "Internal", c.ipv4, p, { copy: c.ipv4, a }));
    if (c.ipv6) rows.push(row("net-ip6", "Internal v6", c.ipv6, p, { copy: c.ipv6, a }));
    if (check?.trace) rows.push(external("External", check.trace, info, p, a, "net-ext4"));
    if (check?.trace6) rows.push(external("External v6", check.trace6, info, p, a, "net-ext6"));
    if (c.gateway) {
      const ms = check?.routerMs ?? null;
      rows.push(
        row("net-router", "Router", `${c.gateway}${ms === null ? "" : ` · ${formatMs(ms)}`}`, p, {
          copy: c.gateway,
          a,
        }),
      );
    }
    if (c.dns.length > 0) rows.push(row("net-dns", "DNS", c.dns.join(", "), p));
    const warp = check?.trace?.warp === true;
    const vpn = warp
      ? "Cloudflare WARP · carries your internet"
      : c.vpn
        ? `${c.vpn.name} · ${c.vpn.carries ? "carries your internet" : "internet goes direct"}`
        : "off";
    rows.push(row("net-vpn", "VPN", vpn, p, { dim: !warp && !c.vpn }));
    if (c.metered) rows.push(row("net-metered", "Metered", "yes: data may cost", p));
  }
  return rows;
}

/** The Network page. */
export function renderNetwork(
  lines: Lines,
  info: NetworkInfo,
  width: number,
  p: Palette,
  a: NetworkActions,
): void {
  if (!info.supported) {
    const text = "The Network page works on Linux and macOS for now.";
    lines.add(
      div()
        .id("net-unsupported")
        .text_size(TEXT.body)
        .text_color(p.muted)
        .whitespace_normal()
        .child(text)
        .child(aloud("unsupported", "paragraph", text)),
    );
    return;
  }
  lines.add(status(info, p));
  lines.add(speedTest(info, width, p, a));
  if (info.ping.on) lines.add(pings(info, width, p));
  lines.add(
    v_flex()
      .id("net-connection")
      .gap(2)
      .child(div().pb(SPACE.xs).child(sectionTitle("Connection", p)))
      .children(details(info, p, a)),
  );
}

/** The top bar's right side on the Network page: when it last looked. */
export function checkedWords(check: OnlineCheck | null, clock: ClockStyle): string | null {
  return check ? `checked ${formatClock(check.at / 1000, clock)}` : null;
}
