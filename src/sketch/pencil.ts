// What the code of an app draws with. One pencil makes shapes for the engine, and another one HTML for whoever has none. The
// code doesn't know which of them it has.
import type { Beam, Lights, LightSheet } from "#engine/lights";
import type { Paint, Point, Rect } from "#engine/shape";

/** A flat box. Its edge is inside of it. */
export type Flat = Pick<Paint, "fill" | "edge" | "line" | "round">;
/** Where a line or an edge has none, it has a gap. */
export type Points = readonly (Point | undefined)[];

/** All of it counts in pixels of the page, from the corner of the box. What comes later lies on what was there. */
export interface Pencil {
  readonly box: (rect: Rect, flat: Flat) => void;
  /** From one point to another. When both are the same, it's a round dot. */
  readonly beam: (from: Point, to: Point, beam: Beam) => void;
  /** One line through many points. */
  readonly line: (points: Points, beam: Beam) => void;
  /** All that lies between an upper and a lower edge, which have equally many points. */
  readonly sheet: (upper: Points, lower: Points, sheet: LightSheet) => void;
}
/** The pencil of the engine puts its shapes on a list. */
export const pencilFor = (shapes: Lights): Pencil => shapes;
