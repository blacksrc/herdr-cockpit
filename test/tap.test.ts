import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseTapFile } from "../src/core/tap.ts";

const statusline = readFileSync(new URL("./fixtures/statusline.json", import.meta.url), "utf8");
const tapFile = (data: unknown, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ v: 1, at: 1795807000, terminal: "t2f", data, ...extra });
const pr = (v: unknown) => parseTapFile(tapFile({ session_id: "s1", pr: v }))?.pr;

describe("parseTapFile", () => {
  it("reads what Claude Code's status line reports", () => {
    const r = parseTapFile(tapFile(JSON.parse(statusline)));
    expect(r).toEqual({
      sessionId: "5f2b8c1e-3a4d-4e6f-9b7a-2c1d0e9f8a7b",
      terminal: "t2f",
      at: 1795807000,
      transcriptPath:
        "/home/dev/.claude/projects/-home-dev-projects-api/5f2b8c1e-3a4d-4e6f-9b7a-2c1d0e9f8a7b.jsonl",
      cwd: "/home/dev/projects/api",
      sessionName: "api refactor",
      modelId: "claude-opus-5-5",
      modelName: "Opus 5.5",
      effort: "max",
      fast: false,
      costUsd: 18.7,
      linesAdded: 120,
      linesRemoved: 30,
      apiMs: 1_200_000,
      context: { usedPct: 64, size: 1_000_000, tokens: 2 + 1298 + 638_700 },
      cache: { warm: true, expiresAt: 1795808400, ttl: "1h", hitRatio: 0.97, again: 45_000 },
      fiveHour: { usedPct: 42.5, resetsAt: 1795810800 },
      sevenDay: { usedPct: 68, resetsAt: 1796281200 },
      spend: null,
      pr: null,
    });
  });

  it("reads the pull request of the branch", () => {
    const url = "https://github.com/dev/api/pull/42";
    expect(pr({ number: 42, url, review_state: "changes_requested" })).toEqual({
      kind: "PR",
      number: 42,
      review: "changes_requested",
      url,
    });
    expect(pr({ number: 7, url, review_state: "approved", kind: "mr" })).toMatchObject({
      kind: "MR",
      review: "approved",
    });
    // Claude Code may leave out the state, and add others one day.
    expect(pr({ number: 42, url })?.review).toBeNull();
    expect(pr({ number: 42, url, review_state: "dismissed" })?.review).toBeNull();
    // Only an https page is opened.
    expect(pr({ number: 42, url: "file:///etc/passwd" })?.url).toBeNull();
    expect(pr({ number: 42 })?.url).toBeNull();
    expect(pr({ url })).toBeNull();
    expect(pr(undefined)).toBeNull();
  });

  it("handles the fields Claude Code leaves out early in a session", () => {
    const r = parseTapFile(
      tapFile(
        { session_id: "s1", context_window: { used_percentage: null, current_usage: null } },
        { terminal: "" },
      ),
    );
    expect(r).toMatchObject({
      sessionId: "s1",
      terminal: null,
      context: { usedPct: null, size: null, tokens: null },
      cache: null,
      fiveHour: null,
      sevenDay: null,
      effort: null,
    });
  });

  it("reads effort given as a plain string and a gateway spend limit", () => {
    const r = parseTapFile(
      tapFile({
        session_id: "s2",
        effort: "high",
        fast_mode: true,
        rate_limits: {
          spend_limit: {
            used_percentage: 104,
            resets_at: 1796000000,
            used_usd: 52,
            limit_usd: 50,
            period: "weekly",
          },
        },
      }),
    );
    expect(r?.effort).toBe("high");
    expect(r?.fast).toBe(true);
    expect(r?.spend).toEqual({
      usedPct: 104,
      resetsAt: 1796000000,
      usedUsd: 52,
      limitUsd: 50,
      period: "weekly",
    });
  });

  it("ignores windows without a usage number", () => {
    const r = parseTapFile(
      tapFile({ session_id: "s3", rate_limits: { five_hour: { resets_at: 1 } } }),
    );
    expect(r?.fiveHour).toBeNull();
  });

  it.each([
    ["not JSON", "{"],
    ["another version", JSON.stringify({ v: 2, data: { session_id: "x" } })],
    ["no session id", tapFile({ model: {} })],
    ["data that isn't an object", JSON.stringify({ v: 1, data: [] })],
  ])("rejects %s", (_why, text) => {
    expect(parseTapFile(text)).toBeNull();
  });
});
