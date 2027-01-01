// Cockpit updating itself from its GitHub releases. Once a day it asks GitHub
// for the newest release. A newer one is downloaded, checked against its
// SHA-256 sum, unpacked next to the mod (same disk), checked again (that it is
// Cockpit at the version the release names, and with `herdr-app check`), and
// moved in file by file: each one is renamed into place, so Herdr never reads
// half a file, and main.js goes last. Settings and data live outside the
// folder, so they stay. A copy that is a link or Cockpit's own git checkout
// (a developer's) never replaces itself.
//
// Herdr reloads a mod when one of its files gets a new modification time
// (renaming in a file that keeps its old time doesn't count), so files are
// unpacked with fresh times and main.js is touched at the end. Files that are
// the same as before stay, for fewer reloads. A program the mod started keeps
// running through a reload, so the swap finishes; if it's cut short anyway (the
// computer turns off), the next start finishes it.
//
// Releases come from release-please (.github/workflows/release.yml); each
// carries cockpit.tar.gz (the mods/cockpit folder) and SHA256SUMS.

export const REPO = "blacksrc/herdr-cockpit";
export const LATEST_URL = `https://api.github.com/repos/${REPO}/releases/latest`;
/** The newest releases with their notes, for what's new after an update that skipped some. */
export const LIST_URL = `https://api.github.com/repos/${REPO}/releases?per_page=10`;
export const RELEASES_PAGE = `https://github.com/${REPO}/releases`;
export const ASSET = "cockpit.tar.gz";
export const SUMS = "SHA256SUMS";
/** A day between checks; the first a minute after Herdr starts. */
export const CHECK_EVERY_MS = 24 * 3600_000;
export const FIRST_CHECK_MS = 60_000;
/** GitHub couldn't be reached: the next try is this much later. */
export const RETRY_CHECK_MS = 3600_000;
/** A version that failed to install isn't tried again by itself for this long. */
export const RETRY_INSTALL_MS = 6 * 3600_000;
/** A swap another copy is busy with is looked at again this often. */
export const SWAP_WAIT_MS = 30_000;
/** A start finishes a swap cut short at most this many times before calling it failed. */
export const MAX_SWAP_TRIES = 3;
/** A check cut short (its copy closed) is made again this much later. */
export const CHECK_AGAIN_MS = 60_000;
/** The note after an update has a line for so many versions, the newest ones. */
const MOST_TOLD = 3;

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** "v1.2.3" or "1.2.3" → [1, 2, 3]; null for anything else, pre-releases included. */
export function parseVersion(v: string): [number, number, number] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** Whether `latest` is a later version than `current`. */
export function isNewer(latest: string, current: string): boolean {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

export interface Release {
  /** "0.2.0". */
  version: string;
  /** Its page, with the notes. */
  url: string;
  /** The notes' first line, for the note after updating. */
  summary: string;
  /** Where cockpit.tar.gz and SHA256SUMS download from. */
  asset: string;
  sums: string;
}

/** What release notes say first, past headings, links and list marks, and how many more points they have. */
function gistOf(notes: string): { first: string; more: number } {
  const [first, ...rest] = notes
    .split("\n")
    .map((raw) => ({
      point: /^\s*[-*]\s/.test(raw),
      text: raw
        .replace(/^#+\s*/, "")
        .replace(/^\s*[-*]\s+/, "")
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/\s*\(\s*[0-9a-f]{7,40}\s*\)\s*$/, "")
        .replace(/\*\*/g, "")
        .trim(),
    }))
    .filter(
      ({ text }) =>
        text !== "" &&
        !/^v?\d+\.\d+\.\d+/.test(text) &&
        !/^(features|bug fixes|performance improvements|reverts|miscellaneous)$/i.test(text),
    );
  const text = first?.text ?? "";
  return {
    first: text.length > 90 ? `${text.slice(0, 89)}…` : text,
    more: rest.filter((l) => l.point).length,
  };
}

/** The first line of release notes worth showing. */
export function summaryOf(notes: string): string {
  return gistOf(notes).first;
}

/**
 * What's new since version `from`, out of GitHub's list of releases: the first
 * piece of news and how many more there are, for each version up to `to` on a
 * line of its own. Null when the list doesn't have that one.
 */
export function newsSince(
  list: unknown,
  from: string,
  to: string,
): { text: string; versions: number } | null {
  const passed = (Array.isArray(list) ? list : [])
    .filter(isObj)
    .filter((r) => r.draft !== true && r.prerelease !== true)
    .map((r) => {
      const tag = typeof r.tag_name === "string" ? r.tag_name : "";
      const { first, more } = gistOf(typeof r.body === "string" ? r.body : "");
      const news = `${first || "small things"}${more === 0 ? "" : ` (and ${more} more)`}`;
      return { version: parseVersion(tag)?.join(".") ?? "", news };
    })
    .filter((r) => r.version === to || (isNewer(r.version, from) && isNewer(to, r.version)))
    .toSorted((a, b) => (isNewer(a.version, b.version) ? -1 : 1));
  const versions = passed.length;
  const [newest] = passed;
  if (newest?.version !== to) return null;
  if (versions === 1) {
    const { news } = newest;
    return { text: `${news.charAt(0).toUpperCase()}${news.slice(1)}`, versions };
  }
  const lines = passed.slice(0, MOST_TOLD).map((r) => `${r.version}: ${r.news}`);
  return { text: [...lines, ...(versions > MOST_TOLD ? ["and more"] : [])].join("\n"), versions };
}

/**
 * The release GitHub calls latest, if Cockpit can install it: not a draft or
 * a pre-release, a plain version, and both files on this repository's own
 * download path.
 */
export function parseRelease(v: unknown): Release | null {
  if (!isObj(v) || v.draft === true || v.prerelease === true) return null;
  const parsed = parseVersion(typeof v.tag_name === "string" ? v.tag_name : "");
  if (!parsed) return null;
  const assets = Array.isArray(v.assets) ? v.assets.filter(isObj) : [];
  const link = (name: string): string | null => {
    const a = assets.find((x) => x.name === name);
    const url = a && typeof a.browser_download_url === "string" ? a.browser_download_url : "";
    return url.startsWith(`https://github.com/${REPO}/releases/download/`) ? url : null;
  };
  const asset = link(ASSET);
  const sums = link(SUMS);
  if (!asset || !sums) return null;
  const page = typeof v.html_url === "string" ? v.html_url : "";
  return {
    version: parsed.join("."),
    url: page.startsWith(`https://github.com/${REPO}/releases/`) ? page : RELEASES_PAGE,
    summary: summaryOf(typeof v.body === "string" ? v.body : ""),
    asset,
    sums,
  };
}

/** The SHA-256 sum SHA256SUMS lists for `name` ("<hex>  name" or "<hex> *name"). */
export function sumFor(text: string, name: string): string | null {
  for (const line of text.split("\n")) {
    const m = /^([0-9a-f]{64}) [ *]?(\S+)$/i.exec(line.trim());
    if (m?.[1] && m[2] === name) return m[1].toLowerCase();
  }
  return null;
}

/** mod.json's version, or null. */
export function versionOf(modJson: string | null): string | null {
  if (modJson === null) return null;
  try {
    const v: unknown = JSON.parse(modJson);
    if (!isObj(v) || typeof v.version !== "string") return null;
    return parseVersion(v.version)?.join(".") ?? null;
  } catch {
    return null;
  }
}

/** Whether an unpacked mod.json is Cockpit's, at `version`. */
export function isRelease(modJson: string | null, version: string): boolean {
  if (modJson === null || versionOf(modJson) !== version) return false;
  try {
    const v: unknown = JSON.parse(modJson);
    return isObj(v) && v.title === "Cockpit";
  } catch {
    return false;
  }
}

/** Why the scripts below stopped, by exit code. 17 (another swap runs) isn't a failure. */
export const INSTALL_ERRORS: Readonly<Record<number, string>> = {
  10: "this copy is linked for development",
  11: "the download didn't match its SHA-256 sum",
  12: "the download couldn't be unpacked",
  13: "the download isn't a Cockpit release",
  14: "Herdr's check of the new version failed",
  15: "its files couldn't be replaced, so the old ones were put back",
};
export const SWAP_BUSY = 17;

/**
 * Exits 0 when the mod's folder ($1) is a developer's copy: a link, a git
 * checkout of its own, or the mods/cockpit folder of Cockpit's repository.
 */
export const DEV_COPY_TEST =
  '[ -L "$1" ] || [ -e "$1/.git" ] || grep -qs \'"name": "herdr-cockpit"\' "$1/../../package.json"';

/** Stops when $1, $2 are missing or $1 isn't a folder, or it's a developer's copy (10). */
const GUARD = `
[ -n "$1" ] && [ -n "$2" ] && [ -d "$1" ] || exit 15
if ${DEV_COPY_TEST}; then exit 10; fi
`;

/**
 * Checks and unpacks a downloaded release. $1 the mod's folder, $2 a work
 * folder on the same disk, $3 the download, $4 its expected SHA-256 sum. The
 * release ends up in $2/new/cockpit, its files timed now (tar -m), so Herdr
 * sees each one change when it's moved in.
 */
export const UNPACK_SCRIPT = `${GUARD}
work=$2 tarball=$3 want=$4
if [ -d "$work/swap.lock" ] && [ -z "$(find "$work/swap.lock" -maxdepth 0 -mmin +2)" ]; then exit ${SWAP_BUSY}; fi
if command -v sha256sum >/dev/null 2>&1; then got=$(sha256sum "$tarball" | cut -d' ' -f1)
else got=$(shasum -a 256 "$tarball" | cut -d' ' -f1); fi
[ -n "$want" ] && [ "$got" = "$want" ] || exit 11
rm -rf "$work/new" && mkdir -p "$work/new" || exit 12
tar -xzmf "$tarball" -C "$work/new" || exit 12
for f in mod.json main.js bin/cockpit-tap; do [ -f "$work/new/cockpit/$f" ] || exit 13; done
`;

/**
 * Moves an unpacked release ($2/new/cockpit) into the mod's folder ($1).
 * Idempotent: run again after it was cut short, it finishes the job, and with
 * nothing left to move it does nothing. The first run checks the release with
 * `herdr-app check` (when there is one) and keeps a copy of the old folder in
 * $2/previous; a move that fails puts the old files back. Files the release
 * doesn't have (Herdr's own, say) are left alone. One swap at a time: another
 * one running exits ${SWAP_BUSY}; a lock older than 2 minutes was left by one that died.
 */
export const SWAP_SCRIPT = `${GUARD}
mod=$1 work=$2 new="$2/new/cockpit"
[ -d "$new" ] || exit 0
if ! mkdir "$work/swap.lock" 2>/dev/null; then
  [ -n "$(find "$work/swap.lock" -maxdepth 0 -mmin +2)" ] || exit ${SWAP_BUSY}
  rm -rf "$work/swap.lock" && mkdir "$work/swap.lock" || exit ${SWAP_BUSY}
fi
trap 'rmdir "$work/swap.lock" 2>/dev/null' EXIT
if [ ! -f "$work/new/.checked" ]; then
  if command -v herdr-app >/dev/null 2>&1; then
    herdr-app check "$new" >"$work/check.log" 2>&1 || exit 14
  fi
  rm -rf "$work/previous" && cp -Rp "$mod" "$work/previous" || exit 15
  : >"$work/new/.checked"
fi
restore() { cp -Rp "$work/previous/." "$mod/"; touch "$mod/main.js"; exit 15; }
cd "$new" || exit 15
find . -type f ! -path ./main.js >"$work/files" || exit 15
while IFS= read -r f; do
  cmp -s "$f" "$mod/$f" && continue
  mkdir -p "$mod/\${f%/*}" && mv -f "$f" "$mod/$f" || restore
done <"$work/files"
chmod 755 "$mod/bin/cockpit-tap" 2>/dev/null
if [ -f main.js ]; then mv -f main.js "$mod/main.js" || restore; fi
touch "$mod/main.js"
cd "$work" && rm -rf "$work/new" "$work/files"
`;
