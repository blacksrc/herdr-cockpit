import { describe, expect, it } from "vitest";
import { isClaudeCodeComponent, parseStatusSummary } from "../src/core/status.ts";

// The shape of status.claude.com/api/v2/summary.json, as read on 2026-11-28.
function summary(over: {
  indicator?: string;
  components?: Array<[string, string]>;
  incidents?: Array<{ name: string; impact: string; status: string; components: string[] }>;
}) {
  return {
    page: { name: "Claude", url: "https://status.claude.com" },
    status: { indicator: over.indicator ?? "none", description: "All Systems Operational" },
    components: (
      over.components ?? [
        ["claude.ai", "operational"],
        ["Claude API (api.anthropic.com)", "operational"],
        ["Claude Code", "operational"],
      ]
    ).map(([name, status]) => ({ name, status })),
    incidents: (over.incidents ?? []).map((i) => ({
      name: i.name,
      impact: i.impact,
      status: i.status,
      components: i.components.map((name) => ({ name })),
    })),
  };
}

const incident = (status: string) =>
  summary({
    incidents: [
      {
        name: "Elevated errors in Claude Code",
        impact: "minor",
        status,
        components: ["Claude Code"],
      },
    ],
  });

describe("isClaudeCodeComponent", () => {
  it("knows Claude Code and the API it runs on", () => {
    expect(isClaudeCodeComponent("Claude Code")).toBe(true);
    expect(isClaudeCodeComponent("Claude API (api.anthropic.com)")).toBe(true);
    expect(isClaudeCodeComponent("claude.ai")).toBe(false);
    expect(isClaudeCodeComponent("Claude Console (platform.claude.com)")).toBe(false);
  });
});

describe("parseStatusSummary", () => {
  it("stays quiet for problems elsewhere when watching Claude Code", () => {
    // What the page said when this was written: claude.ai slow, an add-in incident.
    const json = summary({
      indicator: "minor",
      components: [
        ["claude.ai", "degraded_performance"],
        ["Claude API (api.anthropic.com)", "operational"],
        ["Claude Code", "operational"],
      ],
      incidents: [
        {
          name: "Claude for Microsoft 365 add-in missing for some users",
          impact: "major",
          status: "monitoring",
          components: ["Claude for Microsoft 365"],
        },
      ],
    });
    expect(parseStatusSummary(json, "claude")?.level).toBe("none");
    // Watching everything follows the page's own rating ("minor"), not the
    // add-in incident's.
    const all = parseStatusSummary(json, "all");
    expect(all?.level).toBe("minor");
    expect(all?.problems).toContain("claude.ai: degraded performance");
  });

  it("goes amber when Claude Code is degraded, red when the API is down", () => {
    expect(
      parseStatusSummary(
        summary({ components: [["Claude Code", "degraded_performance"]] }),
        "claude",
      ),
    ).toMatchObject({ level: "minor", summary: "Claude Code: degraded performance" });
    expect(
      parseStatusSummary(
        summary({ components: [["Claude API (api.anthropic.com)", "major_outage"]] }),
        "claude",
      )?.level,
    ).toBe("major");
  });

  it("counts open incidents that name Claude Code, and not resolved ones", () => {
    expect(parseStatusSummary(incident("investigating"), "claude")).toMatchObject({
      level: "minor",
      problems: ["Elevated errors in Claude Code (investigating)"],
    });
    expect(parseStatusSummary(incident("resolved"), "claude")?.level).toBe("none");
  });

  it("rejects anything that isn't a status page summary", () => {
    expect(parseStatusSummary(null, "claude")).toBeNull();
    expect(parseStatusSummary({ status: {} }, "claude")).toBeNull();
    expect(parseStatusSummary("<html>", "all")).toBeNull();
  });

  it("goes red for everything when the page itself says major", () => {
    expect(parseStatusSummary(summary({ indicator: "major" }), "all")?.level).toBe("major");
  });
});
