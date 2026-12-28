// A row that nobody drew is there for the boxes in it. Once only one is left, that one takes the place
// of the row again, and the row goes.
import type { Change } from "#bones/act";
import { around, entryAt, join } from "#bones/address";
import { placeOf, pointingInto, type Where } from "#bones/edit";
import { isUndrawn } from "#bones/names";
import { type Sits, sitsAt, type Way } from "#bones/place";
import { pointsOf } from "#bones/resolve";
import type { Box, Facts, Tree } from "#bones/tree";
import { Draft } from "#board/draft";
import { isSmallIn, placeFor, placeOfSmall } from "#board/size";

/** What it takes to clear a row away, or nothing as long as somebody needs it. */
export function clear(tree: Tree, path: string): readonly Change[] {
  const [row, home] = [path, around(path)].map((one) => entryAt(tree, one)?.box);
  const [kid, ...more] = row?.inside ?? [];
  if (!row || !home || !isUndrawn(row) || more.length > 0 || (kid && hasSize(row))) {
    return [];
  }
  if (isNeeded(tree, path)) {
    return [];
  }
  const draft = new Draft();
  if (kid) {
    const isInTheWay = isUndrawn(kid) && !isNeeded(tree, join(path, kid.name));
    putBack(draft, { path, row, home, kid, isInTheWay, place: placeOf(tree, path) });
  }
  draft.removeEmpty(path);
  return draft.changes;
}
/** Whether another box lies over this one, stands beside it or repeats it. */
const isNeeded = (tree: Tree, path: string): boolean =>
  pointingInto(tree, path).some(({ box }) => pointsOf(box).some(({ to }) => to === path));
/** With a size of its own, a row is more than the order of what is in it. */
const hasSize = ({ wide, high }: Box): boolean => (wide ?? high) !== undefined;
interface Left {
  readonly path: string;
  readonly row: Box;
  readonly home: Box;
  /** The only one that is left in the row. */
  readonly kid: Box;
  /** That one is a row or a column which nobody drew, and which nobody needs. */
  readonly isInTheWay: boolean;
  /**
   * Where the row is. It isn't said by the name of the row: when somebody else does the same, that one is
   * gone by then.
   */
  readonly place: Where;
}
function putBack(draft: Draft, { path, row, home, kid, isInTheWay, place }: Left): void {
  const [own, into] = [join(path, kid.name), around(path)];
  const state = row.onlyIn === undefined ? {} : { onlyIn: row.onlyIn };
  if (kid.inside && isInTheWay && !hasSize(kid) && kid.row === home.row) {
    // A column that nobody drew, in another column: it was only there to stand in that row.
    for (const { name } of [...kid.inside].reverse()) {
      draft.set(draft.move(join(own, name), into, place), state);
    }
    draft.removeEmpty(own);
    return;
  }
  const now = { ...standsAgain(row, kid, home.row ? 0 : 1), ...state };
  draft.settle(draft.move(own, into, place), kid, { now });
}
/** The place of the row, and across the one of the box, where the row says nothing about that. */
function standsAgain(row: Box, kid: Box, along: Way): Facts {
  const sitsIn = (way: Way): Sits => {
    const own = sitsAt(row.at, way);
    return own === "fill" && way !== along ? sitsAt(kid.at, way) : own;
  };
  const isSmallOne = isSmallIn(along, kid);
  if (!isSmallOne && row.rest && sitsIn(along === 0 ? 1 : 0) === "middle") {
    // Nothing takes the rest and sits in the middle across. It was in the middle of both before the row came.
    return { at: "middle" };
  }
  const at = (isSmallOne ? placeOfSmall : placeFor)(sitsIn(0), sitsIn(1));
  return { ...(row.rest && { rest: true }), ...(at && { at }) };
}
