import type { FilmName } from "../src/core/films.ts";
import type { Ink, Pen } from "./pen.ts";

/** Draws one pose of a film: `t` goes from 0 to 1 over all of them. */
export type Drawing = (pen: Pen, t: number, pose: number) => void;
export type Drawings = Record<FilmName, Drawing>;

/** What a sleeper says. */
export const ZZ: Drawing = (pen) => {
  pen.line("#000000", 1.2, "M0-4.4H4L0 0H4");
  pen.line("#000000", 1, "M6.6-8.4H9.6L6.6-5.1H9.6", 0.8);
};

/** A leg from its hip down to the ground, at y 0: how far its foot goes, how high, and where in its step it is, 0–1. */
export interface Step {
  reach: number;
  lift: number;
  turn: number;
  /** How far its knee is bent, forward or back. */
  bend?: number;
}

export function leg(pen: Pen, ink: Ink, width: number, x: number, hip: number, step: Step): void {
  const { reach, lift, turn, bend = 0 } = step;
  const foot = x + reach * Math.sin(2 * Math.PI * turn);
  const ground = -lift * Math.max(0, Math.cos(2 * Math.PI * turn));
  const points = [(x + foot) / 2 + bend, (hip + ground) / 2, foot, ground - width / 2];
  pen.line(ink, width, `M${x} ${hip}Q${points.map((v) => v.toFixed(2)).join(" ")}`);
}
