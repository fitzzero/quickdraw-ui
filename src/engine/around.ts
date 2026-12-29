// What a box gets from those around it, and whether it scrolls as a whole because of them.
import { isLarge } from "#engine/grow";
import { isList, type Node } from "#engine/nodes";
import type { Cell } from "#engine/page";
import type { Skin } from "#skin/skin";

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
  /** Letters are larger than the drawing knows, and it stands beside something that scrolls. So their row never gets higher. */
  readonly isHeld: boolean;
}
/** Nothing is around a page. */
export const OUTSIDE: Around = {
  ...{ depth: 0, place: 0, isWide: true, isHeld: false },
  ...{ isInOver: false, isInLow: false, isShared: false, isInRow: false },
};
/** A row lower than this has room for two lines of text, but not for names and wide margins. */
const LOW = 100;
const isLow = ({ along, size: [, high], box }: Cell): boolean =>
  along === 0 && high >= 0 && (box.high ?? 0) < LOW;

/** What the boxes in this one get from it. */
export const aroundIn = (
  cell: Cell,
  { depth, isInOver, isInLow, isWide, ...around }: Around,
): Around => ({
  ...around,
  depth: depth + (cell.isBare ? 0 : 1),
  isInOver: isInOver || cell.box.over !== undefined,
  isInLow: (isInLow || isLow(cell)) && !cell.box.scrolls,
  isShared: false,
  isWide: isWide || cell.size[0] >= 0,
  isInRow: cell.along === 0,
});
/** Whether nothing in this row can make it higher, because one of its boxes scrolls. Only larger letters have to know. */
export const holdsAll = (skin: Skin, node: Node): boolean =>
  isLarge(skin) && node.whole.row === true && hasDownScroller(node);

/**
 * Without a box in it that scrolls, an overlay scrolls as a whole when the window gets too small. With larger letters than the
 * drawing knows, so does a page, and a part of it beside another one that scrolls. `isWhole` says that it's one of these.
 */
export const scrollsOf = (node: Node, holds: boolean, isWhole: boolean): boolean =>
  (node.whole.scrolls !== undefined && holds) ||
  (isWhole && !isList(node) && node.inside.length > 0 && !hasDownScroller(node));
/** Whether a box inside of it already scrolls from top to bottom. */
const hasDownScroller = ({ inside }: Node): boolean =>
  inside.some(
    (kid) =>
      !isList(kid) &&
      ((kid.whole.scrolls !== undefined &&
        !kid.whole.row &&
        kid.inside.length + kid.over.length > 0) ||
        hasDownScroller(kid)),
  );
