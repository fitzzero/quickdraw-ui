// The same as `dress` in src/flesh, for a look in which things have a thickness. The compiler holds it against the drawing in
// the same way, and it knows three words more.
import type { Drawing } from "#draw/check";
import type { Flesh } from "#engine/flesh";
import { dressBy, flesh, type Refused } from "#flesh/dress";
import type { Skin, WholeLook } from "#skin/skin";
import { sideOf } from "#solid/css";
import { Carpenter } from "#solid/dresser";
import { PROGRAM } from "#solid/shader";

const solid: Flesh = {
  ...{ ...flesh, program: PROGRAM, css: { ...flesh.css, side: sideOf } },
  newDresser: (paper) => new Carpenter(paper),
};

/**
 * A look for this drawing: `export default dress(YourChats, { ... })`. What one can press can be `thick` in it, and `rises`
 * and `leans` below the mouse.
 */
export const dress = <D, const L extends WholeLook>(
  drawing: Drawing<D>,
  look: L & Refused<L, D>,
): Skin => dressBy(solid, drawing, look);
