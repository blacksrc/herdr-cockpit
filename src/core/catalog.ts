// Claude's models and their versions, for the model dropdown. Claude Code keeps
// a catalog of those an account can use (<claude>/cache/model-catalog): that's
// what the dropdown offers. Without one (an API key, another provider, an older
// Claude Code) it offers the versions Cockpit knows of. Claude Code checks a
// version itself, and keeps the model it has when the account can't use it.

/** The families, dearest first: a step down is the next one. Each is an alias /model takes, for its newest version. */
const MODEL_KEYS = ["fable", "opus", "sonnet", "haiku"] as const;
export type ModelKey = (typeof MODEL_KEYS)[number];

export const MODEL_LABELS: Readonly<Record<ModelKey, string>> = {
  fable: "Fable",
  opus: "Opus",
  sonnet: "Sonnet",
  haiku: "Haiku",
};

/** The versions there were when this Cockpit was made. */
const KNOWN: Readonly<Record<ModelKey, readonly string[]>> = {
  fable: ["5.2", "5.1", "5"],
  opus: ["5.6", "5.5", "5", "4.8", "4.7", "4.6"],
  sonnet: ["5.6", "5.5", "5", "4.6"],
  haiku: ["5.5", "4.5"],
};

/** The family of a model id such as claude-opus-5-5. */
export function modelKey(id: string | null): ModelKey | null {
  const lower = id?.toLowerCase() ?? "";
  return MODEL_KEYS.find((k) => lower.includes(k)) ?? null;
}

/** The next family down, for less money; null for the cheapest, and for a model of none. */
export function cheaperModel(key: ModelKey | null): ModelKey | null {
  return key === null ? null : (MODEL_KEYS[MODEL_KEYS.indexOf(key) + 1] ?? null);
}

/** "5.5" for claude-opus-5-5, whatever a provider or a date adds to it; null without a version. */
export function modelVersion(id: string | null): string | null {
  const m = /(?:fable|opus|sonnet|haiku)-(\d{1,2})(?:[-.](\d{1,2}))?(?!\d)/.exec(
    id?.toLowerCase() ?? "",
  );
  if (m === null) return null;
  return m[2] === undefined ? (m[1] ?? null) : `${m[1]}.${m[2]}`;
}

/** What /model takes for a version: claude-opus-5-5. */
function idOf(key: ModelKey, version: string): string {
  return `claude-${key}-${version.replace(".", "-")}`;
}

/** Newest first. */
export function byVersion(a: string, b: string): number {
  const [a1 = 0, a2 = 0] = a.split(".").map(Number);
  const [b1 = 0, b2 = 0] = b.split(".").map(Number);
  return b1 - a1 || b2 - a2;
}

export interface Catalog {
  /** When Claude Code fetched it, ms. */
  at: number;
  /** Per family: the id of each version the account can use. */
  versions: ReadonlyMap<ModelKey, ReadonlyMap<string, string>>;
  /** Per family: the id its alias stands for. */
  newest: ReadonlyMap<ModelKey, string>;
  /** Families that run on usage credits, on top of the plan. */
  credits: ReadonlySet<ModelKey>;
}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function obj(v: unknown): Obj | null {
  return isObj(v) ? v : null;
}

/** A name in the catalog's folder that is an account's: <account>-<hash>-cc.json. */
export function isCatalogFile(name: string): boolean {
  return /^[^.]+-cc\.json$/.test(name);
}

/** Reads an account's catalog; null when it has no models in it Cockpit can offer. */
export function parseCatalog(text: string | null): Catalog | null {
  let root: unknown;
  try {
    root = JSON.parse(text ?? "");
  } catch {
    return null;
  }
  const config = obj(obj(obj(root)?.catalog)?.config);
  const versions = new Map<ModelKey, Map<string, string>>();
  const credits = new Set<ModelKey>();
  for (const m of Array.isArray(config?.models) ? config.models.map(obj) : []) {
    // It's typed into an agent: nothing but an id's own letters.
    if (typeof m?.id !== "string" || !/^claude-[a-z0-9.-]+$/.test(m.id)) continue;
    const [key, version] = [modelKey(m.id), modelVersion(m.id)];
    if (m.disabled === true || key === null || version === null) continue;
    const of = versions.get(key) ?? new Map<string, string>();
    versions.set(key, of);
    if (!of.has(version)) of.set(version, m.id);
    if (m.billing === "usage_credits") credits.add(key);
  }
  if (versions.size === 0) return null;
  const newest = new Map<ModelKey, string>();
  for (const key of MODEL_KEYS) {
    const id = obj(obj(config?.provider_alias_targets)?.[key])?.default;
    if (typeof id === "string") newest.set(key, id);
  }
  const at = obj(root)?.fetchedAt;
  return { at: typeof at === "number" ? at : 0, versions, newest, credits };
}

export interface ModelVersion {
  /** "5.5" */
  label: string;
  /** What /model takes for it. */
  value: string;
  current: boolean;
}

export interface ModelFamily {
  /** The alias /model takes for its newest version, now and later. */
  key: ModelKey;
  label: string;
  /** Newest first. */
  versions: ModelVersion[];
  /** It runs on usage credits, billed on top of the plan. */
  credits: boolean;
}

/**
 * The model dropdown: each family with the versions there are, and `current`,
 * the agent's own model, even when that's not on offer any more.
 */
export function modelFamilies(catalog: Catalog | null, current: string | null): ModelFamily[] {
  const [currentKey, currentVersion] = [modelKey(current), modelVersion(current)];
  const out: ModelFamily[] = [];
  for (const key of MODEL_KEYS) {
    const ids = catalog?.versions.get(key);
    const labels = new Set(catalog === null ? KNOWN[key] : (ids?.keys() ?? []));
    if (key === currentKey && currentVersion !== null) labels.add(currentVersion);
    if (labels.size === 0) continue;
    const versions = [...labels].toSorted(byVersion).map((label) => {
      const id = ids?.get(label) ?? idOf(key, label);
      return {
        label,
        // The alias where it's known to be this one, as in Claude Code's own
        // list: new sessions then move on with it.
        value: catalog?.newest.get(key) === id ? key : id,
        current: key === currentKey && label === currentVersion,
      };
    });
    out.push({
      key,
      label: MODEL_LABELS[key],
      versions,
      credits: catalog?.credits.has(key) ?? false,
    });
  }
  return out;
}
