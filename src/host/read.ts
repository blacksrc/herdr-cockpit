// Reading a file that matters. For a moment after a reload Herdr can answer
// null for one that's there, and your settings mustn't count as gone then: a
// file that exists is read again.

import * as fs from "fs/promises";
import type { AsyncContext } from "gpui-kit";
import { readTextFile } from "herdr";

const TRIES = 4;
const WAIT_MS = 300;

/** A file's text, or null when there's none (or it can't be read). */
export async function readSure(file: string, cx: AsyncContext): Promise<string | null> {
  for (let i = 1; ; i++) {
    const text = await readTextFile(file).catch(() => null);
    if (text !== null || i === TRIES || !(await fs.exists(file).catch(() => false))) return text;
    await cx.sleep(WAIT_MS);
  }
}
