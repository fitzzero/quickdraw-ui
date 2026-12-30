// A box in a row of a table. How wide it is, its column says, and that follows from the head. So whoever makes it wider changes
// the head, whichever row they have in their hand, and all rows go along.
import { entryAt } from "#bones/address";
import { whyNoRest } from "#bones/resolve";
import type { Box, Facts } from "#bones/tree";
import type { Draft } from "#board/draft";
import { hasNoEnd } from "#board/home";
import { cellAt, hasContent, type Laid, pathOf, rectOf, tableOf } from "#board/lay";
import type { Rect } from "#board/rect";
import { type Columns, type Says, saysOf, startOf, tellersIn, widthBy } from "#engine/columns";
import type { Cell } from "#engine/page";

/** The column that a box stands in, as one sees it now. */
export interface Stood {
  /** Where it is on the page, as high as the box. */
  readonly rect: Rect;
  /** A number or the rest. When nobody says anything about it, it's as wide as the widest thing in it. */
  readonly says: Says;
  /** The box that says so, as it's written. Without a head it's the first one that says something, or else this one can. */
  readonly teller: { readonly path: string; readonly box: Box };
  readonly isTeller: boolean;
  /**
   * Whether it could be as wide as the widest thing in it. Something in there has to be large by itself, or nothing would be left
   * of it. And without a head, no other row may say how wide it is.
   */
  readonly canFollow: boolean;
  /** Whether it can take the rest. */
  readonly canRest: boolean;
  /** So wide it would be then. Nothing comes back when it can't, or when no room is left. */
  readonly room: number | undefined;
}

/**
 * Nothing comes back for a box in no table, and for one with a width of its own: that one only stands in its column. Neither
 * does when the head is a part used again, because nobody changes that from here.
 */
export function columnOf(laid: Laid, cell: Cell): Stood | undefined {
  const { tree, page, part } = laid;
  const table = tableOf(page, cell);
  const columns = table && part.columns?.get(table.at);
  if (!table || !columns) {
    return undefined;
  }
  const { counts } = columns;
  const nth = startOf(cell, counts);
  const teller = tellersIn(part, table, counts)[nth] ?? cell;
  const path = pathOf(page, teller.at);
  const box = entryAt(tree, path)?.box;
  if (!box || (teller !== cell && cell.size[0] >= 0)) {
    return undefined;
  }
  const row = cellAt(page, cell.up);
  const { rect, free } = placeIn(rectOf(part, cell.at), rectOf(part, row.at), row, columns, nth);
  const all = saysOf(part, table, counts);
  const canRest = !hasNoEnd(laid, row, 0) && canTake(box);
  const cells = table.table.rows
    .flatMap((one) => (part.isThere[one.at] ? one.cells : []))
    .filter((one) => part.isThere[one.at] && startOf(one, counts) === nth);
  return {
    ...{ rect, says: all[nth], teller: { path, box }, isTeller: teller === cell },
    ...{ canRest, room: canRest ? roomFor(all, nth, rect.wide, free) : undefined },
    canFollow: canFollow(cells, teller),
  };
}
function roomFor(
  all: readonly Says[],
  nth: number,
  wide: number,
  free: number,
): number | undefined {
  if (all.some((one, k) => one === "rest" && k !== nth)) {
    return undefined;
  }
  // The others have all that they want as long as some of it is free.
  return all[nth] === "rest" ? wide : free > 1 ? wide + free : undefined;
}
/** Whether where a box stands leaves it the word for the rest. */
const canTake = ({ at }: Box): boolean =>
  whyNoRest({ name: "", ...(at && { at }) }, { name: "", row: true }) === undefined;
/** Where one of the columns is in this row, and how much room is left behind the last one. */
function placeIn(
  own: Rect,
  around: Rect,
  { lined }: Cell,
  { wide, left }: Columns,
  nth: number,
): { readonly rect: Rect; readonly free: number } {
  const { before = 0, after = 0 } = lined ?? {};
  const all = (left.at(-1) ?? 0) + (wide.at(-1) ?? 0);
  return {
    rect: { ...own, x: around.x + before + (left[nth] ?? 0), wide: wide[nth] ?? 0 },
    free: around.wide - before - after - all,
  };
}
/** `cells` are all of those in it. */
function canFollow(cells: readonly Cell[], teller: Cell): boolean {
  const others = cells.filter((one) => one !== teller);
  const isWide = cells.some(hasContent) || others.some(({ size: [wide] }) => wide >= 0);
  return (
    isWide &&
    (teller.column?.isHead === true ||
      others.every((one) => widthBy(one) < 0 && !one.column?.isRest))
  );
}
/** What makes it so wide, from now on. Without a word, that's the widest thing in it. */
export function tellWidth(draft: Draft, { teller: { path, box } }: Stood, to: Says): void {
  const facts: Facts = to === "rest" ? { rest: true } : to === undefined ? {} : { wide: to };
  const others = (["wide", "rest"] as const).filter((fact) => box[fact] !== undefined);
  draft.set(
    path,
    facts,
    others.filter((fact) => facts[fact] === undefined),
  );
}
/** Where the edges are that a hand pulls: those of a box, or across those of its column. */
export function edgesOf(laid: Laid, at: number): Rect {
  const cell = laid.page.cells[at];
  return (cell && columnOf(laid, cell)?.rect) ?? rectOf(laid.part, at);
}
