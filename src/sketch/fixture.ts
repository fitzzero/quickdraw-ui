// For tests only: an app can't look into a sketch, and a test has to.
import type { OwnSketch, Sketch } from "#engine/sketch";

/** The same function, but one sees everything of what it makes. */
export const inside =
  <A extends readonly unknown[], S extends Sketch>(make: (...all: A) => S) =>
  (...all: A): S & OwnSketch =>
    make(...all) as S & OwnSketch;
