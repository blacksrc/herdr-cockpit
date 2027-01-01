// The updater: reading GitHub's answer, and the shell scripts that check and
// move a release in, run for real against a throwaway folder.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  isNewer,
  isRelease,
  newsSince,
  parseRelease,
  parseVersion,
  sumFor,
  summaryOf,
  SWAP_BUSY,
  SWAP_SCRIPT,
  UNPACK_SCRIPT,
  versionOf,
} from "../src/core/update.ts";

const DOWNLOAD = "https://github.com/blacksrc/herdr-cockpit/releases/download/v0.2.0";

/** GitHub's answer for a release, as release-please and the release workflow make it. */
function answer(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    tag_name: "v0.2.0",
    html_url: "https://github.com/blacksrc/herdr-cockpit/releases/tag/v0.2.0",
    draft: false,
    prerelease: false,
    body: [
      "## [0.2.0](https://github.com/blacksrc/herdr-cockpit/compare/v0.1.0...v0.2.0) (2026-12-19)",
      "",
      "",
      "### Features",
      "",
      "* network tab and settings tabs ([95a02de](https://github.com/blacksrc/herdr-cockpit/commit/95a02de))",
    ].join("\n"),
    assets: [
      { name: "cockpit.tar.gz", browser_download_url: `${DOWNLOAD}/cockpit.tar.gz` },
      { name: "SHA256SUMS", browser_download_url: `${DOWNLOAD}/SHA256SUMS` },
    ],
    ...over,
  };
}

describe("versions", () => {
  it("reads plain versions, with or without a v", () => {
    expect(parseVersion("v1.2.3")).toEqual([1, 2, 3]);
    expect(parseVersion("0.10.0")).toEqual([0, 10, 0]);
    expect(parseVersion("1.2")).toBeNull();
    expect(parseVersion("1.2.3-beta.1")).toBeNull();
  });

  it("compares them part by part, as numbers", () => {
    expect(isNewer("0.2.0", "0.1.9")).toBe(true);
    expect(isNewer("v0.10.0", "0.9.0")).toBe(true);
    expect(isNewer("1.0.0", "0.99.99")).toBe(true);
    expect(isNewer("0.2.0", "0.2.0")).toBe(false);
    expect(isNewer("0.1.0", "0.2.0")).toBe(false);
    expect(isNewer("soon", "0.1.0")).toBe(false);
  });

  it("reads mod.json's version, and knows a Cockpit release", () => {
    const mod = JSON.stringify({ title: "Cockpit", version: "0.2.0" });
    expect(versionOf(mod)).toBe("0.2.0");
    expect(versionOf("{oops")).toBeNull();
    expect(isRelease(mod, "0.2.0")).toBe(true);
    expect(isRelease(mod, "0.3.0")).toBe(false);
    expect(isRelease(JSON.stringify({ title: "Other", version: "0.2.0" }), "0.2.0")).toBe(false);
  });
});

describe("parseRelease", () => {
  it("reads the version, both downloads and a line of the notes", () => {
    expect(parseRelease(answer())).toEqual({
      version: "0.2.0",
      url: "https://github.com/blacksrc/herdr-cockpit/releases/tag/v0.2.0",
      summary: "network tab and settings tabs",
      asset: `${DOWNLOAD}/cockpit.tar.gz`,
      sums: `${DOWNLOAD}/SHA256SUMS`,
    });
  });

  it.each([
    ["a draft", { draft: true }],
    ["a pre-release", { prerelease: true }],
    ["an odd tag", { tag_name: "nightly" }],
    ["a release whose files aren't attached yet", { assets: [] }],
    [
      "files from somewhere else",
      {
        assets: [
          { name: "cockpit.tar.gz", browser_download_url: "https://example.com/cockpit.tar.gz" },
          { name: "SHA256SUMS", browser_download_url: `${DOWNLOAD}/SHA256SUMS` },
        ],
      },
    ],
  ])("skips %s", (_why, over) => {
    expect(parseRelease(answer(over))).toBeNull();
  });

  it("links the releases page when the given page isn't this repository's", () => {
    expect(parseRelease(answer({ html_url: "https://example.com/x" }))?.url).toBe(
      "https://github.com/blacksrc/herdr-cockpit/releases",
    );
  });

  it("summarises notes past headings, links and commit ids", () => {
    expect(summaryOf("### Bug Fixes\n\n* **panel:** stop the drag ([abc1234](https://x))")).toBe(
      "panel: stop the drag",
    );
    expect(summaryOf("")).toBe("");
  });
});

/** Release notes with these points, as release-please writes them. */
const notes = (version: string, ...points: string[]): string =>
  [
    `## [${version}](https://github.com/blacksrc/herdr-cockpit/compare/x...v${version}) (2027-01-01)`,
    "",
    "### Features",
    "",
    ...points.map(
      (p) => `* ${p} ([95a02de](https://github.com/blacksrc/herdr-cockpit/commit/95a02de))`,
    ),
    "",
  ].join("\n");
const release = (version: string, ...points: string[]): Record<string, unknown> =>
  answer({ tag_name: `v${version}`, body: notes(version, ...points) });

describe("the news of an update", () => {
  const LIST = [
    release("0.5.0", "the newest"),
    release("0.4.0", "a tape", "a chart", "a page"),
    release("0.3.1", "a fix"),
    release("0.3.0", "a logbook", "a landing"),
    release("0.2.0", "tabs"),
  ];

  it("is the version's first point, and how many more it has", () => {
    expect(newsSince(LIST, "0.3.1", "0.4.0")).toEqual({
      text: "A tape (and 2 more)",
      versions: 1,
    });
    expect(newsSince(LIST, "0.3.0", "0.3.1")).toEqual({ text: "A fix", versions: 1 });
  });

  it("has a line for each version it skipped", () => {
    expect(newsSince(LIST.toReversed(), "0.3.0", "0.4.0")).toEqual({
      text: "0.4.0: a tape (and 2 more)\n0.3.1: a fix",
      versions: 2,
    });
    expect(newsSince(LIST, "0.1.0", "0.5.0")).toEqual({
      text: "0.5.0: the newest\n0.4.0: a tape (and 2 more)\n0.3.1: a fix\nand more",
      versions: 5,
    });
  });

  it("leaves out drafts and pre-releases", () => {
    const list = [
      release("0.4.0", "a tape"),
      { ...release("0.3.9", "not yet"), draft: true },
      { ...release("0.3.8", "a try"), prerelease: true },
      { ...release("0.3.7"), tag_name: "nightly" },
    ];
    expect(newsSince(list, "0.3.1", "0.4.0")?.versions).toBe(1);
  });

  it("counts the points of a list, not the words around it", () => {
    const body = "This one is about speed.\n\n- faster\n- smoother\n\nThanks to all.";
    expect(newsSince([answer({ body })], "0.1.0", "0.2.0")?.text).toBe(
      "This one is about speed. (and 2 more)",
    );
    expect(newsSince([answer({ body: null })], "0.1.0", "0.2.0")?.text).toBe("Small things");
  });

  it("is nothing without the version itself", () => {
    expect(newsSince(LIST, "0.5.0", "0.6.0")).toBeNull();
    for (const odd of [null, "missing", {}, [], [null, 3]])
      expect(newsSince(odd, "0.1.0", "0.2.0")).toBeNull();
  });
});

describe("sumFor", () => {
  const hex = "a".repeat(64);
  it("finds a file's sum in either format sha256sum writes", () => {
    expect(sumFor(`${hex}  cockpit.tar.gz\n`, "cockpit.tar.gz")).toBe(hex);
    expect(sumFor(`${"B".repeat(64)} *cockpit.tar.gz`, "cockpit.tar.gz")).toBe("b".repeat(64));
    expect(sumFor(`${hex}  other.tar.gz`, "cockpit.tar.gz")).toBeNull();
    expect(sumFor("abc  cockpit.tar.gz", "cockpit.tar.gz")).toBeNull();
  });
});

// ---- the scripts --------------------------------------------------------------

const OLD = new Date("2020-01-01T00:00:00Z");
let root: string;
let mod: string;
let work: string;
let tarball: string;

function write(path: string, text: string, mode = 0o644): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  chmodSync(path, mode);
  utimesSync(path, OLD, OLD);
}

/** A Cockpit folder at `version`; `extra` adds files. */
function cockpit(dir: string, version: string, word: string, extra: Record<string, string> = {}) {
  write(join(dir, "mod.json"), JSON.stringify({ title: "Cockpit", version }));
  write(join(dir, "main.js"), `// ${word}\n`);
  write(join(dir, "bin/cockpit-tap"), `#!/bin/sh\n# ${word}\n`, 0o755);
  write(join(dir, "icons/gauge.svg"), `<svg>${word}</svg>`);
  for (const [name, text] of Object.entries(extra)) write(join(dir, name), text);
}

function pack(dir: string): string {
  const out = join(root, "cockpit.tar.gz");
  const r = spawnSync("tar", ["-czf", out, "-C", dirname(dir), "cockpit"]);
  expect(r.status).toBe(0);
  return out;
}

const sha = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

/** Runs a script with a fake herdr-app (its exit code from `check`) and only the system's tools. */
function run(script: string, args: string[], check = 0) {
  return spawnSync("sh", ["-c", script, "sh", ...args], {
    encoding: "utf8",
    env: {
      PATH: `${join(root, "bin")}:/usr/bin:/bin`,
      HOME: join(root, "home"),
      CHECK_EXIT: String(check),
      CHECK_LOG: join(root, "check.log"),
    },
  });
}

const unpack = (sum = sha(tarball), at = mod) => run(UNPACK_SCRIPT, [at, work, tarball, sum]);
const swap = (check = 0, at = mod) => run(SWAP_SCRIPT, [at, work], check);
const read = (path: string) => readFileSync(join(mod, path), "utf8");

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "cockpit-update-"));
  mod = join(root, "home/.config/herdr-app/mods/cockpit");
  work = join(root, "home/.config/herdr-app/data/cockpit/update");
  mkdirSync(work, { recursive: true });
  write(
    join(root, "bin/herdr-app"),
    '#!/bin/sh\necho "$@" >>"$CHECK_LOG"\nexit "$CHECK_EXIT"\n',
    0o755,
  );
  // Installed: 0.1.0, with a file Herdr wrote and one the new version dropped.
  cockpit(mod, "0.1.0", "old", { "gpui-kit.d.ts": "// Herdr's", "icons/gone.svg": "<svg/>" });
  cockpit(join(root, "release/cockpit"), "0.2.0", "new");
  tarball = pack(join(root, "release/cockpit"));
});
afterEach(() => {
  // A test makes a folder read-only, and the backup copies keep that.
  spawnSync("chmod", ["-R", "u+rwX", root]);
  rmSync(root, { recursive: true, force: true });
});

describe("the unpack script", () => {
  it("unpacks a download whose sum matches, its files timed now", () => {
    expect(unpack().status).toBe(0);
    const main = join(work, "new/cockpit/main.js");
    expect(readFileSync(main, "utf8")).toBe("// new\n");
    expect(statSync(main).mtimeMs).toBeGreaterThan(Date.now() - 60_000);
  });

  it("refuses a download whose sum doesn't match", () => {
    expect(unpack("0".repeat(64)).status).toBe(11);
    expect(unpack("").status).toBe(11);
    expect(existsSync(join(work, "new"))).toBe(false);
  });

  it("refuses a download that isn't a Cockpit folder", () => {
    rmSync(join(root, "release/cockpit/bin"), { recursive: true });
    tarball = pack(join(root, "release/cockpit"));
    expect(unpack().status).toBe(13);
  });
});

describe("the swap script", () => {
  it("moves the new files in, main.js last and touched; leaves the rest alone", () => {
    expect(unpack().status).toBe(0);
    const r = swap();
    expect(r.status).toBe(0);
    expect(read("main.js")).toBe("// new\n");
    expect(JSON.parse(read("mod.json")).version).toBe("0.2.0");
    expect(read("icons/gauge.svg")).toBe("<svg>new</svg>");
    expect(statSync(join(mod, "bin/cockpit-tap")).mode & 0o111).toBe(0o111);
    // Herdr reloads on a new modification time.
    expect(statSync(join(mod, "main.js")).mtimeMs).toBeGreaterThan(Date.now() - 60_000);
    expect(read("gpui-kit.d.ts")).toBe("// Herdr's");
    expect(existsSync(join(mod, "icons/gone.svg"))).toBe(true);
    // Checked first, the old folder kept, nothing left behind.
    expect(readFileSync(join(root, "check.log"), "utf8")).toContain(join(work, "new/cockpit"));
    expect(readFileSync(join(work, "previous/main.js"), "utf8")).toBe("// old\n");
    expect(existsSync(join(work, "new"))).toBe(false);
    expect(existsSync(join(work, "swap.lock"))).toBe(false);
  });

  it("leaves a file alone that hasn't changed, so Herdr reloads less often", () => {
    for (const dir of [mod, join(root, "release/cockpit")])
      write(join(dir, "looks/tide.svg"), "<svg>tide</svg>");
    tarball = pack(join(root, "release/cockpit"));
    unpack();
    expect(swap().status).toBe(0);
    expect(statSync(join(mod, "looks/tide.svg")).mtimeMs).toBe(OLD.getTime());
    expect(read("icons/gauge.svg")).toBe("<svg>new</svg>");
    expect(existsSync(join(work, "new"))).toBe(false);
  });

  it("moves them all in where files can't be compared", () => {
    write(join(root, "bin/cmp"), "#!/bin/sh\nexit 127\n", 0o755);
    for (const dir of [mod, join(root, "release/cockpit")])
      write(join(dir, "looks/tide.svg"), "<svg>tide</svg>");
    tarball = pack(join(root, "release/cockpit"));
    unpack();
    expect(swap().status).toBe(0);
    expect(statSync(join(mod, "looks/tide.svg")).mtimeMs).toBeGreaterThan(Date.now() - 60_000);
    expect(read("main.js")).toBe("// new\n");
  });

  it("changes nothing when Herdr's check fails", () => {
    unpack();
    expect(swap(1).status).toBe(14);
    expect(read("main.js")).toBe("// old\n");
    expect(JSON.parse(read("mod.json")).version).toBe("0.1.0");
    expect(existsSync(join(work, "swap.lock"))).toBe(false);
  });

  it("finishes a swap that was cut short, without checking or backing up again", () => {
    unpack();
    // The first run checked, kept the old folder and moved two files, then stopped.
    spawnSync("cp", ["-Rp", mod, join(work, "previous")]);
    writeFileSync(join(work, "new/.checked"), "");
    for (const f of ["mod.json", "icons/gauge.svg"])
      renameSync(join(work, "new/cockpit", f), join(mod, f));
    expect(swap(1).status).toBe(0);
    expect(read("main.js")).toBe("// new\n");
    expect(read("bin/cockpit-tap")).toContain("# new");
    expect(readFileSync(join(work, "previous/main.js"), "utf8")).toBe("// old\n");
  });

  it("does nothing with nothing to move", () => {
    expect(swap().status).toBe(0);
    expect(read("main.js")).toBe("// old\n");
  });

  it("waits for a swap that's running, and takes over one that died", () => {
    unpack();
    mkdirSync(join(work, "swap.lock"));
    expect(swap().status).toBe(SWAP_BUSY);
    expect(unpack().status).toBe(SWAP_BUSY);
    expect(read("main.js")).toBe("// old\n");
    const stale = new Date(Date.now() - 5 * 60_000);
    utimesSync(join(work, "swap.lock"), stale, stale);
    expect(swap().status).toBe(0);
    expect(read("main.js")).toBe("// new\n");
  });

  it("puts the old files back when one can't be moved in", () => {
    if (process.getuid?.() === 0) return; // root writes anywhere
    unpack();
    chmodSync(join(mod, "icons"), 0o555);
    try {
      expect(swap().status).toBe(15);
    } finally {
      chmodSync(join(mod, "icons"), 0o755);
    }
    expect(read("main.js")).toBe("// old\n");
    expect(JSON.parse(read("mod.json")).version).toBe("0.1.0");
  });
});

describe("a developer's copy", () => {
  it("is never replaced: a link, a git checkout, or Cockpit's own repository", () => {
    const elsewhere = join(root, "elsewhere/cockpit");
    cockpit(elsewhere, "0.1.0", "dev");
    rmSync(mod, { recursive: true });
    symlinkSync(elsewhere, mod);
    expect(unpack().status).toBe(10);
    expect(swap().status).toBe(10);

    const repo = join(root, "repo");
    cockpit(join(repo, "mods/cockpit"), "0.1.0", "dev");
    write(join(repo, "package.json"), '{\n  "name": "herdr-cockpit"\n}\n');
    expect(unpack(sha(tarball), join(repo, "mods/cockpit")).status).toBe(10);

    mkdirSync(join(elsewhere, ".git"));
    expect(swap(0, elsewhere).status).toBe(10);
    expect(readFileSync(join(elsewhere, "main.js"), "utf8")).toBe("// dev\n");
  });
});
