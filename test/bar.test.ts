import { describe, expect, it } from "vitest";
import { BAR_SIZES, barNow, barOf, keptBar, sizeOf } from "../src/core/bar.ts";
import {
  DEFAULT_CONFIG,
  fieldFor,
  SETTINGS_GROUPS,
  withValue,
  type CockpitConfig,
} from "../src/core/config.ts";

const withAll = (config: CockpitConfig, values: Record<string, unknown>): CockpitConfig =>
  Object.entries(values).reduce((c, [path, value]) => withValue(c, path, value), config);

describe("the status bar's sizes", () => {
  it("starts with the normal one", () => {
    expect(sizeOf(barNow(DEFAULT_CONFIG))).toBe("normal");
  });

  it("knows each size again after it was picked", () => {
    for (const { value } of BAR_SIZES) {
      const config = withAll(DEFAULT_CONFIG, barOf(value));
      expect(sizeOf(barNow(config))).toBe(value);
    }
  });

  it("has more in each size than in the one before", () => {
    const on = BAR_SIZES.map(({ value }) => {
      const size = barOf(value);
      return Object.keys(size).filter((path) => size[path]);
    });
    const [small = [], normal = [], everything = []] = on;
    expect(normal).toEqual(expect.arrayContaining(small));
    expect(everything).toEqual(expect.arrayContaining(normal));
    expect([small.length, normal.length, everything.length]).toEqual([4, 7, 10]);
  });

  it("never turns on the internet's warning, which sends requests, nor takes it for another size", () => {
    for (const { value } of BAR_SIZES) expect(barOf(value)).not.toHaveProperty("net.light");
    expect(sizeOf(barNow(withValue(DEFAULT_CONFIG, "net.light", true)))).toBe("normal");
  });

  it("is the person's own once one thing differs, and with the smart strip", () => {
    for (const path of ["strip.glide", "strip.smart", "co2.strip"])
      expect(sizeOf(barNow(withValue(DEFAULT_CONFIG, path, true)))).toBe(null);
    expect(sizeOf(barNow(withValue(DEFAULT_CONFIG, "strip.context", false)))).toBe(null);
  });

  it("turns the smart strip off: that shows one thing, whatever size is picked", () => {
    const smart = withValue(DEFAULT_CONFIG, "strip.smart", true);
    expect(withAll(smart, barOf("everything")).strip.smart).toBe(false);
  });

  it("sets only what its page in Settings shows", () => {
    const page = SETTINGS_GROUPS.find((g) => g.id === "bar")?.parts.flatMap((x) => x.settings);
    for (const path of Object.keys(barOf("everything"))) {
      expect(page).toContain(path);
      expect(fieldFor(path)?.type).toBe("bool");
    }
  });
});

describe("a bar of one's own", () => {
  const own = barNow(withValue(DEFAULT_CONFIG, "strip.glide", true));

  it("is read back as it was kept", () => {
    expect(keptBar(JSON.parse(JSON.stringify(own)))).toEqual(own);
  });

  it("is nothing when something in it is missing or wrong", () => {
    const { "strip.glide": _gone, ...rest } = own;
    for (const bad of [null, "x", {}, rest, { ...own, "strip.glide": 1 }])
      expect(keptBar(bad)).toBe(null);
  });

  it("leaves out what isn't a setting of the bar", () => {
    expect(keptBar({ ...own, "net.light": true, "lights.status": true })).toEqual(own);
  });
});
