import { describe, expect, it } from "vitest";
import {
  DEFAULT_CONFIG,
  FIELDS,
  checkValue,
  fieldFor,
  getAt,
  glideMs,
  parseConfigText,
  resolveConfig,
  SETTINGS_GROUPS,
  serializeConfig,
  withValue,
} from "../src/core/config.ts";
import { CALENDARS } from "../src/core/calendars/index.ts";
import { DATE_KINDS } from "../src/core/dates.ts";

const values = (path: string) => {
  const f = FIELDS.find((x) => x.path === path);
  return f?.control.kind === "choice" ? f.control.choices.map((c) => Number(c.value)) : [];
};

describe("defaults", () => {
  it("turns every instrument on, except reset times and the strip's smart and quiet modes", () => {
    expect(DEFAULT_CONFIG.strip).toEqual({
      speed: true,
      range: true,
      fiveHour: true,
      glide: true,
      sevenDay: true,
      context: true,
      lights: true,
      resetTimes: false,
      smart: false,
      quiet: false,
    });
    expect(Object.values(DEFAULT_CONFIG.panel).every(Boolean)).toBe(true);
  });

  it("warns about everything but the status page, which reads the network and waits for a yes", () => {
    const { status, ...rest } = DEFAULT_CONFIG.lights;
    expect(status).toBe(false);
    expect(Object.values(rest).every(Boolean)).toBe(true);
  });

  it("explains every setting on hover", () => {
    const short = FIELDS.filter((f) => f.help.length < 30).map((f) => f.path);
    expect(short).toEqual([]);
  });

  it("offers threshold choices that can't contradict each other", () => {
    expect(Math.max(...values("fuel.critBelow"))).toBeLessThan(
      Math.min(...values("fuel.warnBelow")),
    );
    expect(Math.max(...values("context.warnAt"))).toBeLessThan(
      Math.min(...values("context.critAt")),
    );
  });

  it("offers only choices its own checks accept", () => {
    for (const f of FIELDS) {
      if (f.control.kind !== "choice" && f.control.kind !== "styles") continue;
      for (const c of f.control.choices) {
        expect({ path: f.path, value: c.value, ...checkValue(f, c.value) }).toMatchObject({
          ok: true,
        });
      }
    }
  });

  it.each(FIELDS.map((f) => [f.path, f] as const))(
    "%s has a default that passes its own check",
    (path, f) => {
      expect(checkValue(f, f.def)).toMatchObject({ ok: true });
      expect(getAt(DEFAULT_CONFIG, path)).toEqual(f.def);
    },
  );

  it("has unique paths", () => {
    const paths = FIELDS.map((f) => f.path);
    expect(new Set(paths).size).toBe(paths.length);
  });
});

describe("resolveConfig", () => {
  it("uses the defaults for a missing file", () => {
    expect(resolveConfig(undefined)).toEqual({ config: DEFAULT_CONFIG, warnings: [] });
    expect(parseConfigText(null)).toEqual({ config: DEFAULT_CONFIG, warnings: [] });
  });

  it("keeps valid settings and fills in the rest", () => {
    const { config, warnings } = resolveConfig({
      strip: { sevenDay: false },
      speed: { count: "output", windowSec: 300 },
    });
    expect(warnings).toEqual([]);
    expect(config.strip.sevenDay).toBe(false);
    expect(config.strip.speed).toBe(true);
    expect(config.speed.count).toBe("output");
    expect(config.speed.windowSec).toBe(300);
  });

  it("falls back on invalid values, with a warning for each", () => {
    const { config, warnings } = resolveConfig({
      strip: { speed: "yes" },
      speed: { count: "fast", windowSec: 5 },
      fuel: { show: "left" },
    });
    expect(config.strip.speed).toBe(true);
    expect(config.speed.count).toBe("new");
    expect(config.speed.windowSec).toBe(120);
    expect(warnings).toHaveLength(3);
    expect(warnings.join("\n")).toContain("strip.speed: expected true or false");
    expect(warnings.join("\n")).toContain('speed.count: expected one of "new", "all", "output"');
    expect(warnings.join("\n")).toContain("speed.windowSec: expected 30 to 900");
  });

  it("reports unknown keys and ignores them", () => {
    const { warnings } = resolveConfig({ strip: { rainbow: true }, colours: {}, version: 2 });
    expect(warnings).toEqual([
      "version: expected 1, found 2",
      "strip.rainbow: not a Cockpit setting (ignored)",
      "colours: not a Cockpit setting (ignored)",
    ]);
  });

  it("reads the old speed.scaleMax into the tape scale, without a warning", () => {
    const auto = resolveConfig({ speed: { scaleMax: null } });
    expect(auto).toEqual({ config: DEFAULT_CONFIG, warnings: [] });
    const fixed = resolveConfig({ speed: { scaleMax: 40_000 } });
    expect(fixed.warnings).toEqual([]);
    expect(fixed.config.speed.scale).toBe("50k");
    expect(resolveConfig({ speed: { scaleMax: 40_000, scale: "1h" } }).config.speed.scale).toBe(
      "1h",
    );
  });

  it("rounds numbers", () => {
    expect(resolveConfig({ speed: { windowSec: 120.4 } }).config.speed.windowSec).toBe(120);
  });

  it("keeps thresholds in order", () => {
    const fuel = resolveConfig({ fuel: { warnBelow: 10, critBelow: 20 } });
    expect(fuel.config.fuel).toMatchObject({ warnBelow: 40, critBelow: 15 });
    expect(fuel.warnings[0]).toContain("fuel.critBelow must be below fuel.warnBelow");
    const ctx = resolveConfig({ context: { warnAt: 95, critAt: 90 } });
    expect(ctx.config.context).toMatchObject({ warnAt: 80, critAt: 90 });
  });

  it("says so when the file isn't JSON", () => {
    const { config, warnings } = parseConfigText("{ nope");
    expect(config).toEqual(DEFAULT_CONFIG);
    expect(warnings[0]).toMatch(/^config\.json is not valid JSON/);
  });

  it("rejects a file that isn't an object", () => {
    expect(resolveConfig([1, 2]).warnings).toEqual([
      "config.json: expected an object; using the defaults",
    ]);
  });
});

describe("withValue", () => {
  it("changes one setting without touching the original", () => {
    const next = withValue(DEFAULT_CONFIG, "strip.fiveHour", false);
    expect(next.strip.fiveHour).toBe(false);
    expect(DEFAULT_CONFIG.strip.fiveHour).toBe(true);
    expect(next.strip.sevenDay).toBe(true);
  });

  it("refuses unknown settings and invalid values", () => {
    expect(() => withValue(DEFAULT_CONFIG, "strip.nope", true)).toThrow(
      "Unknown setting: strip.nope",
    );
    expect(() => withValue(DEFAULT_CONFIG, "fuel.show", "half")).toThrow("fuel.show");
  });
});

describe("serializeConfig", () => {
  it("writes every setting and reads back the same config", () => {
    const changed = withValue(DEFAULT_CONFIG, "lights.fast", false);
    const text = serializeConfig(changed);
    expect(text.endsWith("\n")).toBe(true);
    expect(JSON.parse(text)).toMatchObject({ version: 1, lights: { fast: false } });
    expect(parseConfigText(text)).toEqual({ config: changed, warnings: [] });
  });
});

describe("Settings' groups", () => {
  it("has one for each thing", () => {
    expect(SETTINGS_GROUPS.map((g) => g.label)).toEqual([
      "Speed",
      "Limits",
      "Agents",
      "Warnings",
      "Network",
      "Dates",
      "CO₂",
      "General",
    ]);
  });

  it("has every setting with something on screen in exactly one group", () => {
    const onScreen = FIELDS.filter((f) => f.control.kind !== "file").map((f) => f.path);
    const grouped = SETTINGS_GROUPS.flatMap((g) => g.parts.flatMap((part) => part.settings));
    expect(grouped.toSorted()).toEqual(onScreen.toSorted());
  });

  it("tells settings with the same name apart by where they show", () => {
    for (const g of SETTINGS_GROUPS) {
      expect(new Set(g.parts.map((part) => part.title)).size).toBe(g.parts.length);
      for (const part of g.parts) {
        const labels = part.settings.map((path) => fieldFor(path)?.label);
        expect(new Set(labels).size).toBe(labels.length);
      }
    }
  });
});

describe("where the panel opens", () => {
  it("is at the side until a window is picked, also with an older config.json", () => {
    expect(DEFAULT_CONFIG.panel.place).toBe("side");
    expect(resolveConfig({ version: 1, panel: { setup: false } }).config.panel).toMatchObject({
      place: "side",
      setup: false,
    });
    expect(withValue(DEFAULT_CONFIG, "panel.place", "window").panel.place).toBe("window");
  });

  it("is the first choice in General", () => {
    const general = SETTINGS_GROUPS.find((g) => g.id === "general");
    expect(general?.parts[0]?.settings[0]).toBe("panel.place");
  });
});

describe("update settings", () => {
  it("checks once a day and installs by itself by default", () => {
    expect(DEFAULT_CONFIG.updates).toEqual({ check: true, auto: true });
  });
});

describe("network settings", () => {
  it("charts pings, shows the external IP and leaves its warning off by default", () => {
    expect(DEFAULT_CONFIG.net).toEqual({ ping: true, light: false, hideIp: false });
  });
});

describe("the speed bar's look", () => {
  it("is Tide until another is picked, also with an older config.json", () => {
    expect(DEFAULT_CONFIG.speed.style).toBe("tide");
    expect(resolveConfig({ version: 1, speed: { unit: "tokens" } }).config.speed.style).toBe(
      "tide",
    );
    expect(withValue(DEFAULT_CONFIG, "speed.style", "bar").speed.style).toBe("bar");
  });

  it("can be another one every day", () => {
    const { config, warnings } = resolveConfig({ speed: { style: "surprise" } });
    expect(config.speed.style).toBe("surprise");
    expect(warnings).toEqual([]);
  });

  it("falls back to Tide for one it doesn't know", () => {
    const { config, warnings } = resolveConfig({ speed: { style: "disco" } });
    expect(config.speed.style).toBe("tide");
    expect(warnings.join()).toContain("speed.style");
  });
});

describe("dates settings", () => {
  it("picks no calendar, every kind of date but traditions, and the dot, by default", () => {
    expect(Object.keys(DEFAULT_CONFIG.calendars)).toEqual(CALENDARS.map((c) => c.id));
    expect(Object.values(DEFAULT_CONFIG.calendars)).not.toContain(true);
    expect(DEFAULT_CONFIG.dates).toEqual({
      dayOff: true,
      flag: true,
      tradition: false,
      people: true,
      culture: true,
      dot: true,
    });
  });

  it("has a switch for each calendar, named and explained by the calendar", () => {
    const f = FIELDS.find((x) => x.path === "calendars.swedish");
    expect(f).toMatchObject({ type: "bool", label: "Swedish" });
    expect(f?.help).toContain("flag days");
  });

  it("reads calendars and kinds from config.json, and warns about one it doesn't know", () => {
    const { config, warnings } = resolveConfig({
      calendars: { persian: true, klingon: true },
      dates: { tradition: true },
    });
    expect(config.calendars).toEqual({ ...DEFAULT_CONFIG.calendars, persian: true });
    expect(config.dates.tradition).toBe(true);
    expect(warnings).toEqual(["calendars.klingon: not a Cockpit setting (ignored)"]);
  });

  it("lists every calendar and kind in the Dates group", () => {
    const dates = SETTINGS_GROUPS.find((g) => g.id === "dates");
    expect(dates?.parts[0]).toEqual({
      title: "Calendars",
      settings: CALENDARS.map((c) => `calendars.${c.id}`),
    });
    expect(dates?.parts[1]?.settings).toEqual(DATE_KINDS.map((k) => `dates.${k}`));
  });
});

describe("CO₂ settings", () => {
  it("keeps today's estimate out of the status bar until it's switched on", () => {
    expect(DEFAULT_CONFIG.co2.strip).toBe(false);
    expect(withValue(DEFAULT_CONFIG, "co2.strip", true).co2).toEqual({ strip: true, grid: 341 });
    expect(SETTINGS_GROUPS.find((g) => g.id === "co2")?.parts).toEqual([
      { title: "Status bar", settings: ["co2.strip"] },
      { title: "How it works", settings: ["co2.grid"] },
    ]);
  });

  it("starts with the average US power grid, and takes a number of one's own", () => {
    expect(DEFAULT_CONFIG.co2.grid).toBe(341);
    const f = fieldFor("co2.grid");
    const choices = f?.control.kind === "choice" ? f.control.choices : [];
    expect(choices.map((c) => [c.value, c.label])).toEqual([
      [341, "US"],
      [210, "EU"],
      [458, "World"],
    ]);
    expect(f?.help).toContain("US: 341 g of CO₂ per kWh, EU: 210 g of CO₂ per kWh");
    expect(resolveConfig({ co2: { grid: 45 } })).toMatchObject({
      config: { co2: { grid: 45 } },
      warnings: [],
    });
    const { config, warnings } = resolveConfig({ co2: { grid: -1 } });
    expect(config.co2.grid).toBe(341);
    expect(warnings).toEqual(["co2.grid: expected 0 to 2000; using 341"]);
  });
});

describe("refresh settings", () => {
  it("defaults to every 5 seconds with smooth bars, and allows 1 second", () => {
    expect(DEFAULT_CONFIG.pollSec).toBe(5);
    expect(DEFAULT_CONFIG.animation).toBe("smooth");
    expect(withValue(DEFAULT_CONFIG, "pollSec", 1).pollSec).toBe(1);
    expect(() => withValue(DEFAULT_CONFIG, "pollSec", 0)).toThrow("pollSec");
    expect(() => withValue(DEFAULT_CONFIG, "animation", "fast")).toThrow("animation");
  });

  it("turns the animation choice into a glide time", () => {
    expect(glideMs("off")).toBe(0);
    expect(glideMs("quick")).toBeLessThan(glideMs("smooth"));
  });

  it("offers every refresh choice it accepts", () => {
    const f = FIELDS.find((x) => x.path === "pollSec");
    const choices = f?.control.kind === "choice" ? f.control.choices : [];
    expect(choices.map((c) => c.value)).toEqual([1, 2, 5, 15, 30]);
    for (const c of choices) expect(f && checkValue(f, c.value)).toMatchObject({ ok: true });
  });
});
