import { describe, expect, it } from "vitest";
import { pullOf } from "../src/core/pull.ts";
import type { PullRequest } from "../src/core/tap.ts";

const NOW = 1_797_940_800;
const url = "https://github.com/dev/api/pull/42";
const pull = (over: Partial<PullRequest>, ago = 10) =>
  pullOf({ kind: "PR", number: 42, review: null, url, ...over }, NOW - ago, NOW);
const mr = (review: PullRequest["review"]) => pull({ kind: "MR", review });

describe("an agent's pull request", () => {
  it("says how its review goes, when there's something to say", () => {
    expect(pull({ review: "changes_requested" })).toEqual({
      label: "PR 42, changes requested",
      level: "warn",
      detail: "Pull request 42 has a review that asks for changes.",
      url,
    });
    expect(pull({ review: "approved" })).toMatchObject({
      label: "PR 42, approved",
      level: "ok",
      detail: "Pull request 42 is approved.",
    });
    expect(pull({ review: "draft" })).toMatchObject({ label: "PR 42, draft", level: "idle" });
    expect(pull({ review: "pending" })).toMatchObject({
      label: "PR 42",
      level: "idle",
      detail: "Pull request 42 is open and not approved yet.",
    });
    expect(pull({})).toMatchObject({ label: "PR 42", detail: "Pull request 42 is open." });
  });

  it("calls it a merge request on GitLab, where approved means that it can be merged", () => {
    expect(mr("approved")).toMatchObject({
      label: "MR 42, ready to merge",
      level: "ok",
      detail: "Merge request 42 is ready to merge.",
    });
    expect(mr("draft").label).toBe("MR 42, draft");
    expect(mr("pending").detail).toBe("Merge request 42 is open and not approved yet.");
  });

  it("says how old that is, once the agent has been quiet for a while", () => {
    expect(pull({ review: "approved" }, 299).detail).not.toContain("seen");
    expect(pull({ review: "approved" }, 25 * 60).detail).toBe(
      "Pull request 42 is approved (seen 25m ago).",
    );
  });
});
