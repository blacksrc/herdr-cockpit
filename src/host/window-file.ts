// A limit's windows as Cockpit saw them, kept in a file in its data folder:
// the 5-hour ones in windows.json (your usual window, and what a point of the
// limit usually costs), the weekly ones in weeks.json (the weekly chart's
// line). Times, percentages and token counts only.

import * as fs from "fs/promises";
import type { AsyncContext } from "gpui-kit";
import { readTextFile, writeTextFile } from "herdr";
import {
  parseWindows,
  recordWindow,
  serializeWindows,
  type WindowRecord,
  type WindowShape,
} from "../core/ghost.ts";
import type { TokenCounts } from "../core/transcript.ts";
import { paths } from "./env.ts";
import { readSure } from "./read.ts";

/** Written at most this often while a window fills. */
const SAVE_EVERY_MS = 5 * 60_000;

export class WindowFile {
  windows: WindowRecord[] = [];
  /** The file's text when last read or written, for writing it safely. */
  private text: string | null = null;
  private dirty = false;
  private savedAt = 0;

  constructor(
    private readonly name: string,
    private readonly shape: WindowShape,
  ) {}

  private file(): string {
    return `${paths().configDir}/${this.name}`;
  }

  async load(cx: AsyncContext): Promise<void> {
    const text = await readSure(this.file(), cx);
    this.text = text;
    this.windows = parseWindows(text, this.shape);
  }

  /**
   * Adds a reading of the limit, with the tokens used here since its window
   * opened, if they're known. Null when there was nothing to keep; true when
   * it started a window, so the one before is done.
   */
  record(
    resetsAt: number,
    now: number,
    usedPct: number,
    tokens: TokenCounts | null = null,
  ): boolean | null {
    const next = recordWindow(this.windows, resetsAt, now, usedPct, this.shape, tokens);
    if (!next) return null;
    const newest = next[next.length - 1]?.resetsAt;
    const started = !this.windows.some((w) => w.resetsAt === newest);
    this.windows = next;
    this.dirty = true;
    return started;
  }

  /** Saves what changed, at most every few minutes unless `now` says so. */
  async save(now = false): Promise<void> {
    if (!this.dirty || (!now && Date.now() - this.savedAt < SAVE_EVERY_MS)) return;
    const file = this.file();
    try {
      await fs.mkdir(paths().configDir, { recursive: true });
      // Another Herdr window may write it too: whichever writes last keeps its own.
      const current = await readTextFile(file).catch(() => null);
      if (current !== this.text && current !== null) {
        const theirs = parseWindows(current, this.shape);
        const mine = new Set(this.windows.map((w) => w.resetsAt));
        this.windows = [...theirs.filter((w) => !mine.has(w.resetsAt)), ...this.windows]
          .toSorted((a, b) => a.resetsAt - b.resetsAt)
          .slice(-this.shape.keep);
      }
      const merged = serializeWindows(this.windows);
      await writeTextFile(file, merged, current);
      this.text = merged;
      this.dirty = false;
      this.savedAt = Date.now();
    } catch {
      // Kept in memory; saved with a later reading.
    }
  }
}
