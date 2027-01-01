// The pull request of the branch an agent is on, in words. Claude Code looks it
// up and tells its status line, so Cockpit knows it as of the last time that ran.

import { formatAgo } from "./format.ts";
import type { Level } from "./model.ts";
import type { PullRequest, Review } from "./tap.ts";

/** An agent's pull request, as its row shows it. */
export interface AgentPull {
  /** "PR 42, changes requested". */
  label: string;
  level: Level;
  /** What that means, in a sentence. */
  detail: string;
  /** Its page; null when Claude Code didn't say, or it isn't a safe one to open. */
  url: string | null;
}

/** What's said of each state: short in the row, in a sentence, and how much it matters. */
type Words = readonly [word: string | null, sentence: string, level: Level];
const GITHUB: Readonly<Record<Review, Words>> = {
  approved: ["approved", "is approved", "ok"],
  changes_requested: ["changes requested", "has a review that asks for changes", "warn"],
  draft: ["draft", "is a draft", "idle"],
  pending: [null, "is open and not approved yet", "idle"],
};
const WORDS = {
  PR: GITHUB,
  // For GitLab "approved" says that nothing stands in the way of merging it.
  MR: { ...GITHUB, approved: ["ready to merge", "is ready to merge", "ok"] },
} as const;
const NAMES = { PR: "Pull request", MR: "Merge request" } as const;

/** It's worth saying how old the state is from here on, seconds. */
const OLD_SEC = 5 * 60;

/** `at`: when Claude Code said so, unix seconds. */
export function pullOf(
  { kind, number, review, url }: PullRequest,
  at: number,
  now: number,
): AgentPull {
  const [word, sentence, level] =
    review === null ? ([null, "is open", "idle"] as const) : WORDS[kind][review];
  const seen = now - at >= OLD_SEC ? ` (seen ${formatAgo(now - at)})` : "";
  return {
    label: word === null ? `${kind} ${number}` : `${kind} ${number}, ${word}`,
    level,
    detail: `${NAMES[kind]} ${number} ${sentence}${seen}.`,
    url,
  };
}
