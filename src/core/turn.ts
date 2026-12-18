// When an agent's current turn began, from the statuses Herdr reports each
// second, so its "now doing" line can leave out the last turn's steps. A new
// turn's first step reaches the transcript only once Claude Code has written
// that step (a median 24 s in); until then the old turn's last step would
// show, with its old age.

import type { Action } from "./doing.ts";
import type { AgentStatus } from "./model.ts";

/** A quiet spell (done or idle) this long before an agent works again starts a new turn; a shorter one is a flicker. */
export const TURN_GAP_MS = 3000;

export interface TurnTrack {
  /** Its status at the last look, and when that was (ms). */
  status: AgentStatus;
  at: number;
  /** Since when it has been done or idle (ms); null while it isn't. */
  quietFrom: number | null;
  /** Whether that quiet spell included "done": the turn finished. */
  finished: boolean;
  /** Steps from before this (ms) belong to an earlier turn; null while unknown. */
  from: number | null;
}

/** The next look at an agent: a quiet spell ending in work starts a new turn. */
export function trackTurn(
  prev: TurnTrack | undefined,
  status: AgentStatus,
  now: number,
): TurnTrack {
  const quiet = status === "done" || status === "idle";
  if (!prev) {
    return {
      status,
      at: now,
      quietFrom: quiet ? now : null,
      finished: status === "done",
      from: null,
    };
  }
  const resumed =
    status === "working" &&
    prev.quietFrom !== null &&
    (prev.finished || prev.at - prev.quietFrom >= TURN_GAP_MS);
  return {
    status,
    at: now,
    quietFrom: quiet ? (prev.quietFrom ?? now) : null,
    finished: quiet && ((prev.quietFrom !== null && prev.finished) || status === "done"),
    // It was still quiet at the last look, so the new turn began after it.
    from: resumed ? prev.at : prev.from,
  };
}

/** The action to show: none from an earlier turn while the agent works on a new one. */
export function turnAction(
  action: Action | null,
  status: AgentStatus,
  track: TurnTrack | undefined,
): Action | null {
  if (action === null || status !== "working" || track?.from == null) return action;
  return action.t * 1000 >= track.from ? action : null;
}
