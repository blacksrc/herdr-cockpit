// The warnings' names: the same words on Claude's page, in Settings and for a
// screen reader. The status bar has less room, and a few are shorter there.

export type LightId =
  | "pace"
  | "context"
  | "cache"
  | "fast"
  | "stale"
  | "runaway"
  | "wait"
  | "hold"
  | "status";

export const WARNING_NAMES: Record<LightId, string> = {
  pace: "Runs out early",
  context: "Context nearly full",
  cache: "Cache going cold",
  fast: "Fast mode",
  stale: "Not reporting",
  runaway: "Runaway",
  wait: "Waiting for you",
  hold: "Stopped at the limit",
  status: "Trouble at Claude",
};

/** In the status bar, where its name is too long. */
export const WARNING_WORDS: Partial<Record<LightId, string>> = {
  context: "context full",
  wait: "needs you",
};
