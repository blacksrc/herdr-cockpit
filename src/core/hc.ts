// What Herdr's `hc` says when it didn't do what Cockpit asked. Run by a
// program it answers in JSON, on stderr:
// {"error":{"kind":"status_mismatch","message":"t1 is done, not working","hint":"nothing was typed"}}

export interface Refusal {
  /** "status_mismatch", "blocked", "not_found"…; null when hc gave none. */
  kind: string | null;
  /** In words, for a note. */
  why: string;
}

/** What a program that ran left behind. */
export interface Ran {
  code: number;
  stdout: string;
  stderr: string;
}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Why `hc` didn't do it; null when it did. */
export function refusalOf({ code, stdout, stderr }: Ran): Refusal | null {
  if (code === 0) return null;
  const said = stderr.trim() || stdout.trim();
  try {
    const answer: unknown = JSON.parse(said);
    const error = isObj(answer) ? answer.error : null;
    if (isObj(error) && typeof error.message === "string" && error.message !== "") {
      return { kind: typeof error.kind === "string" ? error.kind : null, why: error.message };
    }
  } catch {
    // Plain words, then.
  }
  return { kind: null, why: said || `hc exited with ${code}` };
}

/** Whether nothing was typed because the agent had just stopped working, or asks its person something. */
export function justStopped(r: Refusal): boolean {
  return r.kind === "status_mismatch" || r.kind === "blocked";
}
