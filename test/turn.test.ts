import { describe, expect, it } from "vitest";
import type { AgentStatus } from "../src/core/model.ts";
import { trackTurn, turnAction, TURN_GAP_MS, type TurnTrack } from "../src/core/turn.ts";

const T0 = 1_795_000_000_000;

/** Looks at an agent once a second through the given statuses. */
function looks(statuses: readonly AgentStatus[], start = T0): TurnTrack | undefined {
  let track: TurnTrack | undefined;
  statuses.forEach((s, i) => {
    track = trackTurn(track, s, start + i * 1000);
  });
  return track;
}

const step = (atMs: number) => ({
  t: atMs / 1000,
  text: "editing hub.ts",
  plain: "editing a file",
});

describe("trackTurn", () => {
  it("knows no turn start for an agent first seen working", () => {
    expect(looks(["working", "working"])?.from).toBeNull();
  });

  it("starts a turn when a finished agent works again, from its last quiet look", () => {
    const track = looks(["working", "done", "working"]);
    expect(track?.from).toBe(T0 + 1000);
  });

  it("starts a turn after an idle spell, but not after a flicker", () => {
    const idle = Array.from({ length: TURN_GAP_MS / 1000 + 1 }, (): AgentStatus => "idle");
    expect(looks(["working", ...idle, "working"])?.from).toBe(T0 + idle.length * 1000);
    expect(looks(["working", "idle", "working"])?.from).toBeNull();
  });

  it("keeps the turn through a wait for you", () => {
    const track = looks(["working", "done", "working", "blocked", "blocked", "working"]);
    expect(track?.from).toBe(T0 + 1000);
  });
});

describe("turnAction", () => {
  const track = looks(["working", "done", "working"]);

  it("leaves out the last turn's step while a new turn works", () => {
    expect(turnAction(step(T0 + 500), "working", track)).toBeNull();
    expect(turnAction(step(T0 + 2500), "working", track)?.text).toBe("editing hub.ts");
  });

  it("keeps the step when the agent isn't working, or the turn's start is unknown", () => {
    expect(turnAction(step(T0 + 500), "done", track)).not.toBeNull();
    expect(turnAction(step(T0 + 500), "working", looks(["working"]))).not.toBeNull();
    expect(turnAction(null, "working", track)).toBeNull();
  });
});
