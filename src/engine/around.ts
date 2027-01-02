// What a box gets from those around it, and whether it scrolls as a whole because of them.
import { type Box, isUsed, statesOf } from "#bones/tree";
import { isLarge } from "#engine/grow";
import { isList, type Node } from "#engine/nodes";
import type { Cell } from "#engine/page";
import { seenOf } from "#skin/mix";
import type { Seen, Skin } from "#skin/skin";

export interface Around {
  readonly depth: number;
  readonly place: number;
  readonly isInOver: boolean;
  readonly isInLow: boolean;
  readonly isShared: boolean;
  /** Its width comes from outside as well, and doesn't follow from what is in it. */
  readonly isWide: boolean;
  /** The boxes around it go from left to right. */
  readonly isInRow: boolean;
  /** Whatever gets wider in the box around it takes that room from others, which stand beside that box in a row. */
  readonly isTaking: boolean;
  /** Letters are larger than the drawing knows, and it stands beside something that scrolls. So their row never gets higher. */
  readonly isHeld: boolean;
  /** The column around it scrolls as a whole, or stands in one that does. So what scrolls in there keeps some room. */
  readonly isKept: boolean;
  /** It stands in a button or a link, and that's one thing. So nobody can use anything in there by itself. */
  readonly isInUsed: boolean;
  /**
   * The button, the link or the row on which one sees its words, as a number in the same list. When that is on or off, they have
   * its ink.
   */
  readonly inkFrom?: number | undefined;
  /**
   * The box around it is a table, or stands in one and has rows of it inside. Or it's such a row. Or it stands in one of those
   * itself, however deep.
   */
  readonly isAmong: "rows" | "cells" | "words" | undefined;
}
/** Nothing is around a page. */
export const OUTSIDE: Around = {
  ...{ depth: 0, place: 0, isWide: true, isHeld: false, isKept: false, isAmong: undefined },
  ...{ isInOver: false, isInLow: false, isShared: false, isInRow: false, isTaking: false },
  isInUsed: false,
};
/** A row lower than this has room for two lines of text, but not for names and wide margins. */
const LOW = 100;
const isLow = ({ along, size: [, high], box }: Cell): boolean =>
  along === 0 && high >= 0 && (box.high ?? 0) < LOW;

/** Whether a box has an ink for all words on it while it's on or off: a button, a link, or a row that somebody can choose. */
const givesInk = ({ box: { kind, many }, at }: Cell): boolean =>
  kind === "button" || kind === "link" || (many === true && at === 0);
/** Whether its element needs an ink: for words of its own, or for those that take theirs from it. */
export const hasInk = (cell: Cell): boolean => !cell.holds || givesInk(cell);
/** Whether one sees more of its own fill than of what lies below. Then its words needn't care what that looks like. */
const covers = ({ fill }: Cell["look"]): boolean => seenOf(fill) >= 128;
/**
 * From which box the words in this one get their ink while that is on or off. What a skin says about the ink of a single box is
 * always stronger.
 */
export function inkFor(
  { boxes = {} }: Skin,
  { box: { kind }, holds, addresses }: Pick<Seen, "box" | "holds" | "addresses">,
  look: Cell["look"],
  { inkFrom }: Around,
): number | undefined {
  const isWritten = !holds && (kind === "text" || kind === "title");
  const hasOwn = covers(look) || addresses.some((one) => boxes[one]?.ink !== undefined);
  return isWritten && !hasOwn ? inkFrom : undefined;
}

const inkIn = (cell: Cell, inkFrom: number | undefined): number | undefined =>
  givesInk(cell) ? cell.at : covers(cell.look) ? undefined : inkFrom;

/** What the boxes in this one get from it. */
export const aroundIn = (
  cell: Cell,
  { depth, isInOver, isInLow, isWide, isInUsed, inkFrom, ...around }: Around,
): Around => ({
  ...around,
  isInUsed: isInUsed || isUsed(cell.box.kind),
  inkFrom: inkIn(cell, inkFrom),
  depth: depth + (cell.isBare ? 0 : 1),
  isInOver: isInOver || cell.box.over !== undefined,
  isInLow: (isInLow || isLow(cell)) && !cell.box.scrolls,
  isShared: false,
  isWide,
  isInRow: cell.along === 0,
  // A row of a table gets as wide as its columns need, and takes nothing from any box.
  isTaking:
    cell.lined === undefined &&
    (cell.along === 0 || (takesByItself(cell, around) && around.isTaking)),
  isAmong:
    cell.table || cell.isBetween
      ? "rows"
      : cell.lined
        ? "cells"
        : around.isAmong && around.isAmong !== "rows"
          ? "words"
          : undefined,
});
/** Whether a box is as wide as what is in it, and not as wide as somebody has drawn it, or as others leave room for. */
const takesByItself = ({ size, box }: Cell, { isInRow }: Pick<Around, "isInRow">): boolean =>
  size[0] < 0 && !(isInRow && box.rest === true);
/**
 * Whether a box gets no higher than its room, because another one beside it scrolls. In a row, that goes for all of them. In a
 * column that doesn't scroll as a whole, it does for one that is only there in a state: in that one, nothing else may scroll.
 * Only larger letters have to know.
 */
export function holdsIn(skin: Skin, node: Node, isKept: boolean, kid: Node): boolean {
  if (!isLarge(skin) || node.whole.row) {
    return isLarge(skin) && hasDownScroller(node);
  }
  const isInstead = !isKept && statesOf(kid.whole).length > 0 && !scrollsDown(kid);
  return isInstead && hasDownScroller(node);
}

/** Whether what scrolls in this column keeps some room, because the column scrolls as a whole, or one around it does. */
export const isKeeping = (
  skin: Skin,
  { along, box, scrolls, table }: Cell,
  { isKept }: Around,
): boolean =>
  isLarge(skin) &&
  (along === 1 || box.wraps === true) &&
  box.scrolls === undefined &&
  ((scrolls && !table) || isKept);

/**
 * Whether a box scrolls, and whether it gets lower when there's too little room. Without a box in it that scrolls, an overlay
 * does so as a whole when the window gets too small. With larger letters than the drawing knows, so does a page, and a part of
 * it beside another one that scrolls. There, it also does when a list in it scrolls: what stands above that could take all of
 * the room.
 */
export function movesOf(
  skin: Skin,
  node: Node,
  { isHeld }: Around,
  { up, sits }: Pick<Cell, "up" | "sits">,
): Pick<Cell, "scrolls" | "shrinks"> {
  const { whole, inside, over } = node;
  const [isOver, isOwn] = [
    whole.over !== undefined,
    whole.scrolls !== undefined && inside.length + over.length > 0,
  ];
  const isWhole = up < 0 ? whole.kind === "screen" && isLarge(skin) : isOver || isHeld;
  const canScrollWhole = !isOwn && isWhole && !isList(node) && inside.length > 0;
  const scrolls =
    isOwn ||
    (canScrollWhole &&
      (isLarge(skin) ? keepsAll(node, isOver && sits[1] !== "fill") : !hasDownScroller(node)));
  return { scrolls, shrinks: (isOwn && goesDown(whole)) || (isHeld && scrolls) };
}
const goesDown = (box: Pick<Box, "row" | "wraps">): boolean => !box.row || box.wraps === true;
const isDownScroller = ({ whole, inside, over }: Node): boolean =>
  whole.scrolls !== undefined && goesDown(whole) && inside.length + over.length > 0;

type MoveMemo = [
  epoch: number,
  whole: Box,
  count: number,
  last: Node | undefined,
  scrollsDown: boolean | undefined,
  hasDown: boolean | undefined,
  keepsTight: boolean | undefined,
  keepsLoose: boolean | undefined,
];
let movesEpoch = 0;
const moveMemos = new WeakMap<Node, MoveMemo>();
/** Invalidates cached scroller checks after a table mutates node trees in place. */
export function resetAround(): void {
  movesEpoch += 1;
}
function memoOf(node: Node): MoveMemo {
  const count = node.inside.length;
  const last = node.inside[count - 1];
  const prior = moveMemos.get(node);
  if (
    prior &&
    prior[0] === movesEpoch &&
    prior[1] === node.whole &&
    prior[2] === count &&
    prior[3] === last
  ) {
    return prior;
  }
  const fresh: MoveMemo = [
    movesEpoch,
    node.whole,
    count,
    last,
    undefined,
    undefined,
    undefined,
    undefined,
  ];
  moveMemos.set(node, fresh);
  return fresh;
}
/** Whether a box inside of it already scrolls from top to bottom. */
function hasDownScroller(node: Node): boolean {
  const memo = memoOf(node);
  if (memo[5] !== undefined) {
    return memo[5];
  }
  for (const kid of node.inside) {
    if (scrollsDown(kid)) {
      return (memo[5] = true);
    }
  }
  return (memo[5] = false);
}
type ScrollFrame = [node: Node, memo: MoveMemo, at: number];
function scrollsDown(start: Node): boolean {
  const startMemo = memoOf(start);
  if (startMemo[4] !== undefined) {
    return startMemo[4];
  }
  if (isList(start)) {
    return (startMemo[4] = false);
  }
  if (isDownScroller(start)) {
    return (startMemo[4] = true);
  }
  const stack: ScrollFrame[] = [[start, startMemo, 0]];
  while (stack.length > 0) {
    const frame = stack[stack.length - 1] as ScrollFrame;
    if (frame[2] >= frame[0].inside.length) {
      frame[1][5] = frame[1][4] = false;
      stack.pop();
      continue;
    }
    const kid = frame[0].inside[frame[2]++] as Node;
    const kidMemo = memoOf(kid);
    const known = kidMemo[4] ?? (isList(kid) ? false : isDownScroller(kid) ? true : undefined);
    if (known !== undefined) {
      kidMemo[4] = known;
      if (known) {
        for (const [, m] of stack) {
          m[5] = m[4] = true;
        }
        return true;
      }
      continue;
    }
    stack.push([kid, kidMemo, 0]);
  }
  return false;
}
type KeepsFrame = [node: Node, memo: MoveMemo, slot: 6 | 7, at: number];
function failKeeps(stack: readonly KeepsFrame[]): false {
  for (const [, m, slot] of stack) {
    m[slot] = false;
  }
  return false;
}
function checkKeepsKid(stack: KeepsFrame[], [, , slot]: KeepsFrame, kid: Node): boolean {
  const { high, rest, row, wraps } = kid.whole;
  const hasRoom = high !== undefined || (rest === true && slot === 6);
  if (isDownScroller(kid) || (row === true && !wraps)) {
    return hasRoom ? true : failKeeps(stack);
  }
  const childSlot: 6 | 7 = row === true || !hasRoom ? 7 : 6;
  const kidMemo = memoOf(kid);
  const known = kidMemo[childSlot];
  if (known !== undefined) {
    return known ? true : failKeeps(stack);
  }
  if (!hasDownScroller(kid)) {
    return (kidMemo[childSlot] = true);
  }
  if (!goesDown(kid.whole)) {
    kidMemo[childSlot] = false;
    return failKeeps(stack);
  }
  stack.push([kid, kidMemo, childSlot, 0]);
  return true;
}
/**
 * Whether all that scrolls in this column can keep some room: it has a height of its own, or takes the rest. With `isLoose`, the
 * column is only as high as what is in it, so there is no rest.
 */
function keepsAll(start: Node, isLoose: boolean): boolean {
  const slot: 6 | 7 = isLoose ? 7 : 6;
  const startMemo = memoOf(start);
  if (startMemo[slot] !== undefined) {
    return startMemo[slot];
  }
  if (!hasDownScroller(start)) {
    return (startMemo[slot] = true);
  }
  if (!goesDown(start.whole)) {
    return (startMemo[slot] = false);
  }
  const stack: KeepsFrame[] = [[start, startMemo, slot, 0]];
  while (stack.length > 0) {
    const frame = stack[stack.length - 1] as KeepsFrame;
    if (frame[3] >= frame[0].inside.length) {
      frame[1][frame[2]] = true;
      stack.pop();
      continue;
    }
    const kid = frame[0].inside[frame[3]++] as Node;
    if (scrollsDown(kid) && !checkKeepsKid(stack, frame, kid)) {
      return false;
    }
  }
  return true;
}
