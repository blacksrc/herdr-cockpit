import type { FilmName } from "../src/core/films.ts";
import type { Pen } from "./pen.ts";

/** Draws one pose of a film: `t` goes from 0 to 1 over all of them. */
export type Drawing = (pen: Pen, t: number, pose: number) => void;
export type Drawings = Record<FilmName, Drawing>;

/** What a sleeper says. */
export const ZZ: Drawing = (pen) => {
  pen.line("#000000", 1.2, "M0-4.4H4L0 0H4");
  pen.line("#000000", 1, "M6.6-8.4H9.6L6.6-5.1H9.6", 0.8);
};
