import { describe, expect, it } from "vitest";
import {
  cheaperModel,
  isCatalogFile,
  modelFamilies,
  modelKey,
  modelVersion,
  parseCatalog,
  type ModelFamily,
} from "../src/core/catalog.ts";

/** What Claude Code writes, as far as Cockpit reads it. */
const catalogOf = (models: unknown[], aliases: Record<string, string> = {}, fetchedAt = 1000) =>
  JSON.stringify({
    version: 2,
    fetchedAt,
    catalog: {
      surface: "cc",
      config: {
        models,
        provider_alias_targets: Object.fromEntries(
          Object.entries(aliases).map(([k, id]) => [k, { default: id }]),
        ),
      },
    },
  });

const ACCOUNT = catalogOf(
  [
    { id: "claude-opus-5-6", name: "Opus 5.6", section: "main" },
    { id: "claude-sonnet-5-6", section: "main" },
    { id: "claude-fable-5-2", section: "main", billing: "usage_credits" },
    { id: "claude-haiku-5-5", section: "main" },
    { id: "claude-opus-4-8", section: "overflow" },
    { id: "claude-opus-5-5", section: "overflow" },
    { id: "claude-opus-5", section: "overflow" },
    { id: "claude-haiku-4-5-20251001", section: "overflow" },
    { id: "claude-sonnet-4-6", section: "deprecated", disabled: true },
  ],
  { opus: "claude-opus-5-6", sonnet: "claude-sonnet-5-6", haiku: "claude-haiku-5-5" },
);

const labels = (list: readonly ModelFamily[]) =>
  list.map((f) => `${f.label} ${f.versions.map((v) => v.label).join(" ")}`);
const family = (list: readonly ModelFamily[], key: string) => list.find((f) => f.key === key);
/** What's marked as the agent's own model. */
const own = (id: string | null) =>
  modelFamilies(parseCatalog(ACCOUNT), id).flatMap((f) =>
    f.versions.filter((v) => v.current).map((v) => v.value),
  );

describe("modelKey", () => {
  it("finds the family in any provider's id", () => {
    expect(modelKey("claude-opus-5-5")).toBe("opus");
    expect(modelKey("us.anthropic.claude-sonnet-4-5-20250929-v1:0")).toBe("sonnet");
    expect(modelKey("glm-5")).toBeNull();
    expect(modelKey(null)).toBeNull();
  });

  it("goes down to the cheapest", () => {
    expect((["fable", "opus", "sonnet", "haiku", null] as const).map(cheaperModel)).toEqual([
      "opus",
      "sonnet",
      "haiku",
      null,
      null,
    ]);
  });
});

describe("modelVersion", () => {
  it("reads the version, whatever comes around it", () => {
    const ids = {
      "claude-opus-5-5": "5.5",
      "claude-opus-5": "5",
      "claude-opus-4-6[1m]": "4.6",
      "claude-haiku-4-5-20251001": "4.5",
      "claude-sonnet-4-20250514": "4",
      "us.anthropic.claude-opus-4-1-20250805-v1:0": "4.1",
      "claude-haiku-4-5@20251001": "4.5",
      "anthropic/claude-opus-5.5": "5.5",
    };
    expect(Object.fromEntries(Object.keys(ids).map((id) => [id, modelVersion(id)]))).toEqual(ids);
  });

  it("is null without one", () => {
    for (const id of ["opus", "claude-3-5-sonnet-20241022", "glm-5", "", null])
      expect(modelVersion(id)).toBeNull();
  });
});

describe("the model dropdown", () => {
  it("offers what the account can use, newest first, and not what's switched off", () => {
    const list = modelFamilies(parseCatalog(ACCOUNT), "claude-opus-5-5");
    expect(labels(list)).toEqual([
      "Fable 5.2",
      "Opus 5.6 5.5 5 4.8",
      "Sonnet 5.6",
      "Haiku 5.5 4.5",
    ]);
    expect(list.map((f) => f.credits)).toEqual([true, false, false, false]);
  });

  it("picks the alias for the version it stands for, and the full id for any other", () => {
    const list = modelFamilies(parseCatalog(ACCOUNT), null);
    expect(family(list, "opus")?.versions.map((v) => v.value)).toEqual([
      "opus",
      "claude-opus-5-5",
      "claude-opus-5",
      "claude-opus-4-8",
    ]);
    expect(family(list, "haiku")?.versions[1]?.value).toBe("claude-haiku-4-5-20251001");
    // Nothing says what "fable" is here.
    expect(family(list, "fable")?.versions[0]?.value).toBe("claude-fable-5-2");
  });

  it("marks the agent's own model, even one that's no longer on offer", () => {
    expect(own("claude-opus-5-6[1m]")).toEqual(["opus"]);
    expect(own("claude-sonnet-4-6")).toEqual(["claude-sonnet-4-6"]);
    expect(own("glm-5")).toEqual([]);
    expect(own(null)).toEqual([]);
  });

  it("offers the versions it knows without a catalog, by their full ids", () => {
    const list = modelFamilies(null, "claude-opus-5-7");
    expect(labels(list)[1]).toBe("Opus 5.7 5.6 5.5 5 4.8 4.7 4.6");
    expect(family(list, "opus")?.versions[1]?.value).toBe("claude-opus-5-6");
    expect(family(list, "haiku")?.versions.map((v) => v.value)).toEqual([
      "claude-haiku-5-5",
      "claude-haiku-4-5",
    ]);
    expect(list.some((f) => f.credits)).toBe(false);
  });
});

describe("parseCatalog", () => {
  it("is null for anything but a list of models it can offer", () => {
    for (const text of [null, "", "{", "[]", "{}", catalogOf([]), catalogOf(["x", null, 3])])
      expect(parseCatalog(text)).toBeNull();
    expect(parseCatalog(catalogOf([{ id: "claude-next-9" }]))).toBeNull();
  });

  it("takes no id that would type anything else into an agent", () => {
    for (const id of ["claude-opus-5-5\nrm -rf", "claude-opus-5-5 x", "/exit claude-opus-5-5", 5])
      expect(parseCatalog(catalogOf([{ id }]))).toBeNull();
  });

  it("knows when it was fetched, to take the last one", () => {
    expect(parseCatalog(ACCOUNT)?.at).toBe(1000);
  });

  it("is only in an account's own file", () => {
    expect(isCatalogFile("1b2c-d4d451b7a053-cc.json")).toBe(true);
    for (const name of [
      "1b2c-d4d451b7a053-cc.badges.json",
      "1b2c-d4d451b7a053-cc.headless-failed.json",
      "published-dd94e277.json",
    ])
      expect(isCatalogFile(name)).toBe(false);
  });
});
