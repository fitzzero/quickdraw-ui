// The same as `dress` in src/flesh, for a look in which things have a thickness, or panels stand at an angle. The compiler
// holds it against the drawing in the same way, and it knows four words more.
import { findForLook, whole } from "#bones/address";
import type { Drawing } from "#draw/check";
import type { Flesh } from "#engine/flesh";
import { dressBy, type Refused } from "#flesh/dress";
import { flesh } from "#flesh/flesh";
import type { Skin, Turned, WholeLook } from "#skin/skin";
import { CSS } from "#solid/css";
import { Carpenter } from "#solid/dresser";
import { PROGRAM } from "#solid/shader";

const solid: Flesh = {
  ...{ ...flesh, program: PROGRAM, css: CSS },
  newDresser: (paper) => new Carpenter(paper),
};

/**
 * A look for this drawing: `export default dress(YourChats, { ... })`. What one can press can be `thick` in it, and `rises`
 * and `leans` below the mouse. And a single box can stand `turned`.
 */
export function dress<D, const L extends WholeLook>(
  drawing: Drawing<D>,
  look: L & Refused<L, D>,
): Skin {
  for (const [address, { turned }] of Object.entries((look as WholeLook).boxes ?? {})) {
    const why = turned && whyNotTurned(drawing, address, turned);
    if (why !== undefined) {
      throw new Error(`"${address}" can't stand turned${why}`);
    }
  }
  return dressBy(solid, drawing, look);
}
/** What the compiler can't see. */
function whyNotTurned(drawing: Drawing, address: string, turned: Turned): string | undefined {
  const { box } = findForLook(drawing, address);
  const { kind, over } = whole(drawing, box);
  if (kind === "screen" || over !== undefined) {
    return ": a whole page and what lies on top of one are always flat";
  }
  const isFine = Object.values(turned).every((degrees) => degrees > 0 && degrees <= MOST);
  return isFine ? undefined : ` by that much: ${MOST} degrees are the most, and 1 is the least`;
}
const MOST = 20;
