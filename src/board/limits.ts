// Remembers how many boxes and letters each untouched subtree holds (`WeakMap`), so checking a page's caps and a board's
// costs only the spine of what changed, and the boxes that repeat a part.
import { DEEPEST, entryAt } from "#bones/address";
import type { ChangedTree } from "#bones/change";
import type { WrongLine } from "#bones/text";
import { type Arrow, asOf, type Box, saidStates, type Tree } from "#bones/tree";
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
const lettersOf = ({
  name,
  words = "",
  moreWords = [],
  over = "",
  same = "",
  near = [],
  ...box
}: Box): number => {
  const to = [over, same, box.for ?? "", ...near.map((one) => one.to)];
  return lengthOf([name, words, ...moreWords, ...to, ...saidStates(box), ...asOf(box)]);
};

const byBox = new WeakMap<Box, BoxStats>();
const byArrows = new WeakMap<readonly Arrow[], number>();

export function statsOf(box: Box): BoxStats {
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

export function arrowLettersOf(arrows: readonly Arrow[]): number {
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
 * How large a board is, in a few numbers: all its letters, all boxes that one sees, and those pages that are larger than any
 * page can get. A board has such a page from before there was a limit.
 */
export interface BoardSize {
  readonly letters: number;
  readonly shown: number;
  readonly large: ReadonlyMap<string, PageSize>;
}
export function sizeOf(tree: Tree, beside?: BesideNow): BoardSize {
  const count = counterOf(tree);
  const large = new Map<string, PageSize>();
  let shown = 0;
  for (const top of tree.boxes) {
    const page = { ...count(top), written: statsOf(top).boxes };
    shown += page.boxes;
    if (wrongPage(top.name, page, NO_PAGE) !== undefined) {
      large.set(top.name, page);
    }
  }
  const letters = countBoardLetters(tree) + (beside ? countBesideLetters(beside) : 0);
  return { letters, shown, large };
}
/** The same numbers once some pages have other names. */
export function followSize(size: BoardSize, moved: ReadonlyMap<string, string>): BoardSize {
  const all = [...size.large];
  return all.length === 0 || moved.size === 0
    ? size
    : {
        ...size,
        large: new Map([
          ...all.filter(([name]) => !moved.has(name)),
          ...all.map(([name, page]) => [moved.get(name) ?? name, page] as const),
        ]),
      };
}

/**
 * Why a board can't be as large as that, if it can't: a page has 2,000 boxes at most and shows 10,000 with its parts written
 * out, and a board has 500,000 letters and shows 100,000 boxes. But whatever it `had`, it may have, also when that was more.
 */
export function wrongSize(now: BoardSize, ...had: readonly BoardSize[]): string | undefined {
  for (const [name, page] of now.large) {
    const was = had.map(({ large }) => large.get(name) ?? NO_PAGE);
    const most = (of: keyof PageSize): number => Math.max(0, ...was.map((one) => one[of]));
    const before = { boxes: most("boxes"), deep: most("deep"), written: most("written") };
    const why = wrongPage(name, page, before);
    if (why !== undefined) {
      return why;
    }
  }
  if (now.letters > Math.max(MAX_BOARD_LETTERS, ...had.map(({ letters }) => letters))) {
    return "This board has 500,000 letters, and that's as many as a board can hold";
  }
  return now.shown > Math.max(MAX_BOARD_SHOWN, ...had.map(({ shown }) => shown))
    ? `This board would show more than 100,000 boxes, ${ALONG}`
    : undefined;
}
/** The same for a drawing before and after a change, with what stands beside it. Taking things away is always allowed. */
export function wrongGrowth(
  [before, was]: readonly [Tree, BesideNow?],
  [after, next]: readonly [Tree, BesideNow?],
  moved: ReadonlyMap<string, string> = new Map(),
): string | undefined {
  const now = sizeOf(after, next);
  return wrongSize(now) && wrongSize(now, followSize(sizeOf(before, was), moved));
}

export function refusedAnswer(tree: Tree, wrong: readonly WrongLine[]): ChangedTree {
  return {
    tree,
    did: [],
    same: countTreeBoxes(tree),
    moved: new Map(),
    wrong,
  };
}
