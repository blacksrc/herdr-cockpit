// Agents a usage limit stopped, and when Cockpit types "continue" into them.
// Claude Code writes the refusal into the transcript as an assistant message
// with `apiError: "usage_limit_reached"` and the limit's reset time (older
// versions: the text "Claude AI usage limit reached|<unix seconds>").

/** A usage limit an agent ran into. */
export interface LimitHit {
  /** When it resets, unix seconds. */
  resetsAt: number;
  /** five_hour, seven_day, seven_day_opus… as Claude Code names it; null when it doesn't say. */
  kind: string | null;
}

/** An agent's latest turn on its main thread, as its transcript tells. */
export interface LastTurn {
  /** When, unix seconds. */
  t: number;
  /** The limit it ran into, when that's how it ended. */
  limit: LimitHit | null;
}

/** What Cockpit types into an agent when its limit resets. */
export const RESUME_TEXT = "continue";
/**
 * How long after the reset Cockpit waits before typing it. Newer Claude Code
 * carries on by itself about a minute and a half after the reset (it looks
 * every 30 s): Cockpit only steps in for an agent that hasn't, so it never
 * gets "continue" twice.
 */
export const RESUME_DELAY_SEC = 5 * 60;
/**
 * Past this long after the reset, a stop counts as missed (the computer
 * slept through it, say) and Cockpit leaves it to you.
 */
export const RESUME_WITHIN_SEC = 30 * 60;
/** Another try this long after one that didn't take (too early, or hc failed). */
export const RETRY_SEC = 180;
export const MAX_TRIES = 2;
/** The bottom lines of an agent's screen looked at for a menu. */
const MENU_LINES = 20;

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Unix seconds from seconds or milliseconds. */
function seconds(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) return null;
  return v > 1e12 ? v / 1000 : v;
}

function text(v: unknown): string | null {
  return typeof v === "string" && v !== "" ? v : null;
}

/** The usage limit a transcript entry says a request ran into, or null. */
export function limitHit(o: Obj): LimitHit | null {
  if (o.type !== "assistant") return null;
  if (o.apiError === "usage_limit_reached") {
    const params = isObj(o.apiErrorParams) ? o.apiErrorParams : {};
    const info = isObj(params.rate_limit_info) ? params.rate_limit_info : {};
    const quota = isObj(o.quotaLimits) ? o.quotaLimits : {};
    const resetsAt = seconds(info.resetsAt) ?? seconds(quota.resetsAt);
    if (resetsAt === null) return null;
    return { resetsAt, kind: text(info.rateLimitType) ?? text(quota.rateLimitType) };
  }
  if (o.isApiErrorMessage !== true) return null;
  const message = isObj(o.message) ? o.message : {};
  const parts = Array.isArray(message.content) ? message.content : [];
  for (const part of parts) {
    if (!isObj(part) || typeof part.text !== "string") continue;
    const old = /usage limit reached\|(\d{9,13})/i.exec(part.text);
    const resetsAt = old ? seconds(Number(old[1])) : null;
    if (resetsAt !== null) return { resetsAt, kind: null };
  }
  return null;
}

/** A limit in words: "5-hour", "weekly", "weekly Opus"; "usage" when unknown. */
export function limitName(kind: string | null): string {
  switch (kind) {
    case "five_hour":
      return "5-hour";
    case "seven_day":
      return "weekly";
    case "seven_day_opus":
      return "weekly Opus";
    case "seven_day_sonnet":
      return "weekly Sonnet";
    default:
      return "usage";
  }
}

/**
 * The limit an agent waits at: its last turn ran into one and it hasn't
 * worked since. Null when it hasn't, or the reset passed long enough ago to
 * count as missed.
 */
export function heldAt(last: LastTurn | undefined, working: boolean, now: number): LimitHit | null {
  if (!last?.limit || working) return null;
  if (now > last.limit.resetsAt + RESUME_WITHIN_SEC) return null;
  return last.limit;
}

/**
 * Whether the bottom of an agent's screen (`hc read`) shows a menu. Claude
 * Code marks the chosen option "❯ 1.", and at a usage limit it may open one
 * whose first option is "Switch to usage credits" or "Upgrade your plan":
 * Enter would pick it, so Cockpit never types into a screen with a menu.
 */
export function menuShowing(screen: string): boolean {
  return screen
    .split("\n")
    .filter((line) => line.trim() !== "")
    .slice(-MENU_LINES)
    .some((line) => /❯\s*\d+\./.test(line));
}

/** Whether to type "continue" into an agent held at `hit` now, given the tries so far. */
export function resumeDue(
  hit: LimitHit,
  now: number,
  tries: { count: number; at: number } | undefined,
): boolean {
  if (now < hit.resetsAt + RESUME_DELAY_SEC || now > hit.resetsAt + RESUME_WITHIN_SEC) return false;
  return !tries || (tries.count < MAX_TRIES && now - tries.at >= RETRY_SEC);
}
