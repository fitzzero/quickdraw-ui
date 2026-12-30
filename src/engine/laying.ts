// A box while a page is laid out, and the small sums that all of that needs. Nothing of it stays when the page has its
// places.
import type { Sits, Way } from "#bones/place";
import type { Columns, Measured } from "#engine/columns";
import type { Part } from "#engine/given";
import type { Known } from "#engine/layout";
import { type Cell, type Cells, isHollow, isLifted } from "#engine/page";

/** A box that is there right now, with those in it. Rows are boxes like any other. */
export interface Node {
  readonly part: Part;
  readonly cell: Cell;
  /** The one it stands in, which for a row is its list. */
  readonly around: Cell | undefined;
  kids: readonly Node[];
  /** A row in which nothing has changed since the last time. Nobody has read the boxes in it yet. */
  last: Known | undefined;
  /** How high all rows of a long list are together. They aren't among the kids. */
  readonly total: number | undefined;
  /**
   * Where it goes along the way of the one around it. A box in the middle or at the end takes
   * everything behind it along, also while it isn't there. So nothing jumps when it comes.
   */
  readonly side: Sits;
  natural: number | undefined;
  wide: number;
  /** Its boxes line by line, in a row that wraps. */
  lines: readonly Line[];
  /** For a table: how wide it is inside, which can be more than one sees. And what stands in its columns, and those. */
  inner: number | undefined;
  measured: Measured | undefined;
  columns: Columns | undefined;
  needed: number;
  high: number;
}
/** Boxes beside each other, and where each of them goes. */
export interface Line {
  readonly kids: Node[];
  readonly sides: Sits[];
}
/** What nobody knows about a box before it's laid out. */
export const NEW = {
  ...{ last: undefined, natural: undefined, wide: 0, lines: [], needed: 0, high: 0 },
  ...{ inner: undefined, measured: undefined, columns: undefined },
} as const;

export const cellAt = ({ cells }: Cells, at: number): Cell => cells[at] as Cell;
export const within = (least: number, size: number, most: number): number =>
  Math.min(most, Math.max(least, size));
export const sum = (list: readonly number[]): number => list.reduce((all, one) => all + one, 0);
export const most = (list: readonly number[]): number =>
  list.reduce((all, one) => Math.max(all, one), 0);
/** Browsers count in 64ths of a pixel, and so does this. Then sums are the same to the last digit. */
export const fine = (size: number): number => Math.floor(size * 64 + 0.001) / 64;

export const padsOf = ({ look, foot = 0 }: Cell, way: Way): number =>
  way === 0 ? look.padX * 2 + look.lead + look.tail : look.padY * 2 + foot;
/** So far a box goes beyond its place, on both sides together. Only what scrolls below the head of a table does. */
export const beyond = (cell: Cell, way: Way): number => (cell.isBelow ? padsOf(cell, way) : 0);
/** Whether a scroll bar stands beside what is in a box: where the drawing says that it scrolls down. */
export const hasBar = ({ box, holds, along }: Cell): boolean =>
  box.scrolls !== undefined && holds && along === 1;
/** No box gets smaller than its padding, unless that stands one step further in. */
export const slimmest = (cell: Cell, way: Way): number => (isHollow(cell) ? 0 : padsOf(cell, way));
/** The size that the drawing gives it, but no less than its padding. */
export const givenSize = (cell: Cell, way: Way): number =>
  Math.max(cell.size[way], slimmest(cell, way));
export const gapsIn = ({ look }: Cell, list: readonly unknown[]): number =>
  look.gap * Math.max(0, list.length - 1);
export const gapsOf = ({ cell, kids }: Node): number => gapsIn(cell, kids);
export const isRest = ({ cell: { box } }: Node): boolean => box.rest === true;
export const takesRest = ({ cell, around }: Node, way: Way): boolean =>
  cell.box.rest === true && !isLifted(cell) && around?.along === way;
