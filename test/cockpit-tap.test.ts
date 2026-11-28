// End to end: the command Connect writes into settings.json, run the way
// Claude Code runs a status line (sh -c, JSON on stdin), against a throwaway HOME.

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildTapCommand, tapPathExpr } from "../src/core/connect.ts";
import { parseTapFile } from "../src/core/tap.ts";

const TAP = fileURLToPath(new URL("../mods/cockpit/bin/cockpit-tap", import.meta.url));
const SESSION = "5f2b8c1e-3a4d-4e6f-9b7a-2c1d0e9f8a7b";
const statusline = readFileSync(new URL("./fixtures/statusline.json", import.meta.url), "utf8");

let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "cockpit-home-"));
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

function run(original: string | null, input = statusline, env: Record<string, string> = {}) {
  const command = buildTapCommand(tapPathExpr(home, TAP), original);
  return spawnSync("sh", ["-c", command], {
    input,
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "/usr/bin:/bin", HOME: home, HC_TERMINAL_ID: "t2f", ...env },
  });
}

const tapFile = () => join(home, ".cache/herdr-cockpit/claude", `${SESSION}.json`);

describe("cockpit-tap", () => {
  it("prints exactly what the wrapped command prints", () => {
    const r = run(`printf 'line one\\nline two\\n'`);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe("line one\nline two\n");
  });

  it("hands the wrapped command the same JSON", () => {
    const r = run("cat");
    expect(JSON.parse(r.stdout)).toEqual(JSON.parse(statusline));
  });

  it("saves the reading for Cockpit, readable only by its owner", () => {
    run("true");
    const reading = parseTapFile(readFileSync(tapFile(), "utf8"));
    expect(reading).toMatchObject({
      sessionId: SESSION,
      terminal: "t2f",
      fiveHour: { usedPct: 42.5 },
    });
    expect(Math.abs((reading?.at ?? 0) - Date.now() / 1000)).toBeLessThan(60);
    expect(statSync(tapFile()).mode & 0o777).toBe(0o600);
  });

  it("passes the wrapped command's exit code through", () => {
    expect(run("exit 3").status).toBe(3);
  });

  it("keeps quotes and variables in the wrapped command intact", () => {
    const r = run(`echo "it's $HOME"`);
    expect(r.stdout).toBe(`it's ${home}\n`);
  });

  it("prints nothing when there was no status line before", () => {
    const r = run(null);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe("");
    expect(existsSync(tapFile())).toBe(true);
  });

  it("still runs the command when it can't save", () => {
    const r = run("echo still here", statusline, { HOME: "/nonexistent/home" });
    expect(r.stdout).toBe("still here\n");
  });

  it("saves nothing without a usable session id", () => {
    run("true", JSON.stringify({ session_id: "../../etc/passwd" }));
    run("true", JSON.stringify({ model: {} }));
    expect(existsSync(join(home, ".cache/herdr-cockpit/claude"))).toBe(false);
  });

  it("runs the original command when Cockpit's tap is gone", () => {
    const command = buildTapCommand(
      tapPathExpr(home, join(home, "deleted/cockpit-tap")),
      "echo still mine; exit 4",
    );
    const r = spawnSync("sh", ["-c", command], {
      input: statusline,
      encoding: "utf8",
      env: { PATH: process.env.PATH ?? "/usr/bin:/bin", HOME: home },
    });
    expect(r.stdout).toBe("still mine\n");
    expect(r.status).toBe(4);
  });

  it("prints nothing when the tap is gone and there was no status line", () => {
    const command = buildTapCommand(tapPathExpr(home, join(home, "deleted/cockpit-tap")), null);
    const r = spawnSync("sh", ["-c", command], {
      input: statusline,
      encoding: "utf8",
      env: { HOME: home },
    });
    expect(r.stdout).toBe("");
  });

  it("drops a terminal id it doesn't trust", () => {
    run("true", statusline, { HC_TERMINAL_ID: 't1","x":"y' });
    expect(parseTapFile(readFileSync(tapFile(), "utf8"))?.terminal).toBeNull();
  });

  it("runs your command with your own umask, while its own file stays private", () => {
    const command = buildTapCommand(tapPathExpr(home, TAP), "umask");
    const r = spawnSync("sh", ["-c", `umask 022; ${command}`], {
      input: statusline,
      encoding: "utf8",
      env: { PATH: process.env.PATH ?? "/usr/bin:/bin", HOME: home },
    });
    expect(r.stdout.trim()).toMatch(/^0*22$/);
    expect(statSync(tapFile()).mode & 0o777).toBe(0o600);
  });
});
