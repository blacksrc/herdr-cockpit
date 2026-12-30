// The logbook's projects as the page names them, and what each used on some
// days. A worktree goes with what it was made from.

import type { Around } from "./logbook-view.ts";
import { folderOf, OTHERS, type Logbook } from "./logbook.ts";

/** One or more of the logbook's projects that belong together, by what they're called. */
export interface Folder {
  key: string;
  name: string;
  /** Null when no transcript named it. */
  dir: string | null;
}

const lastPart = (dir: string): string => dir.slice(dir.lastIndexOf("/") + 1);
const HERDRS = "/.herdr/worktrees/";

/**
 * The folder a project belongs to: a worktree goes with what it was made from.
 * Claude Code keeps its worktrees in there, Herdr in a folder with that name.
 */
function rootOf(dir: string, dirs: readonly string[]): string {
  const inside = dir.indexOf("/.claude/worktrees/");
  if (inside > 0) return dir.slice(0, inside);
  const at = dir.indexOf(HERDRS);
  if (at < 0) return dir;
  const repo = dir.slice(at + HERDRS.length).split("/")[0] ?? "";
  const made = dirs.find((d) => !d.includes(HERDRS) && lastPart(d) === repo);
  return made ?? `${dir.slice(0, at)}${HERDRS}${repo}`;
}

/** Each project id's folder. Two with the same name get their parent's in front. */
export function foldersOf(b: Logbook, { home, privacy }: Around): Map<string, Folder> {
  const projects = Object.entries(b.projects);
  const dirs = projects.flatMap(([, p]) => (p.dir === null ? [] : [p.dir]));
  const roots = projects.map(([folder, p]) => ({
    id: p.id,
    dir: p.dir === null ? null : rootOf(p.dir, dirs),
    // Without its path, what Claude Code made of it: "-home-me-shop".
    key: p.dir === null ? folder : rootOf(p.dir, dirs),
  }));
  const keys = [...new Set(roots.map((r) => r.key))];
  const inHome = folderOf(`${home}/`);
  const nameOf = (key: string): string => {
    if (key === home) return "~";
    if (key.startsWith(inHome)) return key.slice(inHome.length);
    const name = lastPart(key) || key;
    const twin = keys.some((k) => k !== key && lastPart(k) === name);
    return twin ? key.split("/").slice(-2).join("/") : name;
  };
  const folders = new Map<string, Folder>();
  for (const { id, key, dir } of roots) {
    const name = privacy ? `Project ${keys.indexOf(key) + 1}` : nameOf(key);
    folders.set(id, { key, name, dir });
  }
  folders.set(OTHERS, { key: OTHERS, name: "Smaller projects", dir: null });
  return folders;
}

export interface Total {
  folder: Folder;
  weight: number;
  tokens: number;
  days: number;
}

/** What each folder used on these days. */
export function totalsOf(
  b: Logbook,
  folders: ReadonlyMap<string, Folder>,
  days: readonly string[],
): Map<string, Total> {
  const totals = new Map<string, Total>();
  for (const day of days) {
    const seen = new Set<string>();
    for (const [id, [weight, tokens]] of Object.entries(b.days[day] ?? {})) {
      const folder = folders.get(id);
      if (!folder) continue;
      const total = totals.get(folder.key) ?? { folder, weight: 0, tokens: 0, days: 0 };
      totals.set(folder.key, total);
      total.weight += weight;
      total.tokens += tokens;
      if (!seen.has(folder.key)) total.days += 1;
      seen.add(folder.key);
    }
  }
  return totals;
}
