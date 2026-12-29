// Remembers how many boxes and letters each untouched subtree holds (`WeakMap`), so checking a page's caps and a board's
// costs only the spine of what changed, and the boxes that repeat a part.
import { DEEPEST, entryAt } from "#bones/address";
import type { Answer } from "#bones/change";
import type { WrongLine } from "#bones/text";
import { type Arrow, type Box, statesOf, type Tree } from "#bones/tree";
import type { Note } from "#board/wire";

export const MAX_PAGE_BOXES = 2_000;
export const MAX_BOARD_LETTERS = 500_000;
/** So many boxes a page shows at most, and all pages together, once the parts that they repeat are written out. */
export const MAX_SHOWN_BOXES = 10_000;
export const MAX_BOARD_SHOWN = 100_000;

interface BoxStats {
  readonly boxes: number;
  readonly letters: number;
  readonly deep: number;
  /** Whether it repeats a part, or something in it does. */
  readonly hasParts: boolean;
}

const lengthOf = (all: readonly string[]): number => all.reduce((sum, one) => sum + one.length, 0);
/** All that a box says in letters: its name, its words, its states, and the addresses of others. */
const lettersOf = ({ name, words = "", over = "", same = "", near = [], ...box }: Box): number =>
  lengthOf([name, words, over, same, ...near.map(({ to }) => to), ...statesOf(box)]);

const byBox = new WeakMap<Box, BoxStats>();
const byArrows = new WeakMap<readonly Arrow[], number>();

function statsOf(box: Box): BoxStats {
  const hit = byBox.get(box);
  if (hit) {
    return hit;
  }
  let [boxes, deep, hasParts] = [1, 0, box.same !== undefined];
  let letters = lettersOf(box);
  for (const kid of box.inside ?? []) {
    const sub = statsOf(kid);
    boxes += sub.boxes;
    letters += sub.letters;
    deep = Math.max(deep, sub.deep);
    hasParts ||= sub.hasParts;
  }
  const next = { boxes, letters, deep: deep + 1, hasParts };
  byBox.set(box, next);
  return next;
}

/** What one sees of a box once its parts are written out: how many boxes, and how many levels of them. */
type Shown = Pick<BoxStats, "boxes" | "deep">;
/** Counts each part once, however often it's repeated. So this knows what a page would cost before anybody lays it out. */
function counterOf(tree: Tree): (box: Box) => Shown {
  const known = new Map<Box, Shown>();
  const count = (box: Box, around: number): Shown => {
    const own = statsOf(box);
    const before = own.hasParts ? known.get(box) : own;
    if (before) {
      return before;
    }
    if (around > DEEPEST) {
      return { boxes: own.boxes, deep: Infinity };
    }
    // A box that repeats a part has no others in it, and is one with that.
    const part = box.same === undefined ? undefined : entryAt(tree, box.same)?.box;
    let [boxes, deep] = [part ? 0 : 1, 0];
    for (const one of part ? [part] : (box.inside ?? [])) {
      const kid = count(one, around + 1);
      boxes += kid.boxes;
      deep = Math.max(deep, kid.deep);
    }
    const shown = { boxes, deep: deep + 1 };
    known.set(box, shown);
    return shown;
  };
  return (box) => count(box, 0);
}

function arrowLettersOf(arrows: readonly Arrow[]): number {
  const hit = byArrows.get(arrows);
  if (hit !== undefined) {
    return hit;
  }
  let letters = 0;
  for (const arrow of arrows) {
    letters += arrow.from.length + arrow.to.length + arrow.does.length;
  }
  byArrows.set(arrows, letters);
  return letters;
}

export function countTreeBoxes(tree: Tree): number {
  let total = 0;
  for (const top of tree.boxes) {
    total += statsOf(top).boxes;
  }
  return total;
}

export function countBoardLetters(tree: Tree): number {
  let total = arrowLettersOf(tree.arrows);
  for (const top of tree.boxes) {
    total += statsOf(top).letters;
  }
  return total;
}

/** What stands beside a drawing. */
export interface BesideNow {
  readonly places: ReadonlyMap<string, unknown>;
  readonly notes: ReadonlyMap<string, Note>;
}
function countBesideLetters({ places, notes }: BesideNow): number {
  let total = 0;
  for (const path of places.keys()) {
    total += path.length;
  }
  for (const { id, says, on = "", by = "", step } of notes.values()) {
    total += id.length + (says?.length ?? 0) + on.length + by.length;
    total += step ? lengthOf([...(step.shows ?? []), ...(step.looks ?? [])]) : 0;
  }
  return total;
}
/** Refuses a change with which a board has more letters than it can hold, with all that stands beside the drawing. */
export function wrongLetters(
  [before, was]: readonly [Tree, BesideNow],
  [after, next]: readonly [Tree, BesideNow],
): string | undefined {
  const now = countBoardLetters(after) + countBesideLetters(next);
  const isFuller = (): boolean => now > countBoardLetters(before) + countBesideLetters(was);
  return now > MAX_BOARD_LETTERS && isFuller() ? FULL : undefined;
}
const FULL = "This board has 500,000 letters, and that's as many as a board can hold";

/** Each page as it was before, by the name that it has now. */
function priorPagesOf(
  before: Tree,
  moved: ReadonlyMap<string, string> = new Map(),
): ReadonlyMap<string, Box> {
  const prior = new Map(
    before.boxes.filter(({ name }) => !moved.has(name)).map((top) => [top.name, top]),
  );
  for (const top of before.boxes) {
    const to = moved.get(top.name);
    if (to !== undefined && !to.includes(".")) {
      prior.set(to, top);
    }
  }
  return prior;
}

/** How large a page is: as it's written, and as one sees it. */
interface PageSize extends Shown {
  readonly written: number;
}
const NO_PAGE: PageSize = { boxes: 0, deep: 0, written: 0 };
const ALONG = "with all that its parts repeat";
/** Why a page can't be so large, if it can't. One that was too large before may stay, but not grow. */
function wrongPage(name: string, now: PageSize, was: PageSize): string | undefined {
  if (now.written > Math.max(MAX_PAGE_BOXES, was.written)) {
    return `${name} has 2,000 boxes, and that's as many as a page can hold`;
  }
  if (now.boxes > Math.max(MAX_SHOWN_BOXES, was.boxes)) {
    return `${name} would show more than 10,000 boxes, ${ALONG}`;
  }
  return now.deep > Math.max(DEEPEST, was.deep)
    ? `${name} would be more than ${DEEPEST} levels deep, ${ALONG}`
    : undefined;
}

/**
 * Refuses a change only when a page grows past 2,000 boxes, or past 10,000 with its parts written out, or when the whole board
 * grows past 500,000 letters or 100,000 boxes. Taking things away is always allowed.
 */
export function wrongTreeSize(
  before: Tree,
  after: Tree,
  moved?: ReadonlyMap<string, string>,
): string | undefined {
  if (after === before) {
    return undefined;
  }
  const [shownNow, shownBefore] = [counterOf(after), counterOf(before)];
  const sizeOf = (page: Box, shown: (box: Box) => Shown): PageSize => ({
    ...shown(page),
    written: statsOf(page).boxes,
  });
  let pages: ReadonlyMap<string, Box> | undefined;
  let all = 0;
  for (const top of after.boxes) {
    const now = sizeOf(top, shownNow);
    all += now.boxes;
    if (wrongPage(top.name, now, NO_PAGE) !== undefined) {
      pages ??= priorPagesOf(before, moved);
      const old = pages.get(top.name);
      const why = wrongPage(top.name, now, old ? sizeOf(old, shownBefore) : NO_PAGE);
      if (why !== undefined) {
        return why;
      }
    }
  }
  const afterLetters = countBoardLetters(after);
  if (afterLetters > MAX_BOARD_LETTERS && afterLetters > countBoardLetters(before)) {
    return FULL;
  }
  const isFuller = (): boolean =>
    all > before.boxes.reduce((sum, top) => sum + shownBefore(top).boxes, 0);
  return all > MAX_BOARD_SHOWN && isFuller()
    ? `This board would show more than 100,000 boxes, ${ALONG}`
    : undefined;
}

export function refusedAnswer(tree: Tree, wrong: readonly WrongLine[]): Answer {
  return {
    tree,
    did: [],
    same: countTreeBoxes(tree),
    moved: new Map(),
    wrong,
  };
}
