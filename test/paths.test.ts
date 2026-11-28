import { describe, expect, it } from "vitest";
import { dirOfModule, moduleFromStack } from "../src/core/paths.ts";

describe("dirOfModule", () => {
  it("reads file URLs and plain paths, dropping the query", () => {
    expect(dirOfModule("file:///home/dev/.config/herdr-app/mods/cockpit/main.js?v=3")).toBe(
      "/home/dev/.config/herdr-app/mods/cockpit",
    );
    expect(dirOfModule("/home/dev/mods/cockpit-2/main.js")).toBe("/home/dev/mods/cockpit-2");
    expect(dirOfModule("file:///home/dev/my%20mods/cockpit/main.js")).toBe(
      "/home/dev/my mods/cockpit",
    );
  });

  it("gives up on anything else", () => {
    expect(dirOfModule(undefined)).toBeNull();
    expect(dirOfModule("main.js")).toBeNull();
    expect(dirOfModule("https://example.com/main.js")).toBeNull();
  });
});

describe("moduleFromStack", () => {
  it("finds the module in a QuickJS stack trace as Herdr prints it", () => {
    const stack = [
      "Error: where am I",
      "    at paths (/home/dev/.config/herdr-app/mods/cockpit/main.js?v=1:14:8)",
      "    at <anonymous> (eval_script:1047:67)",
    ].join("\n");
    expect(moduleFromStack(stack)).toBe("/home/dev/.config/herdr-app/mods/cockpit/main.js");
  });

  it("returns null without a module frame", () => {
    expect(moduleFromStack("Error\n    at <anonymous> (eval_script:1:1)")).toBeNull();
    expect(moduleFromStack(undefined)).toBeNull();
  });
});
