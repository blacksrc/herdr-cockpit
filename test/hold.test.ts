import { describe, expect, it } from "vitest";
import {
  heldAt,
  limitHit,
  limitName,
  menuShowing,
  MAX_TRIES,
  RESUME_DELAY_SEC,
  RESUME_WITHIN_SEC,
  RETRY_SEC,
  resumeDue,
} from "../src/core/hold.ts";

const RESET = 1_795_828_800;

/** What Claude Code writes when a request runs into a usage limit (made-up values). */
function refusal(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    type: "assistant",
    isSidechain: false,
    timestamp: "2026-11-28T09:00:00.000Z",
    message: {
      model: "<synthetic>",
      role: "assistant",
      content: [{ type: "text", text: "You've hit your 5-hour limit · resets 2:20am" }],
      usage: { input_tokens: 0, output_tokens: 0 },
    },
    apiError: "usage_limit_reached",
    apiErrorParams: {
      rate_limit_info: { status: "rejected", resetsAt: RESET, rateLimitType: "five_hour" },
    },
    quotaLimits: { status: "rejected", resetsAt: RESET, rateLimitType: "five_hour" },
    isApiErrorMessage: true,
    ...over,
  };
}

describe("limitHit", () => {
  it("reads the limit and when it resets", () => {
    expect(limitHit(refusal())).toEqual({ resetsAt: RESET, kind: "five_hour" });
  });

  it("falls back to the quota block, and takes milliseconds too", () => {
    const hit = limitHit(
      refusal({
        apiErrorParams: {},
        quotaLimits: { resetsAt: RESET * 1000, rateLimitType: "seven_day" },
      }),
    );
    expect(hit).toEqual({ resetsAt: RESET, kind: "seven_day" });
  });

  it("reads older versions' text", () => {
    const old = {
      type: "assistant",
      isApiErrorMessage: true,
      message: { content: [{ type: "text", text: `Claude AI usage limit reached|${RESET}` }] },
    };
    expect(limitHit(old)).toEqual({ resetsAt: RESET, kind: null });
  });

  it.each([
    [
      "an ordinary reply",
      { type: "assistant", message: { content: [{ type: "text", text: "hi" }] } },
    ],
    ["another error", refusal({ apiError: "overloaded", isApiErrorMessage: true })],
    ["a refusal without a reset time", refusal({ apiErrorParams: {}, quotaLimits: {} })],
    ["a person's line", refusal({ type: "user" })],
  ])("ignores %s", (_why, entry) => {
    expect(limitHit(entry)).toBeNull();
  });
});

describe("limitName", () => {
  it("names the limits", () => {
    expect(limitName("five_hour")).toBe("5-hour");
    expect(limitName("seven_day")).toBe("weekly");
    expect(limitName("seven_day_opus")).toBe("weekly Opus");
    expect(limitName(null)).toBe("usage");
  });
});

describe("heldAt", () => {
  const hit = { resetsAt: RESET, kind: "five_hour" };
  const stopped = { t: RESET - 3600, limit: hit };

  it("holds an agent whose last turn ran into a limit", () => {
    expect(heldAt(stopped, false, RESET - 600)).toEqual(hit);
    expect(heldAt(stopped, false, RESET + 600)).toEqual(hit);
  });

  it("lets go once it works again, or ended its turn otherwise", () => {
    expect(heldAt(stopped, true, RESET - 600)).toBeNull();
    expect(heldAt({ t: RESET - 60, limit: null }, false, RESET - 30)).toBeNull();
    expect(heldAt(undefined, false, RESET)).toBeNull();
  });

  it("counts a reset long past as missed", () => {
    expect(heldAt(stopped, false, RESET + RESUME_WITHIN_SEC + 1)).toBeNull();
  });
});

describe("resumeDue", () => {
  const hit = { resetsAt: RESET, kind: "five_hour" };
  const due = RESET + RESUME_DELAY_SEC;

  it("waits a few minutes after the reset, for Claude Code to carry on by itself", () => {
    expect(resumeDue(hit, RESET, undefined)).toBe(false);
    expect(resumeDue(hit, due - 1, undefined)).toBe(false);
    expect(resumeDue(hit, due, undefined)).toBe(true);
  });

  it("leaves a reset long past to you", () => {
    expect(resumeDue(hit, RESET + RESUME_WITHIN_SEC + 1, undefined)).toBe(false);
  });

  it("tries again a while later, a few times at most", () => {
    const once = { count: 1, at: due };
    expect(resumeDue(hit, due + 10, once)).toBe(false);
    expect(resumeDue(hit, due + RETRY_SEC, once)).toBe(true);
    expect(resumeDue(hit, due + RETRY_SEC, { count: MAX_TRIES, at: due })).toBe(false);
  });
});

describe("menuShowing", () => {
  const prompt = [
    "  Usage limit reached · resets 7:20am",
    "",
    "────",
    "❯ ",
    "────",
    "  ? for shortcuts",
  ];
  const menu = [
    "  What do you want to do?",
    "",
    "  ❯ 1. Switch to usage credits",
    "    2. Upgrade your plan",
    "    3. Stop and wait for limit to reset",
  ];

  it("sees Claude Code's menus, whose Enter picks an option", () => {
    expect(menuShowing([...prompt, ...menu].join("\n"))).toBe(true);
    expect(menuShowing("❯ 2. Yes, and don't ask again\n")).toBe(true);
  });

  it("lets an empty prompt through, and a menu long scrolled away", () => {
    expect(menuShowing(prompt.join("\n"))).toBe(false);
    const away = [...menu, ...Array.from({ length: 30 }, (_, i) => `line ${i}`), ...prompt];
    expect(menuShowing(away.join("\n"))).toBe(false);
  });
});
