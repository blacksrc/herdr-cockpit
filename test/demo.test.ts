import { describe, expect, it } from "vitest";
import { demoInput } from "../src/core/demo.ts";
import { buildModel } from "../src/core/model.ts";

describe("demo", () => {
  const m = buildModel(demoInput(Date.UTC(2026, 10, 27, 12, 0) / 1000));

  it("shows made-up agents only", () => {
    expect(m.agents.map((a) => a.name)).toEqual([
      "api-refactor",
      "landing-page",
      "test-runner",
      "db-migrations",
      "docs-site",
    ]);
  });

  it("shows every instrument in an interesting state", () => {
    expect(m.tape.level).toBe("crit");
    expect(m.fiveHour?.glide?.mark).toBe("above");
    expect(m.fiveHour?.range?.level).toBe("warn");
    expect(m.glide?.curve.length).toBeGreaterThan(100);
    expect(m.lights.filter((l) => l.on).map((l) => l.id)).toEqual(["pace", "wait"]);
  });
});
