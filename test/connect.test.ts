import { describe, expect, it } from "vitest";
import {
  type Plan,
  buildTapCommand,
  expandHome,
  parseTapCommand,
  planConnect,
  planDisconnect,
  shQuote,
  splitShellWords,
  statusLineOf,
  tapPathExpr,
} from "../src/core/connect.ts";

const HOME = "/home/dev";
const PATH = tapPathExpr(HOME, "/home/dev/.config/herdr-app/mods/cockpit/bin/cockpit-tap");
const settings = (o: unknown) => `${JSON.stringify(o, null, 2)}\n`;

/** The plan, or a failed test saying why there was none. */
function mustPlan(plan: Plan): Extract<Plan, { ok: true }> {
  if (!plan.ok) throw new Error(`expected a plan, got ${plan.reason}: ${plan.message}`);
  return plan;
}

describe("shell words", () => {
  it("quotes anything safely and splits it back", () => {
    for (const s of [
      "bash /home/dev/.claude/statusline-command.sh",
      'echo "it\'s" | tr a-z A-Z',
      "printf '%s\\n' \"$HOME\" `date`",
      "",
    ]) {
      expect(splitShellWords(`sh ${shQuote(s)}`)).toEqual(["sh", s]);
    }
  });

  it("keeps $HOME inside double quotes as written", () => {
    expect(PATH).toBe("$HOME/.config/herdr-app/mods/cockpit/bin/cockpit-tap");
    expect(splitShellWords(`sh "${PATH}" 'x'`)).toEqual(["sh", PATH, "x"]);
  });

  it("escapes a path outside the home folder", () => {
    expect(tapPathExpr(HOME, '/opt/my "mods"/$x/cockpit-tap')).toBe(
      '/opt/my \\"mods\\"/\\$x/cockpit-tap',
    );
  });

  it("returns null on an open quote", () => {
    expect(splitShellWords("sh 'oops")).toBeNull();
    expect(splitShellWords('sh "oops')).toBeNull();
  });
});

describe("parseTapCommand", () => {
  it("recognises the tap with and without a wrapped command", () => {
    expect(parseTapCommand(buildTapCommand(PATH, "bash ~/sl.sh"))).toEqual({
      tap: true,
      original: "bash ~/sl.sh",
      parsed: true,
    });
    expect(parseTapCommand(buildTapCommand(PATH, null))).toEqual({
      tap: true,
      original: null,
      parsed: true,
    });
  });

  it("still reads the first version's form, so it can be disconnected", () => {
    expect(parseTapCommand(`sh "${PATH}" 'bash ~/sl.sh'`)).toEqual({
      tap: true,
      original: "bash ~/sl.sh",
      parsed: true,
    });
    expect(parseTapCommand(`sh "${PATH}"`)).toEqual({ tap: true, original: null, parsed: true });
    const legacy = settings({
      statusLine: { type: "command", command: `sh "${PATH}" 'bash ~/sl.sh'` },
    });
    expect(JSON.parse(mustPlan(planDisconnect(legacy)).text)).toEqual({
      statusLine: { type: "command", command: "bash ~/sl.sh" },
    });
  });

  it("flags a tap command edited by hand", () => {
    expect(parseTapCommand(`${buildTapCommand(PATH, "a")} | cat`)).toEqual({
      tap: true,
      original: null,
      parsed: false,
    });
  });

  it("ignores other commands", () => {
    expect(parseTapCommand("bash ~/.claude/statusline-command.sh")).toEqual({ tap: false });
  });
});

describe("planConnect", () => {
  it("wraps an existing status line and keeps its other settings", () => {
    const text = settings({
      model: "opus",
      statusLine: {
        type: "command",
        command: "bash /home/dev/.claude/statusline-command.sh",
        refreshInterval: 60,
      },
      hooks: {},
    });
    const plan = mustPlan(planConnect(text, PATH));
    expect(plan.before).toBe("bash /home/dev/.claude/statusline-command.sh");
    const tap = `"$HOME/.config/herdr-app/mods/cockpit/bin/cockpit-tap"`;
    const original = `'bash /home/dev/.claude/statusline-command.sh'`;
    expect(plan.after).toBe(
      `[ -f ${tap} ] && exec sh ${tap} ${original} || exec sh -c ${original}`,
    );
    const out = JSON.parse(plan.text);
    expect(Object.keys(out)).toEqual(["model", "statusLine", "hooks"]);
    expect(out.statusLine).toEqual({ type: "command", command: plan.after, refreshInterval: 60 });
  });

  it("adds a status line when there was none", () => {
    const plan = mustPlan(planConnect(null, PATH));
    const after = `[ -f "${PATH}" ] && exec sh "${PATH}"`;
    expect(plan).toMatchObject({ before: null, after });
    expect(JSON.parse(plan.text)).toEqual({ statusLine: { type: "command", command: after } });
  });

  it("refuses to connect twice", () => {
    const once = mustPlan(planConnect(settings({}), PATH));
    expect(planConnect(once.text, PATH)).toMatchObject({ ok: false, reason: "already" });
  });

  it("won't touch broken or unexpected settings", () => {
    expect(planConnect("{ nope", PATH)).toMatchObject({ ok: false, reason: "invalid-json" });
    expect(planConnect("[]", PATH)).toMatchObject({ ok: false, reason: "not-object" });
    expect(planConnect(settings({ statusLine: { type: "static" } }), PATH)).toMatchObject({
      ok: false,
      reason: "unsupported",
    });
    expect(planConnect(settings({ statusLine: "bash x" }), PATH)).toMatchObject({
      ok: false,
      reason: "unsupported",
    });
  });
});

describe("planDisconnect", () => {
  it("restores the original command exactly", () => {
    const original = { type: "command", command: "bash -c 'echo \"$HOME\"'", padding: 1 };
    const connected = mustPlan(planConnect(settings({ statusLine: original }), PATH));
    expect(statusLineOf(connected.text)).toEqual({ connected: true, own: true });
    const back = mustPlan(planDisconnect(connected.text));
    expect(JSON.parse(back.text)).toEqual({ statusLine: original });
    expect(statusLineOf(back.text)).toEqual({ connected: false, own: true });
  });

  it("removes the status line Cockpit added", () => {
    const connected = mustPlan(planConnect(settings({ model: "opus" }), PATH));
    expect(statusLineOf(connected.text)).toEqual({ connected: true, own: false });
    const back = mustPlan(planDisconnect(connected.text));
    expect(JSON.parse(back.text)).toEqual({ model: "opus" });
    expect(statusLineOf(back.text)).toEqual({ connected: false, own: false });
  });

  it("says when there's nothing to disconnect or the command was edited", () => {
    expect(
      planDisconnect(settings({ statusLine: { type: "command", command: "x" } })),
    ).toMatchObject({
      ok: false,
      reason: "not-connected",
    });
    const edited = settings({
      statusLine: { type: "command", command: `${buildTapCommand(PATH, "a")} && b` },
    });
    expect(planDisconnect(edited)).toMatchObject({ ok: false, reason: "unparsable" });
  });
});

describe("expandHome", () => {
  it("expands ~ only at the start", () => {
    expect(expandHome("~/.claude", HOME)).toBe("/home/dev/.claude");
    expect(expandHome("~", HOME)).toBe(HOME);
    expect(expandHome("/etc/~x", HOME)).toBe("/etc/~x");
  });
});
