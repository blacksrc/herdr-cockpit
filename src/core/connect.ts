// Connecting Claude Code: Claude Code runs one status-line command, so Cockpit
// puts cockpit-tap in front of whatever is there (or nothing) and can take it
// away again. These functions only turn settings.json's text into new text;
// reading, backing up and writing happen in the host.
//
// The wrapped command is what Claude Code runs through `sh -c`:
//
//   [ -f "$HOME/…/cockpit-tap" ] && exec sh "$HOME/…/cockpit-tap" '<original>' || exec sh -c '<original>'
//
// If Cockpit is deleted without disconnecting, the original command still
// runs: the status line never breaks because of Cockpit.

export const TAP_NAME = "cockpit-tap";

/** One shell word, single-quoted: safe for any text. */
export function shQuote(s: string): string {
  return `'${s.replaceAll("'", `'\\''`)}'`;
}

function escapeDq(s: string): string {
  return s.replace(/(["\\`$])/g, "\\$1");
}

/** A path for a double-quoted shell word, keeping a leading $HOME so it works on every machine. */
export function tapPathExpr(home: string, absPath: string): string {
  const h = home.endsWith("/") ? home.slice(0, -1) : home;
  if (h !== "" && absPath.startsWith(`${h}/`))
    return `$HOME/${escapeDq(absPath.slice(h.length + 1))}`;
  return escapeDq(absPath);
}

export function buildTapCommand(pathExpr: string, original: string | null): string {
  const tap = `"${pathExpr}"`;
  if (!original) return `[ -f ${tap} ] && exec sh ${tap}`;
  const quoted = shQuote(original);
  return `[ -f ${tap} ] && exec sh ${tap} ${quoted} || exec sh -c ${quoted}`;
}

/**
 * Splits a command into shell words, undoing quotes and backslashes but
 * leaving $VARIABLES as written. Null when a quote is left open.
 */
export function splitShellWords(cmd: string): string[] | null {
  const words: string[] = [];
  let cur = "";
  let inWord = false;
  let i = 0;
  while (i < cmd.length) {
    const c = cmd[i] ?? "";
    if (c === " " || c === "\t" || c === "\n") {
      if (inWord) words.push(cur);
      cur = "";
      inWord = false;
      i++;
    } else if (c === "'") {
      const end = cmd.indexOf("'", i + 1);
      if (end === -1) return null;
      cur += cmd.slice(i + 1, end);
      inWord = true;
      i = end + 1;
    } else if (c === '"') {
      i++;
      let closed = false;
      while (i < cmd.length) {
        const d = cmd[i] ?? "";
        if (d === '"') {
          closed = true;
          i++;
          break;
        }
        if (d === "\\" && i + 1 < cmd.length && '"\\`$\n'.includes(cmd[i + 1] ?? "")) {
          cur += cmd[i + 1];
          i += 2;
        } else {
          cur += d;
          i++;
        }
      }
      if (!closed) return null;
      inWord = true;
    } else if (c === "\\" && i + 1 < cmd.length) {
      cur += cmd[i + 1];
      inWord = true;
      i += 2;
    } else {
      cur += c;
      inWord = true;
      i++;
    }
  }
  if (inWord) words.push(cur);
  return words;
}

export type TapCommand = { tap: false } | { tap: true; original: string | null; parsed: boolean };

/** Is this status-line command Cockpit's tap, and what does it wrap? */
export function parseTapCommand(cmd: string): TapCommand {
  if (!cmd.includes(TAP_NAME)) return { tap: false };
  const w = splitShellWords(cmd);
  const isTap = (word: string | undefined) => word?.endsWith(`/${TAP_NAME}`) === true;
  if (!w) return { tap: true, original: null, parsed: false };
  // [ -f T ] && exec sh T [O || exec sh -c O]
  const guarded =
    w[0] === "[" &&
    w[1] === "-f" &&
    isTap(w[2]) &&
    w[3] === "]" &&
    w[4] === "&&" &&
    w[5] === "exec" &&
    w[6] === "sh" &&
    w[7] === w[2];
  if (guarded && w.length === 8) return { tap: true, original: null, parsed: true };
  if (
    guarded &&
    w.length === 14 &&
    w[9] === "||" &&
    w[10] === "exec" &&
    w[11] === "sh" &&
    w[12] === "-c" &&
    w[13] === w[8]
  ) {
    return { tap: true, original: w[8] ?? null, parsed: true };
  }
  // sh T [O]: the first version's form
  if (w[0] === "sh" && isTap(w[1]) && w.length <= 3)
    return { tap: true, original: w[2] ?? null, parsed: true };
  return { tap: true, original: null, parsed: false };
}

export type Plan =
  | { ok: true; text: string; before: string | null; after: string | null }
  | {
      ok: false;
      reason:
        | "already"
        | "not-connected"
        | "invalid-json"
        | "not-object"
        | "unsupported"
        | "unparsable";
      message: string;
    };

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function readSettings(text: string | null): { ok: true; root: Obj } | Extract<Plan, { ok: false }> {
  if (text === null || text.trim() === "") return { ok: true, root: {} };
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch (e) {
    return {
      ok: false,
      reason: "invalid-json",
      message: `settings.json isn't valid JSON (${errorMessage(e)}). Fix it first; Cockpit won't overwrite it.`,
    };
  }
  if (!isObj(root)) {
    return {
      ok: false,
      reason: "not-object",
      message: "settings.json doesn't hold a JSON object.",
    };
  }
  return { ok: true, root };
}

function write(root: Obj): string {
  return `${JSON.stringify(root, null, 2)}\n`;
}

/** Puts cockpit-tap in front of the current status line, keeping every other setting. */
export function planConnect(text: string | null, pathExpr: string): Plan {
  const read = readSettings(text);
  if (!read.ok) return read;
  const root = read.root;
  const existing = root.statusLine;
  if (existing === undefined || existing === null) {
    const after = buildTapCommand(pathExpr, null);
    root.statusLine = { type: "command", command: after };
    return { ok: true, text: write(root), before: null, after };
  }
  if (!isObj(existing)) {
    return {
      ok: false,
      reason: "unsupported",
      message: "statusLine in settings.json isn't an object.",
    };
  }
  const line = existing;
  if (line.type !== undefined && line.type !== "command") {
    return {
      ok: false,
      reason: "unsupported",
      message: `statusLine has type ${JSON.stringify(line.type)}; Cockpit can only wrap "command".`,
    };
  }
  const before =
    typeof line.command === "string" && line.command.trim() !== "" ? line.command : null;
  if (before && parseTapCommand(before).tap) {
    return {
      ok: false,
      reason: "already",
      message: "Claude Code is already connected to Cockpit.",
    };
  }
  const after = buildTapCommand(pathExpr, before);
  root.statusLine = { ...line, type: "command", command: after };
  return { ok: true, text: write(root), before, after };
}

/** Takes cockpit-tap away again: the original command comes back, or no status line if there was none. */
export function planDisconnect(text: string | null): Plan {
  const read = readSettings(text);
  if (!read.ok) return read;
  const root = read.root;
  const line = root.statusLine;
  const command = isObj(line) && typeof line.command === "string" ? line.command : null;
  const parsed: TapCommand = command === null ? { tap: false } : parseTapCommand(command);
  if (!isObj(line) || command === null || !parsed.tap) {
    return {
      ok: false,
      reason: "not-connected",
      message: "Claude Code isn't connected to Cockpit.",
    };
  }
  if (!parsed.parsed) {
    return {
      ok: false,
      reason: "unparsable",
      message:
        "The status-line command was edited by hand; change it back in settings.json yourself.",
    };
  }
  if (parsed.original === null) {
    delete root.statusLine;
    return { ok: true, text: write(root), before: command, after: null };
  }
  root.statusLine = { ...line, command: parsed.original };
  return { ok: true, text: write(root), before: command, after: parsed.original };
}

/** settings.json's status line: whether it goes through cockpit-tap, and whether the person has one of their own. */
export function statusLineOf(text: string | null): { connected: boolean; own: boolean } {
  const read = readSettings(text);
  const line = read.ok ? read.root.statusLine : null;
  const command = isObj(line) && typeof line.command === "string" ? line.command.trim() : "";
  const tap = parseTapCommand(command);
  return tap.tap
    ? { connected: true, own: tap.original !== null }
    : { connected: false, own: command !== "" };
}

/** Expands a leading ~ to the home folder. */
export function expandHome(path: string, home: string): string {
  if (path === "~") return home;
  if (path.startsWith("~/"))
    return `${home.endsWith("/") ? home.slice(0, -1) : home}/${path.slice(2)}`;
  return path;
}
