// A row that nobody drew is there for the boxes in it. Once only one is left, that one takes the place
// of the row again, and the row goes.
import type { Change } from "#bones/act";
import { around, entryAt, join } from "#bones/address";
import { change } from "#bones/change";
import { placeOf, type Where } from "#bones/edit";
import { type Sits, sitsAt, type Way } from "#bones/place";
import type { Box, Facts, Tree } from "#bones/tree";
import { Draft } from "#board/draft";
import { isUndrawn, type Laid } from "#board/lay";
import { type How, type Reading, readingOf } from "#board/reading";
import { placeFor } from "#board/size";

/** What a hand means when it takes a box from here to there, after these changes. */
export function leaving(
  laid: Laid,
  how: How,
  { changes }: Draft,
  from: string,
  to: string,
): Reading | undefined {
  const { tree, wrong } = change(laid.tree, changes);
  const more = wrong.length === 0 ? clear(tree, around(from)) : [];
  // The new place can be in there as well, so it may have another address then.
  const { moved } = change(tree, more);
  return (
    readingOf(laid, how, [...changes, ...more], moved.get(to) ?? to) ??
    // Something else needs that row, so it stays.
    readingOf(laid, how, changes, to)
  );
}

/** What it takes to clear a row away, or nothing as long as somebody needs it. */
export function clear(tree: Tree, path: string): readonly Change[] {
  const [row, home] = [path, around(path)].map((one) => entryAt(tree, one)?.box);
  const [kid, ...more] = row?.inside ?? [];
  if (!row || !home || !isUndrawn(row) || more.length > 0) {
    return [];
  }
  const draft = new Draft();
  if (kid) {
    putBack(draft, { path, row, home, kid, place: placeOf(tree, path) });
  }
  draft.removeEmpty(path);
  return draft.changes;
}
interface Left {
  readonly path: string;
  readonly row: Box;
  readonly home: Box;
  /** The only one that is left in the row. */
  readonly kid: Box;
  /**
   * Where the row is. It isn't said by the name of the row: when somebody else does the same, that one is
   * gone by then.
   */
  readonly place: Where;
}
function putBack(draft: Draft, { path, row, home, kid, place }: Left): void {
  const [own, into] = [join(path, kid.name), around(path)];
  const state = row.onlyIn === undefined ? {} : { onlyIn: row.onlyIn };
  if (isUndrawn(kid) && kid.row === home.row) {
    // A column that nobody drew, in another column: it was only there to stand in that row.
    for (const { name } of [...(kid.inside ?? [])].reverse()) {
      draft.set(draft.move(join(own, name), into, place), state);
    }
    draft.removeEmpty(own);
    return;
  }
  const at = sitsLike(row, kid, home.row ? 0 : 1);
  draft.settle(draft.move(own, into, place), kid, {
    ...(row.rest && { rest: true }),
    ...(at && { at }),
    ...state,
  });
}
/** The place of the row, and across the one of the box, where the row says nothing about that. */
function sitsLike(row: Box, kid: Box, along: Way): Facts["at"] {
  const sitsIn = (way: Way): Sits => {
    const own = sitsAt(row.at, way);
    return own === "fill" && way !== along ? sitsAt(kid.at, way) : own;
  };
  return placeFor(sitsIn(0), sitsIn(1));
}
