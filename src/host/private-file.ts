// Files only their owner can read, in Cockpit's data folder.

import { exec } from "herdr";

/**
 * Makes a file only its owner can read (600), since it says what they worked
 * on: empty, and a rewrite keeps its mode. What it holds then, for writing it
 * safely; null when there is one already.
 */
export async function createPrivate(file: string): Promise<string | null> {
  const args = ["-c", 'umask 077 && set -C && : > "$1"', "sh", file];
  const made = await exec("sh", args).catch(() => null);
  return made?.code === 0 ? "" : null;
}
