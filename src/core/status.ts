// Claude's status page (status.claude.com, an Atlassian Statuspage): whether
// anything Cockpit's people rely on is degraded or down. Only read when the
// warning about it is switched on; this turns its summary.json into that.

export const STATUS_PAGE = "https://status.claude.com";
export const STATUS_SUMMARY = `${STATUS_PAGE}/api/v2/summary.json`;

export type ServiceLevel = "none" | "minor" | "major";

export interface ServiceStatus {
  level: ServiceLevel;
  /** One line for the warning's tooltip. */
  summary: string;
  /** What's wrong, one entry per component or incident. */
  problems: string[];
}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function list(v: unknown): Obj[] {
  return Array.isArray(v) ? v.filter(isObj) : [];
}
function text(v: unknown): string {
  return typeof v === "string" ? v : "";
}

/** The components Claude Code depends on: itself, and the API it talks to. */
export function isClaudeCodeComponent(name: string): boolean {
  return /^claude code\b/i.test(name) || /\bclaude api\b|api\.anthropic\.com/i.test(name);
}

const COMPONENT_LEVEL: Record<string, ServiceLevel> = {
  operational: "none",
  under_maintenance: "minor",
  degraded_performance: "minor",
  partial_outage: "major",
  major_outage: "major",
};

const COMPONENT_WORDS: Record<string, string> = {
  under_maintenance: "under maintenance",
  degraded_performance: "degraded performance",
  partial_outage: "partial outage",
  major_outage: "major outage",
};

function worse(a: ServiceLevel, b: ServiceLevel): ServiceLevel {
  const rank = { none: 0, minor: 1, major: 2 } as const;
  return rank[b] > rank[a] ? b : a;
}

/**
 * Reads summary.json. `watch` "claude" looks only at Claude Code and the
 * Claude API, and at open incidents that name them; "all" takes the whole
 * page. Null when the answer isn't a status page summary.
 */
export function parseStatusSummary(json: unknown, watch: "claude" | "all"): ServiceStatus | null {
  if (!isObj(json) || !isObj(json.status) || !Array.isArray(json.components)) return null;
  const watched = (name: string) => watch === "all" || isClaudeCodeComponent(name);

  let level: ServiceLevel = "none";
  const problems: string[] = [];
  for (const c of list(json.components)) {
    const name = text(c.name);
    const status = text(c.status);
    if (!name || !watched(name) || c.group === true) continue;
    const l = COMPONENT_LEVEL[status] ?? "none";
    if (l === "none") continue;
    level = worse(level, l);
    problems.push(`${name}: ${COMPONENT_WORDS[status] ?? status.replaceAll("_", " ")}`);
  }

  for (const i of list(json.incidents)) {
    const state = text(i.status);
    if (state === "resolved" || state === "postmortem") continue;
    const affected = list(i.components).map((c) => text(c.name));
    if (watch === "claude" && !affected.some(isClaudeCodeComponent)) continue;
    // Watching Claude Code, an incident that names it sets the level; watching
    // everything, the page's own rating below does (an incident rated major for
    // one add-in doesn't make the whole page red).
    if (watch === "claude") {
      const impact = text(i.impact);
      level = worse(level, impact === "major" || impact === "critical" ? "major" : "minor");
    }
    const name = text(i.name);
    if (name) problems.push(`${name} (${state || "open"})`);
  }

  if (watch === "all") {
    const indicator = text(json.status.indicator);
    if (indicator === "major" || indicator === "critical") level = worse(level, "major");
    else if (indicator === "minor" || indicator === "maintenance") level = worse(level, "minor");
  }

  const summary =
    level === "none"
      ? watch === "claude"
        ? "Claude Code and the Claude API are working normally."
        : text(json.status.description) || "All systems operational."
      : problems.length > 0
        ? problems.join(" · ")
        : text(json.status.description) || "The status page reports a problem.";
  return { level, summary, problems };
}
