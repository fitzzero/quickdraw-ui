// Everything there is to say about the selected box right now: what the drawing says about it, and what the board knows besides.
import { aboutBox, thereIn } from "#board/about";
import { aboutField } from "#board/adjust-field";
import { canStandAt } from "#board/adjust-place";
import { othersOf } from "#web/board/changes";
import type { AboutBox } from "#web/board/layer";
import { asPart } from "#web/board/parts";
import { remarkOf } from "#web/board/remark";
import { partOfPicked } from "#web/board/uses";
import type { Surface } from "#web/board/surface";

export { aboutAllOf } from "#web/board/several-items";

/** Nothing comes back when no box is selected, or when one doesn't see it. */
export function aboutPicked(surface: Surface): AboutBox | undefined {
  const { picked = "" } = surface;
  const laid = surface.sheetNamed(picked.split(".")[0])?.laid;
  const [about, there] = laid ? [aboutBox(laid, picked), thereIn(laid, picked)] : [];
  return about && there
    ? {
        ...{ about, remark: remarkOf(surface, picked)?.says ?? "", part: partOfPicked(surface) },
        field: laid && aboutField(laid, picked),
        canStand: (spots) => canStandAt(there, spots),
        ...{ hasOthers: othersOf(surface) !== undefined, made: asPart(surface) },
      }
    : undefined;
}
