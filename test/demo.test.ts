import { describe, expect, it } from "vitest";
import { datesView, dayOf } from "../src/core/dates.ts";
import { demoInput, demoOwnDates, demoRequests } from "../src/core/demo.ts";
import { buildModel } from "../src/core/model.ts";

describe("demo", () => {
  const m = buildModel(demoInput(Date.UTC(2026, 10, 27, 12, 0) / 1000));

  it("shows made-up agents only, the one that waits for you first", () => {
    expect(m.agents.map((a) => a.name)).toEqual([
      "test-runner",
      "api-refactor",
      "landing-page",
      "db-migrations",
      "docs-site",
    ]);
  });

  it("shows every instrument in an interesting state", () => {
    expect(m.tape.level).toBe("crit");
    expect(m.fiveHour?.glide?.mark).toBe("above");
    expect(m.outlook?.title).toBe("Runs out around 14:00");
    expect(m.glide?.curve.length).toBeGreaterThan(100);
    expect(m.lights.filter((l) => l.on).map((l) => l.id)).toEqual(["pace", "wait"]);
  });

  it("finishes a request every few seconds, the same ones however often you look", () => {
    const now = Date.UTC(2026, 11, 28, 12, 0, 0, 400);
    const list = demoRequests(now);
    expect(list.length).toBeGreaterThan(8);
    expect(list.length).toBeLessThan(25);
    expect(list.every((r) => r.t <= now && r.t > now - 60_000)).toBe(true);
    const later = demoRequests(now + 5000);
    expect(later.filter((r) => r.t <= now)).toEqual(list.filter((r) => r.t > now + 5000 - 60_000));
  });

  it("fills the CO₂ page: a month of days, and today by agent", () => {
    const v = m.co2.view;
    expect(v?.today).toBe("251 g");
    expect(v?.bars.filter((b) => b.grams > 0)).toHaveLength(13);
    expect(v?.totals.map((t) => t.label)).toEqual([
      "November",
      "Since 28 Oct",
      "Electricity today",
      "Water today",
    ]);
    expect(v?.agents.map((a) => a.name)).toEqual([
      "api-refactor",
      "landing-page",
      "test-runner",
      "db-migrations",
      "docs-site",
      "Closed, or outside Herdr",
    ]);
  });
});

describe("demo dates", () => {
  it("makes up two dates of your own in the next four weeks, the first soon", () => {
    const today = dayOf(2026, 12, 25);
    const v = datesView([demoOwnDates(today)], [], today);
    expect(v.lanes[0]?.marks.map((m) => [m.index, m.dayOff])).toEqual([
      [2, false],
      [17, true],
    ]);
    expect(v.list.map((r) => r.name)).toEqual(["Alex's birthday", "Day off"]);
  });
});
