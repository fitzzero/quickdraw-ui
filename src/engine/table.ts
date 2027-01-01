// What a table is made of: its rows, which of their boxes stand in one column, and what scrolls below its head. All of that
// follows from the drawing, so it's worked out once for a page. How wide a column gets, columns.ts says.
import { isPicture } from "#bones/place";
import { insideAs, type Shown } from "#bones/shown-as";
import { type Box, type Facts, hasOwnSize, statesOf, type Tree } from "#bones/tree";
import type { Around } from "#engine/around";
import type { Draft } from "#engine/grow";
import { hasBar } from "#engine/laying";
import { NO_SIZE, NOTHING } from "#engine/looks";
import { isList, type Node } from "#engine/nodes";
import { type Book, type Cell, isRowList } from "#engine/page";
import type { Full } from "#skin/skin";

/** What all rows of a table have in common. */
export interface Table {
  /** So far it is from the edge of what is in the table to its first column, and from the last one to the other edge. */
  readonly before: number;
  readonly after: number;
  /** So much room is between two columns. */
  readonly gap: number;
  /** For so many scroll bars its columns leave room: for one, or for none where nothing scrolls. */
  readonly bars: number;
  /** Its rows, in the order of the drawing. All rows of a list are one of them. */
  readonly rows: readonly Row[];
}
export interface Row {
  /** Its number in the list of the table. For the rows of a list, that's the number of the list. */
  readonly at: number;
  readonly isHead: boolean;
  /** What each of its boxes is, in their order. */
  readonly cells: readonly Cell[];
}
/** What a row of a table knows about that. */
export interface Lined {
  /** It says what the columns are, and how wide. */
  readonly isHead: boolean;
  /** The same as in the table, but from its own edges. They are where the boxes around it leave room for it. */
  readonly before: number;
  readonly after: number;
  readonly bars: number;
  /** The room before its first column, step by step: at each of them, another box of the table begins. */
  readonly steps: readonly number[];
}
/** Where a box stands in such a row. */
export interface Column {
  /** So many columns stand before it, without those of a list. */
  readonly nth: number;
  /** The lists before it, by the number of their box. Every row of a list has a column of its own. */
  readonly lists: readonly number[];
  /** Another box of its row stands in the same column, in another state. */
  readonly isShared: boolean;
  /** The drawing says that it takes the rest. In a table, its column does. */
  readonly isRest: boolean;
  /** It stands in the head, so it says what is in its column. */
  readonly isHead: boolean;
  /** So wide it says its column is. It has a side of that, and is only as wide as what is in it, as the boxes below it are. */
  readonly wide?: number;
}
/** Until all of its boxes are known. */
export const NO_ROWS: Table = { before: 0, after: 0, gap: 0, bars: 0, rows: [] };
export const NOT_LINED: Lined = { isHead: false, before: 0, after: 0, bars: 0, steps: [] };

// --- which boxes these are

/** Whether a box is a table. An empty one is a box like any other. */
const isTable = ({ whole: { table, kind }, inside }: Node): boolean =>
  table === true && kind === undefined && inside.length > 0;
type Role = "row" | "between" | undefined;
/** What a box is that stands in a table, or in such a box between that and its rows. */
export function roleIn(tree: Tree, node: Node, { isAmong }: Pick<Around, "isAmong">): Role {
  if (isAmong === "rows") {
    return isRow(tree, node) ? "row" : isBetween(tree, node) ? "between" : undefined;
  }
  return undefined;
}
/** All that a box knows about the table that it is, or that it stands in. */
export const inTable = (
  node: Node,
  { isAmong, isInRow }: Around,
  role: Role,
  holds: boolean,
  { wide }: Full,
): Pick<Cell, "box" | "column" | "table" | "lined" | "isBetween" | "gives"> => {
  const { whole: box } = node;
  const isUnder = box.over === undefined;
  // It stands beside others in one box of a row, and nothing says how wide it is.
  const isBeside = isAmong === "words" && isInRow && isUnder && box.wide === undefined;
  return {
    ...(isAmong === "cells" && isUnder ? inColumn(box) : { box }),
    table: isTable(node) ? NO_ROWS : undefined,
    lined: role === "row" ? NOT_LINED : undefined,
    isBetween: role === "between" ? true : undefined,
    gives: isBeside ? box.rest === true || (wide === 0 && (holds || hasLines(box))) : undefined,
  };
};
/** In a row of a table, no box takes the rest itself. Its column does. */
const inColumn = ({ rest, ...box }: Box): Pick<Cell, "box" | "column"> => ({
  box,
  column: { ...START_OF_ROW, isRest: rest === true },
});
/** Whether its words can go on in a new line. Those of a button always stay in one, and a picture has none. */
const hasLines = ({ kind }: Box): boolean =>
  kind !== undefined && kind !== "button" && !isPicture(kind);

/** A row only puts others beside each other. When it says something, it's a thing of its own, and so is one that scrolls. */
function isRow(tree: Tree, one: Shown): boolean {
  const { kind, row, scrolls, over } = one.whole;
  const isPlain = kind === undefined && scrolls === undefined && over === undefined;
  return isPlain && row === true && kidsIn(tree, one).length > 0;
}
/** Rows can stand in a column that puts them in order, or is only there in a state, however deep. */
function isBetween(tree: Tree, one: Shown): boolean {
  const { kind, row, over, table, placed } = one.whole;
  const isPlain = kind === undefined && over === undefined && !placed;
  return isPlain && !row && !table && kidsIn(tree, one).some((kid) => hasRows(tree, kid));
}
const hasRows = (tree: Tree, one: Shown): boolean => isRow(tree, one) || isBetween(tree, one);
/** Whether one of these rows is one of many. */
const hasMany = (tree: Tree, one: Shown): boolean =>
  one.whole.many === true ||
  (!isRow(tree, one) && kidsIn(tree, one).some((kid) => hasRows(tree, kid) && hasMany(tree, kid)));
/** Whether the first of these rows is a head. */
function hasHead(tree: Tree, one: Shown): boolean {
  const first = isRow(tree, one) ? undefined : kidsIn(tree, one).find((kid) => hasRows(tree, kid));
  return one.whole.many !== true && (first === undefined || hasHead(tree, first));
}
/** What stands in one of these, and not on top of it. Whatever one never sees there is none of them. */
const kidsIn = (tree: Tree, { box, as }: Shown): readonly Shown[] =>
  insideAs(tree, box, as).all.filter((kid) => kid.whole.over === undefined);
/**
 * Whether one box is there instead of another: each in a state that the other one isn't for. Code can still say that both
 * states hold. Then both are there.
 */
function isInstead(one: Box, other: Box): boolean {
  const [own, others] = [statesOf(one), statesOf(other)];
  return (
    own.some((state) => !others.includes(state)) && others.some((state) => !own.includes(state))
  );
}

// --- what scrolls below the head

/** Whether that scrolls, and how. With other letters it can be another way, and still all boxes are the same ones. */
export interface Below {
  readonly isScroller: boolean;
  /** What the drawing says. Without it, the box scrolls as a whole, such as one on top of something. */
  readonly scrolls: Facts["scrolls"];
  readonly shrinks: boolean;
}
/**
 * Puts all that stands behind the head of a table into a box of its own, which no drawing has. When the table scrolls, only that
 * goes down. So the head stays where it is, and one sees nothing of a row that is behind it. When the rows stand in other boxes,
 * together with their head, each of those gets such a box.
 */
export function divide(tree: Tree, node: Node, how: Below): void {
  const { inside } = node;
  const at = inside.findIndex((one) => hasRows(tree, one));
  const first = inside[at];
  if (first && !isList(first) && !isRow(tree, first)) {
    const others = inside.slice(at + 1).filter((one) => hasRows(tree, one));
    const isAlone = others.every((one) => isInstead(one.whole, first.whole));
    if (hasHead(tree, first) && (isAlone || hasMany(tree, first))) {
      for (const one of [first, ...others].filter((kid) => !isList(kid) && !isRow(tree, kid))) {
        divideIn(tree, one, how);
      }
      return;
    }
  }
  const isHead = first !== undefined && !hasMany(tree, first);
  const below = inside.splice(isHead ? at + 1 : 0);
  if (below.length > 0) {
    // When the drawing gives all the room that is left to what the head stands in, nothing of it is for the rows.
    const isTaken = inside.some(({ whole: { rest } }) => rest === true);
    const box: Box = {
      ...{ name: "", ...(!isTaken && { rest: true }) },
      ...(how.scrolls && { scrolls: how.scrolls }),
    };
    inside.push({
      ...{ box, whole: box, needed: undefined, scope: node.scope, within: node, inside: below },
      ...{ over: [], beside: [], at: -1, below: how },
      ...{ as: [], always: undefined, isWrong: false, isThere: true },
    });
  }
}

/** The same in a box that stands in a table. When the table scrolls, it takes all the room there. It can also do so itself. */
function divideIn(tree: Tree, node: Node, how: Below): void {
  const { scrolls, ...box } = node.whole;
  const isOpen = how.isScroller && box.high === undefined;
  node.whole = isOpen ? { ...box, rest: true } : box;
  divide(tree, node, scrolls ? { isScroller: true, scrolls, shrinks: true } : how);
}

/** A table only scrolls to the side itself. What does so down is the box below its head. */
export function goAcross({ tree, hasCode }: Book, node: Node, cell: Draft): void {
  if (hasCode) {
    const { scrolls, ...box } = cell.box;
    divide(tree, node, { isScroller: cell.scrolls, scrolls, shrinks: cell.shrinks });
    [cell.box, cell.shrinks] = [box, false];
  }
  cell.scrolls = true;
}
/** What stands below the head of a table shows nothing itself. So one sees the table behind it. */
export function belowOf(
  node: Node,
  id: number,
  at: number,
  { place, isInUsed }: Around,
  { at: up, look }: Cell,
): Draft {
  const { padX, padY, gap, edge } = look;
  const { isScroller: scrolls = false, shrinks = false } = node.below ?? {};
  // Nobody can choose it either, and it's never off.
  const none = { fill: 0, edge: 0, ink: look.ink };
  const bare = {
    ...{ ...look, ...NOTHING, states: undefined, reach: 0, thick: 0, gap },
    ...{ on: none, off: none },
  };
  return {
    ...{ id, at, end: at + 1, up, within: up, box: node.whole },
    ...{ along: 1, holds: true, isBare: true, holdsUsed: false, carries: false, isShared: false },
    ...{ isDialog: false, scrolls, shrinks, isBetween: true, isInUsed },
    ...{ size: NO_SIZE, sits: ["fill", "fill"], place, scope: node.scope },
    // Its scroll bar has the color of the edge around it.
    ...(scrolls
      ? { look: { ...bare, padX, padY: gap, edge }, isBelow: true, foot: padY - gap }
      : { look: bare }),
  };
}

// --- which of them stand in one column

/** Until its row knows all of its boxes. */
export const START_OF_ROW: Column = {
  ...{ nth: 0, lists: [], isShared: false, isRest: false, isHead: false },
};
/**
 * Says of each box in a row in which column it stands. A box that is there instead of another one stands in the same column.
 * So the boxes behind them do as well, whichever of them is there.
 */
export function numberColumns(kids: readonly Draft[]): void {
  const slots: Draft[][] = [];
  for (const kid of kids) {
    let at = slots.length;
    while (
      at > 0 &&
      !isRowList(kid) &&
      slots[at - 1]?.every((one) => !isRowList(one) && isInstead(one.box, kid.box))
    ) {
      at -= 1;
    }
    slots[at] = [...(slots[at] ?? []), kid];
  }
  for (const [at, own] of slots.entries()) {
    const lists = slots.slice(0, at).flatMap(([one]) => (one && isRowList(one) ? [one.id] : []));
    const place = { nth: at - lists.length, lists, isShared: own.length > 1 };
    for (const kid of own) {
      kid.column = { ...START_OF_ROW, ...kid.column, ...place };
    }
  }
}

/** A box in a table that isn't in one of its rows. */
export interface Stood {
  readonly cell: Draft;
  /** What it stands in: the table, or a box between the two. */
  readonly around: Cell;
  /** When there are many of it: the box that stands for all of them. */
  readonly of: Cell | undefined;
  /** The list that it's in. */
  readonly cells: readonly Cell[];
  /** Its number in the list of the table, or that of the list in there that it's in. */
  readonly at: number;
  /** So far it's from the edges of what is in the table, and so many scroll bars stand there as well. */
  readonly left: number;
  readonly right: number;
  readonly bars: number;
  /** Nothing with rows in it is ever there before it. */
  readonly isFirst: boolean;
  readonly isMany: boolean;
}
type From = Omit<Stood, "cell" | "cells" | "around" | "of">;
const START: From = { at: -1, left: 0, right: 0, bars: 0, isFirst: true, isMany: false };
/** All of these, from the outside in. Says whether there is a row among them. */
export function* standingIn(
  cells: readonly Cell[],
  around: Cell,
  from = START,
): Generator<Stood, boolean> {
  const before: Cell[] = [];
  for (const kid of kidsOf(cells, around)) {
    const isFirst = from.isFirst && before.every((one) => isInstead(one.box, kid.box));
    const { rows, box } = kid;
    // In the rows of a list, that list counts. Nobody outside of it knows any number in there. On a board, one of many is a box like
    // any other, and still no head.
    const own = {
      ...{ ...from, at: from.isMany ? from.at : kid.at, isFirst },
      isMany: from.isMany || box.many === true,
    };
    const hasRow = yield* rows && isRowList(kid)
      ? visit({
          ...own,
          cells: rows.cells,
          cell: rows.cells[0] as Draft,
          around,
          of: kid,
          isMany: true,
        })
      : visit({ ...own, cells, cell: kid as Draft, around, of: undefined });
    if (hasRow) {
      before.push(kid);
    }
  }
  return before.length > 0;
}
function* visit(one: Stood): Generator<Stood, boolean> {
  yield one;
  const { cell, cells, around: _around, of: _of, ...from } = one;
  if (!cell.isBetween) {
    return cell.lined !== undefined;
  }
  // What scrolls below the head covers the padding around it, and has the same itself.
  const by = cell.isBelow ? 0 : cell.look.padX;
  const [left, right] = [from.left + by, from.right + by];
  const bars = from.bars + (hasBar(cell) ? 1 : 0);
  return yield* standingIn(cells, cell, { ...from, left, right, bars });
}
/** What stands in a box, and not on top of it. */
function* kidsOf(cells: readonly Cell[], around: Cell): Generator<Cell> {
  for (let at = around.at + 1; at < around.end; at = cells[at]?.end ?? around.end) {
    const kid = cells[at] as Cell;
    if (kid.box.over === undefined) {
      yield kid;
    }
  }
}
/**
 * In the head, a width is that of the column. So what stands at a side there hasn't got it itself, or it would fill all of it.
 * Only what has nothing in it would be gone without.
 */
function giveWidth(cell: Draft, column: Column): void {
  const [wide, high] = cell.size;
  if (wide >= 0 && cell.sits[0] !== "fill" && (cell.holds || hasOwnSize(cell.box.kind))) {
    [cell.column, cell.size] = [{ ...column, wide }, [-1, high]];
  }
}

/** All places at which boxes begin, from the outside in. */
export const edgesOf = (...places: readonly number[]): readonly number[] =>
  [...new Set([0, ...places])].sort((one, other) => one - other);
/** Tells a table what its rows have in common, and each of them how it stands in there. By now, all of its boxes are known. */
export function lineTable(cells: readonly Cell[], table: Draft): void {
  const boxes = [...standingIn(cells, table)];
  const all = boxes.filter(({ cell }) => cell.lined);
  const mostOf = (sizeOf: (one: Stood) => number): number =>
    all.reduce((most, one) => Math.max(most, sizeOf(one)), 0);
  const [before, after] = [
    mostOf(({ cell, left }) => left + cell.look.padX),
    mostOf(({ cell, right }) => right + cell.look.padX),
  ];
  const [bars, gap] = [mostOf((one) => one.bars), mostOf(({ cell }) => cell.look.gap)];
  const edges = edgesOf(before, ...boxes.map(({ left }) => left));
  for (const { cell, left, right, isFirst, isMany, ...one } of all) {
    const own = edges.slice(edges.indexOf(left));
    cell.lined = {
      isHead: isFirst && !isMany,
      ...{ before: before - left, after: after - right, bars: bars - one.bars },
      steps: own.slice(1).map((edge, k) => edge - (own[k] ?? 0)),
    };
  }
  const rows = all.map(({ cell, at, cells: own }): Row => {
    const isHead = cell.lined?.isHead === true;
    const kids = [...kidsOf(own, cell)];
    // In a list, that goes for each of its rows.
    for (const kid of kids.flatMap((one) => [
      one,
      ...(isRowList(one) ? (one.rows?.cells.slice(0, 1) ?? []) : []),
    ]) as Draft[]) {
      kid.column = { ...START_OF_ROW, ...kid.column, isHead };
      if (isHead) {
        giveWidth(kid, kid.column);
      }
    }
    return { at, isHead, cells: kids };
  });
  table.table = { before, after, gap, bars, rows };
}
