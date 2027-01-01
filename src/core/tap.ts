// What cockpit-tap saves: one file per Claude Code session, rewritten after
// every reply, holding the JSON Claude Code gave its status line:
//
//   {"v":1,"at":<unix seconds>,"terminal":"<HC_TERMINAL_ID>","data":{…}}
//
// Field names follow https://code.claude.com/docs/en/statusline. Every field
// is optional there, so every one is optional here.

export interface LimitWindow {
  /** 0–100 (spend limits can pass 100). */
  usedPct: number;
  /** Unix seconds; null once the window has reset and nothing has used it since. */
  resetsAt: number | null;
}

export interface SpendWindow extends LimitWindow {
  usedUsd: number | null;
  limitUsd: number | null;
  period: string | null;
}

export interface CacheInfo {
  warm: boolean | null;
  /** Unix seconds. */
  expiresAt: number | null;
  /** How long it lasts without a message: "5m" or "1h". */
  ttl: string | null;
  hitRatio: number | null;
  /** Tokens the next message writes to it again once it's cold. */
  again: number | null;
}

/** How the review of a pull request goes. "pending": nobody has approved it, or asked for changes. */
const REVIEWS = ["approved", "pending", "changes_requested", "draft"] as const;
export type Review = (typeof REVIEWS)[number];

/** The open pull request of the branch a session is on, or a merge request on GitLab. */
export interface PullRequest {
  kind: "PR" | "MR";
  number: number;
  /** Null when Claude Code doesn't say. */
  review: Review | null;
  /** Its page, when that's an https one. */
  url: string | null;
}

export interface TapReading {
  sessionId: string;
  /** Herdr's terminal address (HC_TERMINAL_ID), or null outside Herdr. */
  terminal: string | null;
  /** Unix seconds when the tap saved it. */
  at: number;
  transcriptPath: string | null;
  cwd: string | null;
  sessionName: string | null;
  modelId: string | null;
  modelName: string | null;
  effort: string | null;
  fast: boolean;
  /** What the session would cost at API prices, as Claude Code estimates it. */
  costUsd: number | null;
  linesAdded: number | null;
  linesRemoved: number | null;
  /** Time Claude spent generating in this session, ms. */
  apiMs: number | null;
  context: { usedPct: number | null; size: number | null; tokens: number | null };
  cache: CacheInfo | null;
  fiveHour: LimitWindow | null;
  sevenDay: LimitWindow | null;
  spend: SpendWindow | null;
  pr: PullRequest | null;
}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function obj(v: unknown): Obj | null {
  return isObj(v) ? v : null;
}
function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function str(v: unknown): string | null {
  return typeof v === "string" && v !== "" ? v : null;
}

function limitWindow(v: unknown): LimitWindow | null {
  const o = obj(v);
  const used = num(o?.used_percentage);
  if (!o || used === null) return null;
  return { usedPct: used, resetsAt: num(o.resets_at) };
}

function spend(v: unknown): SpendWindow | null {
  const w = limitWindow(v);
  const o = obj(v);
  if (!w || !o) return null;
  return { ...w, usedUsd: num(o.used_usd), limitUsd: num(o.limit_usd), period: str(o.period) };
}

function pullRequest(v: unknown): PullRequest | null {
  const o = obj(v);
  const number = num(o?.number);
  if (!o || number === null) return null;
  const url = str(o.url);
  return {
    kind: o.kind === "mr" ? "MR" : "PR",
    number,
    review: REVIEWS.find((r) => r === o.review_state) ?? null,
    url: url?.startsWith("https://") === true ? url : null,
  };
}

export function parseTapFile(text: string): TapReading | null {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    return null;
  }
  const r = obj(root);
  const data = obj(r?.data);
  if (!r || r.v !== 1 || !data) return null;
  const sessionId = str(data.session_id);
  if (!sessionId) return null;

  const model = obj(data.model);
  const cost = obj(data.cost);
  const ctx = obj(data.context_window);
  const usage = obj(ctx?.current_usage);
  const cache = obj(data.prompt_cache);
  const limits = obj(data.rate_limits);
  const workspace = obj(data.workspace);
  const effort = data.effort;

  const usageTokens = usage
    ? (num(usage.input_tokens) ?? 0) +
      (num(usage.cache_creation_input_tokens) ?? 0) +
      (num(usage.cache_read_input_tokens) ?? 0)
    : null;

  return {
    sessionId,
    terminal: str(r.terminal),
    at: num(r.at) ?? 0,
    transcriptPath: str(data.transcript_path),
    cwd: str(workspace?.current_dir) ?? str(data.cwd),
    sessionName: str(data.session_name),
    modelId: str(model?.id),
    modelName: str(model?.display_name),
    effort: typeof effort === "string" ? effort : str(obj(effort)?.level),
    fast: data.fast_mode === true,
    costUsd: num(cost?.total_cost_usd),
    linesAdded: num(cost?.total_lines_added),
    linesRemoved: num(cost?.total_lines_removed),
    apiMs: num(cost?.total_api_duration_ms),
    context: {
      usedPct: num(ctx?.used_percentage),
      size: num(ctx?.context_window_size),
      tokens: usageTokens,
    },
    cache: cache
      ? {
          warm: typeof cache.warm === "boolean" ? cache.warm : null,
          expiresAt: num(cache.expires_at),
          ttl: str(cache.ttl),
          hitRatio: num(cache.hit_ratio),
          again: num(cache.recache_tokens_if_cold),
        }
      : null,
    fiveHour: limitWindow(limits?.five_hour),
    sevenDay: limitWindow(limits?.seven_day),
    spend: spend(limits?.spend_limit),
    pr: pullRequest(data.pr),
  };
}
