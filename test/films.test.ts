import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { filmFile, FILMS, SNAKE_WAVE, type Film, type FilmName } from "../src/core/films.ts";

const folder = fileURLToPath(new URL("../mods/cockpit/looks/", import.meta.url));
const isFilm = (name: string): name is FilmName => Object.hasOwn(FILMS, name);
const files = Object.keys(FILMS)
  .filter(isFilm)
  .flatMap((name) => {
    const film: Film = FILMS[name];
    return Object.entries(film.parts).map(([part, kind]) => {
      const file = filmFile(name, part);
      return { file, film, kind };
    });
  });

describe("the looks' drawings", () => {
  it("are all there, and no others", () => {
    expect(readdirSync(folder).toSorted()).toEqual(files.map((f) => f.file).toSorted());
  });

  it.each(files)("$file has every pose, side by side", ({ file, film }) => {
    const svg = readFileSync(folder + file, "utf8");
    const box = /^<svg [^>]*viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
    expect(box?.slice(1).map(Number)).toEqual([film.width * film.poses, film.height]);
    const poses = [...svg.matchAll(/^<svg x="([\d.]+)" /gm)].map((m) => Number(m[1]));
    expect(poses).toEqual(Array.from({ length: poses.length }, (_, i) => i * film.width));
    expect(poses.length).toBeLessThanOrEqual(film.poses);
  });

  it.each(files)("$file is made of what every reader of SVG can draw", ({ file }) => {
    const svg = readFileSync(folder + file, "utf8");
    const known = ["svg", "defs", "g", "use", "path", "circle", "ellipse", "rect"];
    for (const [, tag] of svg.matchAll(/<([a-z]+)/g)) expect(known).toContain(tag);
    expect(svg).not.toMatch(/NaN|undefined|Infinity|e-\d/);
    // Herdr draws a picture that's too wide for the graphics card not at all.
    const wide = Number(/ width="([\d.]+)"/.exec(svg)?.[1]);
    expect(wide).toBeLessThan(4000);
  });
});

describe("the snake", () => {
  it("moves by whole pixels, so that its pieces stay in line", () => {
    expect(SNAKE_WAVE.length % SNAKE_WAVE.poses).toBe(0);
    expect(FILMS["snake-body"].width).toBe(SNAKE_WAVE.length + 2);
    expect(FILMS["snake-neck"].poses).toBe(FILMS["snake-body"].poses);
  });
});
