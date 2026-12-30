// The agents Cockpit asked to land (core/landing.ts), kept in landings.json. A
// change is made to what the file holds at that moment, and only counts once
// it's saved: of two Herdr windows, one gets to ask an agent.

import * as fs from "fs/promises";
import { readTextFile, writeTextFile } from "herdr";
import { parseLandings, serializeLandings, type Landing } from "../core/landing.ts";
import { paths } from "./env.ts";
import { createPrivate } from "./private-file.ts";

/** How often to look again when another window wrote the file first. */
const TRIES = 3;

export class Landings {
  /** What the file held when last read or written. */
  list: readonly Landing[] = [];

  private file(): string {
    return `${paths().configDir}/landings.json`;
  }

  private read(): Promise<string | null> {
    return readTextFile(this.file()).catch(() => null);
  }

  async load(): Promise<void> {
    this.list = parseLandings(await this.read());
  }

  /** False when `edit` had nothing to change any more, or it couldn't be saved. */
  async change(edit: (list: readonly Landing[]) => readonly Landing[] | null): Promise<boolean> {
    for (let i = 0; i < TRIES; i++) {
      const was = await this.read();
      const now = parseLandings(was);
      const next = edit(now);
      if (next === null) {
        this.list = now;
        return false;
      }
      try {
        await fs.mkdir(paths().configDir, { recursive: true });
        const expected = was ?? (await createPrivate(this.file()));
        await writeTextFile(this.file(), serializeLandings(next), expected);
        this.list = next;
        return true;
      } catch {
        // Written by another window meanwhile: look at what it holds now.
      }
    }
    return false;
  }
}
