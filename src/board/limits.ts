// Remembers how many boxes and letters each untouched subtree holds (`WeakMap`), so checking a
// page's 2,000-box cap and a board's 500,000-letter cap costs only the spine of what changed.
import type { ChangedTree } from "#bones/change";
import type { WrongLine } from "#bones/text";
import type { Arrow, Box, Tree } from "#bones/tree";

export const MAX_PAGE_BOXES = 2_000;
export const MAX_BOARD_LETTERS = 500_000;

interface BoxStats {
  readonly boxes: number;
  readonly letters: number;
}

const byBox = new WeakMap<Box, BoxStats>();
const byArrows = new WeakMap<readonly Arrow[], number>();

function statsOf(box: Box): BoxStats {
  const hit = byBox.get(box);
  if (hit) {
    return hit;
  }
  let boxes = 1;
  let letters = box.name.length + (box.words?.length ?? 0);
  for (const kid of box.inside ?? []) {
    const sub = statsOf(kid);
    boxes += sub.boxes;
    letters += sub.letters;
  }
  const next = { boxes, letters };
  byBox.set(box, next);
  return next;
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

function priorPageBoxesOf(
  before: Tree,
  moved: ReadonlyMap<string, string> | undefined,
): Map<string, number> {
  const prior = new Map<string, number>();
  for (const top of before.boxes) {
    if (!moved?.has(top.name)) {
      prior.set(top.name, statsOf(top).boxes);
    }
  }
  for (const top of before.boxes) {
    const to = moved?.get(top.name);
    if (to !== undefined && !to.includes(".")) {
      prior.set(to, statsOf(top).boxes);
    }
  }
  return prior;
}

/**
 * Refuses a drawing change only when a page grows past 2,000 boxes (or was already over and gets
 * bigger) or the whole board grows past 500,000 letters. Taking things away is always allowed.
 */
export function wrongTreeSize(
  before: Tree,
  after: Tree,
  moved?: ReadonlyMap<string, string>,
): string | undefined {
  if (after === before) {
    return undefined;
  }
  let priorPages: Map<string, number> | undefined;
  for (const top of after.boxes) {
    const count = statsOf(top).boxes;
    if (count > MAX_PAGE_BOXES && !before.boxes.includes(top)) {
      priorPages ??= priorPageBoxesOf(before, moved);
      if (count > (priorPages.get(top.name) ?? 0)) {
        return `${top.name} has 2,000 boxes, and that's as many as a page can hold`;
      }
    }
  }
  const afterLetters = countBoardLetters(after);
  if (afterLetters > MAX_BOARD_LETTERS && afterLetters > countBoardLetters(before)) {
    return "This board has 500,000 letters, and that's as many as a board can hold";
  }
  return undefined;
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
