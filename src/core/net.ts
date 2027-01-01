// The Network page's facts: how this computer reaches the internet (from its
// own tools, nothing sent anywhere), whether the internet answers, and what
// Cloudflare sees. Separate from Claude: nothing here knows about agents.
//
// Linux reads `ip`, NetworkManager's `nmcli` (or `iw`) and resolv.conf; macOS
// `route`, `ifconfig`, `networksetup` and `scutil`. A tool that's missing
// leaves its line unknown.

import type { Level } from "./model.ts";

export type LinkKind = "wifi" | "ethernet" | "vpn" | "cellular" | "other";

export interface Connection {
  /** The interface internet traffic leaves by: "wlp0s20f3", "en0". */
  device: string | null;
  kind: LinkKind | null;
  /** The Wi-Fi network's name; null when unknown, or hidden by the system. */
  ssid: string | null;
  /** Wi-Fi signal, 0–100. */
  signal: number | null;
  /** "2.4 GHz", "5 GHz", "6 GHz". */
  band: string | null;
  /** The link's rate, Mbit/s: the Wi-Fi rate or the cable's speed. */
  rateMbps: number | null;
  /** This computer's addresses on its network. */
  ipv4: string | null;
  ipv6: string | null;
  /** The router, where internet traffic goes first. */
  gateway: string | null;
  dns: string[];
  /** A VPN that's up, and whether internet traffic goes through it. */
  vpn: { name: string; carries: boolean } | null;
  /** The connection is marked metered (a phone's hotspot, say); null when unknown. */
  metered: boolean | null;
}

export const NO_CONNECTION: Connection = {
  device: null,
  kind: null,
  ssid: null,
  signal: null,
  band: null,
  rateMbps: null,
  ipv4: null,
  ipv6: null,
  gateway: null,
  dns: [],
  vpn: null,
  metered: null,
};

/** What Cloudflare's trace says about this connection. */
export interface Trace {
  /** The address the internet sees: your external IP. */
  ip: string;
  /** Country code, "DE". */
  loc: string | null;
  /** Cloudflare's own VPN (WARP) carries the traffic. */
  warp: boolean;
}

/** One look at whether the internet answers, step by step. */
export interface OnlineCheck {
  /** When, ms. */
  at: number;
  /** A network connection with a route to the internet. */
  link: boolean;
  /** The router answered a ping; null when it didn't (many don't) or there's none. */
  routerMs: number | null;
  routerOk: boolean | null;
  /** A name resolved; null when not checked. */
  dns: boolean | null;
  /** Cloudflare answered, and the time to connect over HTTPS (about one round trip) where that works. */
  internet: boolean;
  internetMs: number | null;
  /** A sign-in page (hotel or café Wi-Fi) answers in the internet's place. */
  portal: boolean;
  trace: Trace | null;
  /** The same over IPv6, when this computer has it. */
  trace6: Trace | null;
}

/** Cloudflare's trace over IPv4 and IPv6: one tiny HTTPS request each, by address (no name lookup). */
export const TRACE_URL = "https://1.1.1.1/cdn-cgi/trace";
export const TRACE6_URL = "https://[2606:4700:4700::1111]/cdn-cgi/trace";
/** Answers 204 over plain HTTP; a sign-in page answers anything else. */
export const PORTAL_URL = "http://cp.cloudflare.com/";
/** The name looked up to check DNS. */
export const DNS_NAME = "cloudflare.com";
/** Pinged for the internet line of the ping chart. */
export const PING_HOST = "1.1.1.1";

/**
 * Prints everything Linux knows about the connection, in sections ("@@name").
 * `ip route get` is a lookup in the routing table: it sends nothing. In
 * English, as nmcli's manual asks of scripts, but with every letter a Wi-Fi
 * network's name may have.
 */
export const LINUX_SCRIPT = `
export LC_ALL=C.UTF-8 LANGUAGE=
r4=$(ip -j route get 1.1.1.1 2>/dev/null)
dev=$(printf %s "$r4" | sed -n 's/.*"dev":"\\([^"]*\\)".*/\\1/p')
echo "@@route4"; printf '%s\\n' "$r4"
echo "@@route6"; ip -j -6 route get 2606:4700:4700::1111 2>/dev/null
echo "@@addr"; ip -j addr show 2>/dev/null
echo "@@devices"; nmcli -t -f DEVICE,TYPE,STATE,CONNECTION device 2>/dev/null
if [ -n "$dev" ]; then
  echo "@@show"; nmcli -t -f GENERAL.TYPE,GENERAL.METERED,IP4.DNS,IP6.DNS device show "$dev" 2>/dev/null
  if [ -d "/sys/class/net/$dev/wireless" ]; then
    echo "@@wireless"
    echo "@@wifi"; nmcli -t -f ACTIVE,SSID,SIGNAL,FREQ,RATE device wifi list ifname "$dev" --rescan no 2>/dev/null
    echo "@@iw"; iw dev "$dev" link 2>/dev/null
  fi
  echo "@@speed"; cat "/sys/class/net/$dev/speed" 2>/dev/null
  echo "@@resolved"; resolvectl dns "$dev" 2>/dev/null
fi
echo "@@resolv"; cat /etc/resolv.conf 2>/dev/null
`;

/** The same for macOS. */
export const MAC_SCRIPT = `
r4=$(route -n get 1.1.1.1 2>/dev/null)
dev=$(printf '%s\\n' "$r4" | awk '/interface:/{print $2; exit}')
echo "@@route4"; printf '%s\\n' "$r4"
echo "@@route6"; route -n get -inet6 2606:4700:4700::1111 2>/dev/null
echo "@@ifconfig"; ifconfig 2>/dev/null
echo "@@ports"; networksetup -listallhardwareports 2>/dev/null
if [ -n "$dev" ]; then
  echo "@@airport"; networksetup -getairportnetwork "$dev" 2>/dev/null
  echo "@@summary"; ipconfig getsummary "$dev" 2>/dev/null | grep -E '^ *SSID *:'
fi
echo "@@dns"; scutil --dns 2>/dev/null | sed -n '1,/^resolver #2/p'
`;

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown): string | null {
  return typeof v === "string" && v !== "" ? v : null;
}

/** A script's output split at its "@@name" lines. */
export function splitSections(text: string): Map<string, string> {
  const out = new Map<string, string>();
  let name: string | null = null;
  let lines: string[] = [];
  const flush = () => {
    if (name !== null) out.set(name, lines.join("\n").trim());
  };
  for (const line of text.split("\n")) {
    const m = /^@@([a-z0-9]+)\s*$/.exec(line);
    if (m?.[1]) {
      flush();
      name = m[1];
      lines = [];
    } else {
      lines.push(line);
    }
  }
  flush();
  return out;
}

function json(text: string | undefined): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** nmcli's terse fields: split at colons, `\:` being a colon inside a value. */
export function nmcliFields(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "\\" && i + 1 < line.length) {
      cur += line[i + 1];
      i++;
    } else if (c === ":") {
      out.push(cur);
      cur = "";
    } else {
      cur += c;
    }
  }
  out.push(cur);
  return out;
}

const VPN_NAMES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^tailscale/, "Tailscale"],
  [/^nordlynx/, "NordVPN"],
  [/^(mullvad|wg-mullvad)/, "Mullvad"],
  [/^proton/, "Proton VPN"],
  [/^zt/, "ZeroTier"],
  [/^wg/, "WireGuard"],
  [/^(tun|tap)/, "VPN"],
  [/^(ppp|ipsec)/, "VPN"],
];

function isVpnName(dev: string): boolean {
  return VPN_NAMES.some(([re]) => re.test(dev));
}

/** "tailscale0" → "Tailscale", "wg0" → "WireGuard (wg0)", "tun0" → "VPN (tun0)". */
export function vpnName(dev: string): string {
  const known = VPN_NAMES.find(([re]) => re.test(dev))?.[1];
  if (!known) return dev;
  return known === "WireGuard" || known === "VPN" ? `${known} (${dev})` : known;
}

/** The kind of link from an interface's name, when nothing better says. */
function kindFromName(dev: string): LinkKind {
  if (isVpnName(dev)) return "vpn";
  if (/^(wl|wlan|wifi|ath|ra)/.test(dev)) return "wifi";
  if (/^(ww|wwan|rmnet|usb)/.test(dev)) return "cellular";
  if (/^(en|eth|em|eno|enp|ens)/.test(dev)) return "ethernet";
  return "other";
}

/** Wi-Fi band from a frequency in MHz. */
export function band(mhz: number | null): string | null {
  if (mhz === null || !Number.isFinite(mhz) || mhz <= 0) return null;
  if (mhz < 3000) return "2.4 GHz";
  if (mhz < 5925) return "5 GHz";
  return "6 GHz";
}

function num(v: string | undefined | null): number | null {
  if (v == null) return null;
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n : null;
}

/** An `ip -j route get` answer: the device, router and source address used. */
function linuxRoute(text: string | undefined): {
  dev: string | null;
  gateway: string | null;
  src: string | null;
} {
  const v = json(text);
  const r = Array.isArray(v) && isObj(v[0]) ? v[0] : null;
  return {
    dev: r ? str(r.dev) : null,
    gateway: r ? str(r.gateway) : null,
    src: r ? str(r.prefsrc) : null,
  };
}

/** Connection facts from LINUX_SCRIPT's output. */
export function parseLinux(text: string): Connection {
  const s = splitSections(text);
  const r4 = linuxRoute(s.get("route4"));
  const r6 = linuxRoute(s.get("route6"));
  const dev = r4.dev ?? r6.dev;
  if (dev === null) return { ...NO_CONNECTION };

  // VPN interfaces that are connected, for one that doesn't carry the traffic.
  // Connected means up with an address beyond its own link: a stopped
  // Tailscale leaves tailscale0 up with only a link-local one.
  const addrs = json(s.get("addr"));
  const upVpn: string[] = [];
  const connected = new Set<string>();
  let ipv6: string | null = r6.src;
  if (Array.isArray(addrs)) {
    for (const i of addrs) {
      if (!isObj(i)) continue;
      const name = str(i.ifname);
      const flags = Array.isArray(i.flags) ? i.flags : [];
      const info = Array.isArray(i.addr_info) ? i.addr_info : [];
      const reachable = info.some((a) => isObj(a) && a.scope === "global");
      if (name && flags.includes("UP") && reachable) connected.add(name);
      if (name && connected.has(name) && (i.link_type === "none" || isVpnName(name)))
        upVpn.push(name);
      if (name === dev && ipv6 === null && Array.isArray(i.addr_info)) {
        const global = i.addr_info.find(
          (a) => isObj(a) && a.family === "inet6" && a.scope === "global" && a.temporary !== true,
        );
        if (isObj(global)) ipv6 = str(global.local);
      }
    }
  }

  // NetworkManager's word on the link's kind, when it runs.
  let kind: LinkKind | null = null;
  const nmTypes = new Map<string, string>();
  for (const line of (s.get("devices") ?? "").split("\n")) {
    const [d, type, state] = nmcliFields(line);
    if (d && type) nmTypes.set(d, type);
    if (
      d &&
      type &&
      state?.startsWith("connected") &&
      /^(tun|wireguard|vpn|ip-tunnel)$/.test(type) &&
      connected.has(d) &&
      !upVpn.includes(d)
    )
      upVpn.push(d);
  }
  const nm = nmTypes.get(dev);
  if (nm === "wifi") kind = "wifi";
  else if (nm === "ethernet") kind = "ethernet";
  else if (nm === "gsm" || nm === "cdma" || nm === "modem") kind = "cellular";
  else if (nm && /^(tun|wireguard|vpn|ip-tunnel)$/.test(nm)) kind = "vpn";
  if (s.has("wireless")) kind = "wifi";
  kind ??= kindFromName(dev);

  // Wi-Fi: nmcli's view of the network in use, else iw's.
  let ssid: string | null = null;
  let signal: number | null = null;
  let mhz: number | null = null;
  let rate: number | null = null;
  const active =
    kind === "wifi"
      ? (s.get("wifi") ?? "")
          .split("\n")
          .map(nmcliFields)
          .find((f) => f[0] === "yes")
      : undefined;
  if (active) {
    ssid = str(active[1]);
    signal = num(active[2]);
    mhz = num(active[3]);
    rate = num(active[4]);
  } else if (kind === "wifi" && s.get("iw")) {
    const iw = s.get("iw") ?? "";
    ssid = str(/^\s*SSID:\s*(.+)$/m.exec(iw)?.[1]?.trim());
    mhz = num(/^\s*freq:\s*([\d.]+)/m.exec(iw)?.[1]);
    const dbm = num(/^\s*signal:\s*(-?\d+)/m.exec(iw)?.[1]);
    signal = dbm === null ? null : Math.max(0, Math.min(100, 2 * (dbm + 100)));
    rate = num(/^\s*tx bitrate:\s*([\d.]+)/m.exec(iw)?.[1]);
  }
  if (kind !== "wifi") {
    const speed = num(s.get("speed"));
    rate = speed !== null && speed > 0 ? speed : null;
  }

  // DNS: NetworkManager's, else systemd-resolved's, else resolv.conf.
  const show = s.get("show") ?? "";
  let dns = [...show.matchAll(/^IP[46]\.DNS\[\d+\]:(.+)$/gm)].map((m) => (m[1] ?? "").trim());
  if (dns.length === 0) {
    const line = /^Link \d+ \([^)]*\):\s*(.*)$/m.exec(s.get("resolved") ?? "")?.[1] ?? "";
    dns = line.split(/\s+/).filter((x) => x !== "");
  }
  if (dns.length === 0) {
    dns = [...(s.get("resolv") ?? "").matchAll(/^nameserver\s+(\S+)/gm)].map((m) => m[1] ?? "");
  }
  const meteredWord = /^GENERAL\.METERED:(\w+)/m.exec(show)?.[1];
  const metered = meteredWord === "yes" ? true : meteredWord === "no" ? false : null;

  const vpnDev = kind === "vpn" ? dev : (upVpn[0] ?? null);
  return {
    device: dev,
    kind,
    ssid,
    signal,
    band: band(mhz),
    rateMbps: rate,
    ipv4: r4.src,
    ipv6,
    gateway: r4.gateway ?? r6.gateway,
    dns: dns.filter((d) => d !== "").slice(0, 3),
    vpn: vpnDev ? { name: vpnName(vpnDev), carries: vpnDev === dev } : null,
    metered,
  };
}

/** `route -n get` on macOS: "  interface: en0", "    gateway: 192.168.1.1". */
function macRoute(text: string | undefined): { dev: string | null; gateway: string | null } {
  const t = text ?? "";
  return {
    dev: str(/^\s*interface:\s*(\S+)/m.exec(t)?.[1]),
    gateway: str(/^\s*gateway:\s*(\S+)/m.exec(t)?.[1]),
  };
}

/** One interface's block of `ifconfig`. */
function ifconfigBlock(text: string, dev: string): string {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => l.startsWith(`${dev}:`));
  if (start < 0) return "";
  const end = lines.findIndex((l, i) => i > start && /^\S/.test(l));
  return lines.slice(start, end < 0 ? undefined : end).join("\n");
}

/** Connection facts from MAC_SCRIPT's output. */
export function parseMac(text: string): Connection {
  const s = splitSections(text);
  const r4 = macRoute(s.get("route4"));
  const r6 = macRoute(s.get("route6"));
  const dev = r4.dev ?? r6.dev;
  if (dev === null) return { ...NO_CONNECTION };
  const block = ifconfigBlock(s.get("ifconfig") ?? "", dev);
  const ipv4 = str(/^\s*inet (\d+\.\d+\.\d+\.\d+)/m.exec(block)?.[1]);
  const ipv6 =
    block
      .split("\n")
      .map((l) => /^\s*inet6 ([0-9a-f:]+)(?:%\S+)?\s.*$/i.exec(l))
      .filter((m): m is RegExpExecArray => m !== null)
      .find((m) => !/^fe80:/i.test(m[1] ?? "") && !/\btemporary\b/.test(m[0]))?.[1] ?? null;

  // The hardware port names the kind: "Wi-Fi", "Ethernet", "iPhone USB".
  let port: string | null = null;
  const ports = (s.get("ports") ?? "").split(/\n\s*\n/);
  for (const p of ports) {
    if (new RegExp(`^Device:\\s*${dev}\\s*$`, "m").test(p))
      port = str(/^Hardware Port:\s*(.+)$/m.exec(p)?.[1]?.trim());
  }
  let kind: LinkKind;
  if (isVpnName(dev) || dev.startsWith("utun")) kind = "vpn";
  else if (port && /wi-?fi|airport/i.test(port)) kind = "wifi";
  else if (port && /iphone|ipad|modem|cellular/i.test(port)) kind = "cellular";
  else if (port && /ethernet|lan|thunderbolt/i.test(port)) kind = "ethernet";
  else kind = kindFromName(dev);

  let ssid: string | null = null;
  if (kind === "wifi") {
    ssid = str(/Current Wi-Fi Network:\s*(.+)$/m.exec(s.get("airport") ?? "")?.[1]?.trim());
    const fromSummary = str(/^\s*SSID\s*:\s*(.+)$/m.exec(s.get("summary") ?? "")?.[1]?.trim());
    if (ssid === null && fromSummary !== null && !/redacted/i.test(fromSummary)) ssid = fromSummary;
  }
  const media = /^\s*media:.*\((\d+)(G|M)base/m.exec(block);
  const rate = media ? Number(media[1]) * (media[2] === "G" ? 1000 : 1) : null;
  const dns = [...(s.get("dns") ?? "").matchAll(/^\s*nameserver\[\d+\]\s*:\s*(\S+)/gm)].map(
    (m) => m[1] ?? "",
  );
  return {
    device: dev,
    kind,
    ssid,
    signal: null,
    band: null,
    rateMbps: kind === "ethernet" ? rate : null,
    ipv4,
    ipv6,
    gateway: r4.gateway ?? r6.gateway,
    dns: dns.filter((d) => d !== "").slice(0, 3),
    vpn: kind === "vpn" ? { name: vpnName(dev), carries: true } : null,
    metered: null,
  };
}

/** Cloudflare's trace: `ip=…`, `loc=…`, `warp=on|off` lines. Null without an address. */
export function parseTrace(text: string): Trace | null {
  const field = (k: string) => new RegExp(`^${k}=(.*)$`, "m").exec(text)?.[1]?.trim() ?? null;
  const ip = field("ip");
  if (!ip || !/^[0-9a-f.:]+$/i.test(ip)) return null;
  const loc = field("loc");
  return {
    ip,
    loc: loc && /^[A-Z]{2}$/.test(loc) ? loc : null,
    warp: /^(on|plus)$/.test(field("warp") ?? ""),
  };
}

/** A ping's round trip in ms, or null when it got no answer. */
export function parsePing(text: string): number | null {
  const m = /time[=<]\s*([\d.]+)\s*ms/.exec(text);
  return m?.[1] ? Number.parseFloat(m[1]) : null;
}

/**
 * Whether this system won't let Cockpit ping: there's no ping, or it isn't
 * allowed. Without a way to the host it fails too, but that's a lost ping.
 */
export function pingRefused(code: number, stderr: string, mac: boolean): boolean {
  if (/permission denied|not permitted|privilege/i.test(stderr)) return true;
  // No answer is 1 on Linux and 2 on macOS.
  if (code === 0 || code === (mac ? 2 : 1)) return false;
  return !/unreachable|no route|is down|assign requested address/i.test(stderr);
}

/** The curl `-w` line the probes end with: "@@ <code> <connect> <tls> <total>", seconds. */
export function parseProbe(
  text: string,
): { code: number; connect: number; total: number; body: string } | null {
  const at = text.lastIndexOf("\n@@ ");
  const tail = at < 0 ? (text.startsWith("@@ ") ? text : null) : text.slice(at + 1);
  if (tail === null) return null;
  const [, code, connect, , total] = tail.trim().split(/\s+/);
  const c = Number(code);
  if (!Number.isFinite(c)) return null;
  return {
    code: c,
    connect: Number(connect) || 0,
    total: Number(total) || 0,
    body: at < 0 ? "" : text.slice(0, at),
  };
}

export interface Verdict {
  level: Level;
  /** "Online · 18 ms to the internet", "No internet". */
  text: string;
  /** A sentence more, for the tooltip and the status bar's warning. */
  detail: string;
}

export function formatMs(ms: number): string {
  return ms < 1 ? "<1 ms" : `${Math.round(ms)} ms`;
}

/** What the steps add up to. */
export function verdict(c: OnlineCheck | null): Verdict {
  if (c === null) return { level: "idle", text: "Checking…", detail: "Looking at the connection." };
  if (!c.link)
    return {
      level: "crit",
      text: "Offline · no network",
      detail: "This computer has no network connection with a way to the internet.",
    };
  if (c.internet) {
    if (c.dns === false)
      return {
        level: "warn",
        text: "Online, but DNS isn't answering",
        detail:
          "The internet answers by address, but names don't resolve: most apps can't reach anything.",
      };
    return {
      level: "ok",
      text: c.internetMs === null ? "Online" : `Online · ${formatMs(c.internetMs)} to the internet`,
      detail: "The internet answers.",
    };
  }
  if (c.portal)
    return {
      level: "warn",
      text: "A sign-in page is in the way",
      detail:
        "This network wants you to sign in first (hotel or café Wi-Fi, say): open any web page to do it.",
    };
  return {
    level: "crit",
    text: "No internet",
    detail:
      c.routerOk === true
        ? "Your router answers, but the internet doesn't: the problem is past it (your provider, say)."
        : "Neither your router nor the internet answers: check the cable or Wi-Fi.",
  };
}

/** Shown instead of an address you'd rather not show. */
export const MASK = "•••••••••";

/** "312 Mbps", "4.7 Mbps", "1.24 Gbps". */
export function formatMbps(mbps: number): string {
  if (mbps >= 1000) return `${(mbps / 1000).toFixed(2)} Gbps`;
  if (mbps >= 100) return `${Math.round(mbps)} Mbps`;
  if (mbps >= 10) return `${mbps.toFixed(1).replace(/\.0$/, "")} Mbps`;
  return `${mbps.toFixed(1)} Mbps`;
}

/** "Wi-Fi", "Ethernet"… */
export function kindName(kind: LinkKind | null): string {
  switch (kind) {
    case "wifi":
      return "Wi-Fi";
    case "ethernet":
      return "Ethernet";
    case "vpn":
      return "VPN";
    case "cellular":
      return "Mobile";
    case "other":
      return "Network";
    default:
      return "Unknown";
  }
}

/** The warning that the internet is down. */
export interface NetLight {
  level: "warn" | "crit";
  /** In the status bar: "offline", "no internet", "Wi-Fi sign-in". */
  word: string;
  detail: string;
}

export interface LightState {
  lit: NetLight | null;
  /** One check failed: the next one decides, so a blip doesn't count. */
  suspect: boolean;
}

/** That warning after a check: on after two failures in a row; `back` when it goes off. */
export function nextLight(
  state: LightState,
  check: OnlineCheck | null,
): { state: LightState; back: boolean } {
  const v = verdict(check);
  if (v.level !== "crit" && v.level !== "warn") {
    return { state: { lit: null, suspect: false }, back: state.lit !== null };
  }
  if (state.lit === null && !state.suspect)
    return { state: { lit: null, suspect: true }, back: false };
  const word = check?.portal ? "Wi-Fi sign-in" : check?.link === false ? "offline" : "no internet";
  return {
    state: { lit: { level: v.level, word, detail: `${v.text}. ${v.detail}` }, suspect: false },
    back: false,
  };
}
