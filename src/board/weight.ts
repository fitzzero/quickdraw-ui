// What an open board takes in memory, in bytes and roughly: the drawing, what stands beside it, and what its last strokes keep.
import { arrowLettersOf, statsOf } from "#board/limits";
import type { Own } from "#board/room-follow";
import { type Moved, now } from "#board/stroke";
import type { Beside, Note } from "#board/wire";
import type { Change, Did } from "#bones/act";
import { entryAt } from "#bones/address";
import { forget } from "#bones/remembered";
import type { Box, Tree } from "#bones/tree";

// So much of each there is with Node 26 on a machine with 64 bits. Nobody has to know it any better.
const A_LETTER = 1.2;
const A_BOX = 150;
/** Where a box is, by its address and by its name, and for each page the lists that say so. */
const TO_FIND_IT = 280;
const LISTS = 1_500;
/** One of a list. */
const A_PLACE = 10;
const AN_ARROW = 80;
const A_NOTE = 300;
const A_CHANGE = 600;
const A_STROKE = 1_200;

const boxesIn = (top: Box, each: number): number => {
  const { boxes, letters } = statsOf(top);
  return boxes * each + letters * A_LETTER;
};
const notesIn = (notes: Iterable<Note>): number =>
  [...notes].reduce((sum, { says }) => sum + A_NOTE + (says?.length ?? 0) * A_LETTER, 0);

/** What a drawing takes together with the lists by which one finds its boxes, and with all that stands beside it. */
export function weightOf(
  { boxes, arrows }: Tree,
  {
    places,
    notes,
  }: { readonly places: ReadonlyMap<string, unknown>; readonly notes: ReadonlyMap<string, Note> },
): number {
  const pages = boxes.reduce((sum, top) => sum + LISTS + boxesIn(top, A_BOX + TO_FIND_IT), 0);
  const ways = arrows.length * (AN_ARROW + A_PLACE) + arrowLettersOf(arrows) * A_LETTER;
  return pages + ways + places.size * A_NOTE + notesIn(notes.values());
}

/** What a stroke keeps to say what it has done, and to take it back. Whatever it has brought is on the board. */
export function weightOfStroke(did: readonly Did[], { notes = [] }: Beside = {}): number {
  const has = (one: Change): number => {
    if (one.do === "add") {
      return boxesIn(one.box, A_BOX);
    }
    return one.do === "set" ? (one.facts.words?.length ?? 0) * A_LETTER : 0;
  };
  const steps = did.map(
    ({ says, back }) =>
      A_CHANGE + says.length * A_LETTER + back.reduce((sum, one) => sum + has(one), 0),
  );
  return A_STROKE + steps.reduce((sum, one) => sum + one, 0) + notesIn(notes);
}

/**
 * What a drawing has that the next one hasn't: each box in which something has changed, with its whole list of others, and
 * all arrows that are others now. What a stroke has taken away, the stroke itself keeps.
 */
export function weightBefore(before: Tree, after: Tree, moved: Moved): number {
  const listed = (was: readonly Box[], is: readonly Box[], into: string): number => {
    if (was === is) {
      return 0;
    }
    const still = new Set(is);
    let sum = was.length * A_PLACE;
    for (const box of was) {
      if (!still.has(box)) {
        const path = into + box.name;
        const next = entryAt(after, now(path, moved))?.box;
        const { near = [], over, same, for: field } = box;
        const points = near.length + [over, same, field].filter(Boolean).length;
        sum +=
          next === undefined || next === box
            ? 0
            : A_BOX + points * AN_ARROW + listed(box.inside ?? [], next.inside ?? [], `${path}.`);
      }
    }
    return sum;
  };
  const still = before.arrows === after.arrows ? undefined : new Set(after.arrows);
  const ways = still ? before.arrows.filter((one) => !still.has(one)) : [];
  return (
    listed(before.boxes, after.boxes, "") +
    (still ? before.arrows.length * A_PLACE : 0) +
    ways.reduce((sum, { from, to }) => sum + AN_ARROW + (from.length + to.length) * A_LETTER, 0)
  );
}

export const weightOfKept = (kept: readonly Own[]): number =>
  kept.reduce((sum, { before, keeps, takes }) => sum + takes + (before ? keeps : 0), 0);

/** Lets go of all that was worked out for the pages of an old drawing which aren't on the board any more. */
export function forgetOld(old: Tree, tree: Tree): void {
  const still = new Set(tree.boxes);
  old.boxes.forEach((top) => still.has(top) || forget(top));
}

/** So many strokes always keep the drawing from before them. */
const LAST = 5;
/** The oldest strokes let go of the drawing from before them, and of nothing else, until all of those take no more than this. */
export function letGo(kept: Own[], most: number): void {
  let all = kept.reduce((sum, { before, keeps }) => sum + (before ? keeps : 0), 0);
  for (let k = 0; all > most && k < kept.length - LAST; k++) {
    const { before, ...others } = kept[k] as Own;
    if (before) {
      kept[k] = others;
      all -= others.keeps;
    }
  }
}
