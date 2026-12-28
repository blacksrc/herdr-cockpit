// Draws the pictures of the speed bar's looks: `node art/build.ts` writes every
// film of src/core/films.ts to mods/cockpit/looks/, and `pnpm build` runs it.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { filmFile, FILMS, type Film, type FilmName } from "../src/core/films.ts";
import { Pen, sheet } from "./pen.ts";
import type { Drawings } from "./shared.ts";
import { AQUARIUM } from "./aquarium.ts";
import { CITY } from "./city.ts";
import { HAMSTER } from "./hamster.ts";
import { POPCORN } from "./popcorn.ts";
import { RACE } from "./race.ts";
import { SNAKE } from "./snake.ts";
import { STORM } from "./storm.ts";
import { TRAIN } from "./train.ts";

const DRAWINGS: Drawings = {
  ...SNAKE,
  ...HAMSTER,
  ...RACE,
  ...CITY,
  ...TRAIN,
  ...AQUARIUM,
  ...POPCORN,
  ...STORM,
};

const out = fileURLToPath(new URL("../mods/cockpit/looks/", import.meta.url));
mkdirSync(out, { recursive: true });
const old = new Set(readdirSync(out));

const isFilm = (name: string): name is FilmName => Object.hasOwn(FILMS, name);

for (const name of Object.keys(FILMS).filter(isFilm)) {
  const film: Film = FILMS[name];
  const parts = Object.keys(film.parts);
  const poses = Array.from({ length: film.poses }, (_, i) => {
    const pen = new Pen(parts[0] ?? "");
    DRAWINGS[name](pen, i / film.poses, i);
    for (const part of pen.parts.keys())
      if (!parts.includes(part)) throw new Error(`${name} has no part "${part}" in films.ts`);
    return pen;
  });
  for (const part of parts) {
    const file = filmFile(name, part);
    const drawing = sheet(
      poses.map((pen) => pen.parts.get(part)?.root),
      film,
    );
    // Herdr reads a file again when it's written, so only what's new is.
    if (!old.delete(file) || readFileSync(out + file, "utf8") !== drawing)
      writeFileSync(out + file, drawing);
  }
}
for (const file of old) rmSync(out + file);
