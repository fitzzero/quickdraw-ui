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
  return isInstead && node.inside.some((one) => one !== kid && scrollsDown(one));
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
  const isFree = isLarge(skin)
    ? keepsAll(node, isOver && sits[1] !== "fill")
    : !hasDownScroller(node);
  const scrolls = isOwn || (isWhole && !isList(node) && inside.length > 0 && isFree);
  return { scrolls, shrinks: (isOwn && goesDown(whole)) || (isHeld && scrolls) };
}
const goesDown = (box: Pick<Box, "row" | "wraps">): boolean => !box.row || box.wraps === true;
/** Whether a box inside of it already scrolls from top to bottom. */
const hasDownScroller = ({ inside }: Node): boolean => inside.some(scrollsDown);
const scrollsDown = (node: Node): boolean =>
  !isList(node) && (isDownScroller(node) || hasDownScroller(node));
const isDownScroller = ({ whole, inside, over }: Node): boolean =>
  whole.scrolls !== undefined && goesDown(whole) && inside.length + over.length > 0;
/**
 * Whether all that scrolls in this column can keep some room: it has a height of its own, or takes the rest. With `isLoose`, the
 * column is only as high as what is in it, so there is no rest.
 */
const keepsAll = ({ whole, inside }: Node, isLoose: boolean): boolean => {
  const scrolling = inside.filter(scrollsDown);
  const keeps = (kid: Node): boolean => {
    const { high, rest, row, wraps } = kid.whole;
    const hasRoom = high !== undefined || (rest === true && !isLoose);
    return isDownScroller(kid)
      ? hasRoom
      : row === true
        ? wraps
          ? keepsAll(kid, true)
          : hasRoom
        : keepsAll(kid, !hasRoom);
  };
  return scrolling.length === 0 || (goesDown(whole) && scrolling.every(keeps));
};
