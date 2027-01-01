import { describe, expect, it } from "vitest";
import {
  band,
  formatMbps,
  nextLight,
  nmcliFields,
  parseLinux,
  parseMac,
  parsePing,
  pingRefused,
  parseProbe,
  parseTrace,
  splitSections,
  verdict,
  vpnName,
  type OnlineCheck,
} from "../src/core/net.ts";

// Made-up addresses: private ranges and the ones set aside for documentation.
const linux = (over: Record<string, string> = {}) => {
  const parts: Record<string, string> = {
    route4: JSON.stringify([
      { dst: "1.1.1.1", gateway: "192.168.1.1", dev: "wlan0", prefsrc: "192.168.1.24", uid: 1000 },
    ]),
    route6: "",
    addr: JSON.stringify([
      { ifname: "lo", flags: ["LOOPBACK", "UP"], link_type: "loopback", addr_info: [] },
      {
        ifname: "wlan0",
        flags: ["BROADCAST", "UP", "LOWER_UP"],
        link_type: "ether",
        addr_info: [
          { family: "inet", local: "192.168.1.24", scope: "global" },
          { family: "inet6", local: "2001:db8::24", scope: "global" },
          { family: "inet6", local: "fe80::1", scope: "link" },
        ],
      },
      {
        ifname: "tailscale0",
        flags: ["POINTOPOINT", "UP", "LOWER_UP"],
        link_type: "none",
        addr_info: [{ family: "inet", local: "100.64.0.5", scope: "global" }],
      },
    ]),
    devices: "wlan0:wifi:connected:Home\\:Net\ntailscale0:tun:connected (externally):tailscale0",
    show: "GENERAL.TYPE:wifi\nGENERAL.METERED:no (guessed)\nIP4.DNS[1]:192.168.1.1\nIP4.DNS[2]:9.9.9.9",
    wireless: "",
    wifi: "no:Neighbour:40:2412 MHz:54 Mbit/s\nyes:Home\\:Net:72:5180 MHz:866 Mbit/s",
    iw: "",
    speed: "",
    resolved: "Link 3 (wlan0): 192.168.1.1",
    resolv: "nameserver 127.0.0.53",
    ...over,
  };
  return Object.entries(parts)
    .map(([k, v]) => `@@${k}\n${v}`)
    .join("\n");
};

describe("splitSections and nmcliFields", () => {
  it("splits a script's output at its markers", () => {
    const s = splitSections("@@a\none\ntwo\n@@b\n\n@@c\nthree");
    expect([...s]).toEqual([
      ["a", "one\ntwo"],
      ["b", ""],
      ["c", "three"],
    ]);
  });

  it("reads nmcli's escaped colons", () => {
    expect(nmcliFields("yes:Home\\:Net:72")).toEqual(["yes", "Home:Net", "72"]);
  });
});

describe("parseLinux", () => {
  it("reads the Wi-Fi in use, its addresses, router, DNS and a VPN on the side", () => {
    expect(parseLinux(linux())).toEqual({
      device: "wlan0",
      kind: "wifi",
      ssid: "Home:Net",
      signal: 72,
      band: "5 GHz",
      rateMbps: 866,
      ipv4: "192.168.1.24",
      ipv6: "2001:db8::24",
      gateway: "192.168.1.1",
      dns: ["192.168.1.1", "9.9.9.9"],
      vpn: { name: "Tailscale", carries: false },
      metered: false,
    });
  });

  it("falls back to iw, systemd-resolved and resolv.conf without NetworkManager", () => {
    const c = parseLinux(
      linux({
        devices: "",
        show: "",
        wifi: "",
        iw: "Connected to 00:11:22:33:44:55 (on wlan0)\n\tSSID: Cafe\n\tfreq: 2437.0\n\tsignal: -60 dBm\n\ttx bitrate: 144.4 MBit/s",
        resolved: "",
      }),
    );
    expect(c).toMatchObject({ ssid: "Cafe", band: "2.4 GHz", signal: 80, rateMbps: 144.4 });
    expect(c.dns).toEqual(["127.0.0.53"]);
  });

  it("knows a cable and its speed, and a VPN that carries the traffic", () => {
    const wired = parseLinux(
      linux({
        route4: JSON.stringify([{ dev: "eth0", gateway: "10.0.0.1", prefsrc: "10.0.0.7" }]),
        devices: "eth0:ethernet:connected:Wired",
        wireless: "",
        speed: "1000",
      }).replace("@@wireless\n\n", ""),
    );
    expect(wired).toMatchObject({ kind: "ethernet", rateMbps: 1000, ssid: null, signal: null });
    const tunnel = parseLinux(
      linux({
        route4: JSON.stringify([{ dev: "wg0", prefsrc: "10.8.0.2" }]),
        devices: "wg0:wireguard:connected:office",
        addr: "[]",
      }).replace("@@wireless\n\n", ""),
    );
    expect(tunnel).toMatchObject({ kind: "vpn", vpn: { name: "WireGuard (wg0)", carries: true } });
  });

  it("leaves out a VPN that's up but not connected: a stopped Tailscale keeps tailscale0", () => {
    const stopped = JSON.stringify([
      {
        ifname: "wlan0",
        flags: ["UP", "LOWER_UP"],
        link_type: "ether",
        addr_info: [{ family: "inet", local: "192.168.1.24", scope: "global" }],
      },
      {
        ifname: "tailscale0",
        flags: ["POINTOPOINT", "UP", "LOWER_UP"],
        link_type: "none",
        addr_info: [{ family: "inet6", local: "fe80::1", scope: "link" }],
      },
    ]);
    expect(parseLinux(linux({ addr: stopped })).vpn).toBeNull();
  });

  it("is empty with no route to the internet", () => {
    expect(parseLinux(linux({ route4: "", route6: "" })).device).toBeNull();
  });
});

describe("parseMac", () => {
  const mac = [
    "@@route4",
    "   route to: 1.1.1.1\ndestination: default\n    gateway: 192.168.1.1\n  interface: en0",
    "@@route6",
    "",
    "@@ifconfig",
    "lo0: flags=8049<UP,LOOPBACK,RUNNING,MULTICAST> mtu 16384",
    "\tinet 127.0.0.1 netmask 0xff000000",
    "en0: flags=8863<UP,BROADCAST,SMART,RUNNING,SIMPLEX,MULTICAST> mtu 1500",
    "\tinet6 fe80::1c2b%en0 prefixlen 64 secured scopeid 0xe",
    "\tinet 192.168.1.24 netmask 0xffffff00 broadcast 192.168.1.255",
    "\tinet6 2001:db8::99 prefixlen 64 autoconf temporary",
    "\tinet6 2001:db8::24 prefixlen 64 autoconf secured",
    "\tmedia: autoselect",
    "\tstatus: active",
    "utun0: flags=8051<UP,POINTOPOINT,RUNNING,MULTICAST> mtu 1380",
    "@@ports",
    "Hardware Port: Wi-Fi\nDevice: en0\nEthernet Address: 00:11:22:33:44:55\n\nHardware Port: Thunderbolt Bridge\nDevice: bridge0",
    "@@airport",
    "You are not associated with an AirPort network.",
    "@@summary",
    "  SSID : Home Net",
    "@@dns",
    "DNS configuration\n\nresolver #1\n  nameserver[0] : 192.168.1.1\n  nameserver[1] : 1.0.0.1\n  if_index : 14 (en0)",
  ].join("\n");

  it("reads the Wi-Fi network, addresses and DNS", () => {
    expect(parseMac(mac)).toMatchObject({
      device: "en0",
      kind: "wifi",
      ssid: "Home Net",
      ipv4: "192.168.1.24",
      ipv6: "2001:db8::24",
      gateway: "192.168.1.1",
      dns: ["192.168.1.1", "1.0.0.1"],
      vpn: null,
    });
  });

  it("leaves a name macOS hides unknown", () => {
    expect(parseMac(mac.replace("SSID : Home Net", "SSID : <redacted>")).ssid).toBeNull();
  });
});

describe("pingRefused", () => {
  it("counts a ping without an answer, or without a way there, as lost", () => {
    expect(pingRefused(0, "", false)).toBe(false);
    expect(pingRefused(1, "", false)).toBe(false);
    expect(pingRefused(2, "", true)).toBe(false);
    // Offline: iputils, busybox, macOS.
    expect(pingRefused(2, "ping: connect: Network is unreachable\n", false)).toBe(false);
    expect(pingRefused(1, "ping: sendto: Network unreachable\n", false)).toBe(false);
    expect(pingRefused(2, "ping: sendto: No route to host\n", true)).toBe(false);
    expect(pingRefused(68, "ping: sendto: Network is down\n", true)).toBe(false);
  });

  it("tells a ping that's missing, not allowed or another program's", () => {
    expect(pingRefused(127, "env: 'ping': No such file or directory\n", false)).toBe(true);
    expect(pingRefused(1, "ping: permission denied (are you root?)\n", false)).toBe(true);
    expect(
      pingRefused(2, "ping: socktype: SOCK_RAW\nping: socket: Operation not permitted\n", false),
    ).toBe(true);
    expect(pingRefused(2, "ping: invalid option -- 'W'\n", false)).toBe(true);
  });
});

describe("parseTrace, parsePing and parseProbe", () => {
  it("reads Cloudflare's trace", () => {
    expect(parseTrace("fl=1\nip=203.0.113.7\nloc=DE\nwarp=off\n")).toEqual({
      ip: "203.0.113.7",
      loc: "DE",
      warp: false,
    });
    expect(parseTrace("ip=2001:db8::7\nloc=XX1\nwarp=on")).toEqual({
      ip: "2001:db8::7",
      loc: null,
      warp: true,
    });
    expect(parseTrace("<html>sign in</html>")).toBeNull();
  });

  it("reads a ping's time on Linux and macOS, and a lost one", () => {
    expect(parsePing("64 bytes from 192.168.1.1: icmp_seq=1 ttl=64 time=3.42 ms")).toBe(3.42);
    expect(parsePing("64 bytes from 1.1.1.1: icmp_seq=0 ttl=57 time=12.345 ms")).toBe(12.345);
    expect(parsePing("1 packets transmitted, 0 received, 100% packet loss")).toBeNull();
  });

  it("splits a probe's body from curl's numbers", () => {
    expect(parseProbe("ip=203.0.113.7\n@@ 200 0.018 0.040 0.052\n")).toEqual({
      code: 200,
      connect: 0.018,
      total: 0.052,
      body: "ip=203.0.113.7",
    });
    expect(parseProbe("@@ 000 0 0 5.001")).toMatchObject({ code: 0 });
    expect(parseProbe("garbage")).toBeNull();
  });
});

describe("verdict", () => {
  const ok: OnlineCheck = {
    at: 0,
    link: true,
    routerMs: 3,
    routerOk: true,
    dns: true,
    internet: true,
    internetMs: 18.4,
    portal: false,
    trace: null,
    trace6: null,
  };

  it("says online, and how far the internet is", () => {
    expect(verdict(ok)).toMatchObject({ level: "ok", text: "Online · 18 ms to the internet" });
  });

  it("says where it breaks", () => {
    expect(verdict({ ...ok, link: false }).level).toBe("crit");
    expect(verdict({ ...ok, dns: false })).toMatchObject({ level: "warn" });
    expect(verdict({ ...ok, internet: false, portal: true }).text).toBe(
      "A sign-in page is in the way",
    );
    expect(verdict({ ...ok, internet: false }).detail).toContain("Your router answers");
    expect(verdict({ ...ok, internet: false, routerOk: null }).detail).toContain("Neither");
  });
});

describe("small words", () => {
  it("names bands, speeds and VPNs", () => {
    expect([band(2412), band(5180), band(5955), band(null)]).toEqual([
      "2.4 GHz",
      "5 GHz",
      "6 GHz",
      null,
    ]);
    expect([formatMbps(4.73), formatMbps(48), formatMbps(312.4), formatMbps(1240)]).toEqual([
      "4.7 Mbps",
      "48 Mbps",
      "312 Mbps",
      "1.24 Gbps",
    ]);
    expect([vpnName("tailscale0"), vpnName("wg0"), vpnName("tun1"), vpnName("eth0")]).toEqual([
      "Tailscale",
      "WireGuard (wg0)",
      "VPN (tun1)",
      "eth0",
    ]);
  });
});

describe("nextLight", () => {
  const up: OnlineCheck = {
    at: 0,
    link: true,
    routerMs: 3,
    routerOk: true,
    dns: true,
    internet: true,
    internetMs: 18,
    portal: false,
    trace: null,
    trace6: null,
  };
  const down: OnlineCheck = { ...up, internet: false, internetMs: null };
  const off = { lit: null, suspect: false };

  it("lights after two failed checks in a row, not after one", () => {
    const once = nextLight(off, down);
    expect(once.state).toEqual({ lit: null, suspect: true });
    const twice = nextLight(once.state, down);
    expect(twice.state.lit).toMatchObject({ level: "crit", word: "no internet" });
    expect(nextLight(once.state, up)).toEqual({ state: off, back: false });
  });

  it("names a sign-in page and a lost link, and says when it's back", () => {
    const portal = nextLight({ lit: null, suspect: true }, { ...down, portal: true });
    expect(portal.state.lit).toMatchObject({ level: "warn", word: "Wi-Fi sign-in" });
    const gone = nextLight({ lit: null, suspect: true }, { ...down, link: false });
    expect(gone.state.lit?.word).toBe("offline");
    expect(nextLight(gone.state, up)).toEqual({ state: off, back: true });
  });
});
