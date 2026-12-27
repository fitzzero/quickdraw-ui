// What a press on the line beside a box does: whatever comes after what makes that box so large now. It's as large as its
// words, then it takes the rest, and then it has the number that it has got by that.
import { type By, saysBy } from "#board/about";
import type { Laid } from "#board/lay";
import { other, type Point, type Way } from "#board/rect";
import { nextFor, type One, type Turned } from "#board/why";
import { MOUSE, type Reach } from "#web/board/aim";
import { edgeOf, type Logic, logicIn, THICK } from "#web/board/logic";
import type { Surface } from "#web/board/surface";

/** From so far before the end of the boxes on, the mouse is on their lines, in pixels of the window. */
const BEFORE = 1;

/** The line of a box, and what a press on it makes of that box. */
export interface Rule {
  readonly path: string;
  readonly way: Way;
  readonly to: Turned;
  /** What makes it so long now, and what comes then, in words. */
  readonly says: readonly [now: string, then: string];
}
/**
 * The line at this point of the window. The selected box has none, because the ring around it is for whoever pulls it. A finger
 * is too large for them, so on a phone one only sees them.
 */
export function ruleAt(surface: Surface, at: Point, reach: Reach): Rule | undefined {
  const { picked, canTake, camera } = surface;
  const sheet = surface.sheetNamed(picked?.split(".")[0]);
  if (picked === undefined || !sheet || camera || !canTake || reach !== MOUSE) {
    return undefined;
  }
  // As it's drawn, and not as a preview shows it. Otherwise that would go again as soon as the line has moved away.
  const logic = logicIn(surface, sheet, sheet.laid, picked);
  const one = logic && lineAt(logic, at);
  return one && one.kid.path !== picked ? ruleFor(sheet.laid, one, logic.axes.way) : undefined;
}
function lineAt({ why, axes, free }: Logic, at: Point): One | undefined {
  const { way } = axes;
  const far = at[other(way)] - axes.across(edgeOf(why));
  const one =
    far >= -BEFORE && far <= THICK
      ? why.ones.find(({ from, to }) => at[way] >= axes.along(from) && at[way] <= axes.along(to))
      : undefined;
  return one && free.has(one) ? one : undefined;
}
function ruleFor(laid: Laid, { by, from, to: until, kid }: One, way: Way): Rule | undefined {
  const { path, cell } = kid;
  const { kind } = cell.box;
  const to = nextFor(laid, path, way);
  if (to === undefined) {
    return undefined;
  }
  const inWords = (what: By | number): string =>
    typeof what === "number" ? `${Math.round(what)} ${WORDS[way]}` : saysBy(what, kind);
  return { path, way, to, says: [inWords(by === "number" ? until - from : by), inWords(to)] };
}
const WORDS = ["wide", "high"] as const;
