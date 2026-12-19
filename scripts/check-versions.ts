// Checks that the JSON files parse and that the version is the same in
// package.json, mods/cockpit/mod.json and release-please's manifest. Given a
// tag ("v0.2.0"), it must be that version too: installed copies read their
// version from mod.json to know whether a release is newer.
// Run by CI and the release workflow: `node scripts/check-versions.ts [tag]`.
import { readFileSync } from "node:fs";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function read(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    return fail(`${file}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

function field(v: unknown, key: string): unknown {
  if (typeof v !== "object" || v === null) return undefined;
  const value: unknown = Object.getOwnPropertyDescriptor(v, key)?.value;
  return value;
}

read("keys.json");
read("release-please-config.json");
const versions: Record<string, unknown> = {
  "package.json": field(read("package.json"), "version"),
  "mods/cockpit/mod.json": field(read("mods/cockpit/mod.json"), "version"),
  ".release-please-manifest.json": field(read(".release-please-manifest.json"), "."),
};
const tag = process.argv[2];
if (tag !== undefined) versions[`the tag ${tag}`] = tag.replace(/^v/, "");

const distinct = new Set(Object.values(versions));
if (distinct.size !== 1 || typeof [...distinct][0] !== "string") {
  for (const [where, v] of Object.entries(versions)) console.error(`${where}: ${String(v)}`);
  fail("The versions don't agree.");
}
console.log(`Version ${String([...distinct][0])} everywhere.`);
