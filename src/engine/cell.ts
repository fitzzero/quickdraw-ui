// The boxes of a page. Most of them stand in the drawing. But a list is one box as well, however many rows it has. And in a table,
// all that stands behind the head is in one that can scroll alone.
import { hasIn, partOf } from "#bones/address";
import { isUndrawn } from "#bones/names";
import { isSmall, type Sits, sitsAt } from "#bones/place";
import { type Box, isUsed, type Tree } from "#bones/tree";
import { type Around, movesOf } from "#engine/around";
import type { Draft } from "#engine/grow";
import { lookAndSize, namedAt, NO_SIZE } from "#engine/looks";
import { type Node, standsBeside } from "#engine/nodes";
import type { Book, Cell, Cells } from "#engine/page";
import { inTable, roleIn } from "#engine/table";

/** Whether a box is as wide as the one around it leaves room for, whatever is in it. */
export function fillsAcross(
  { box, sits }: Pick<Cell, "box" | "sits">,
  around: Cell | undefined,
): boolean {
  const isInRow = around?.along === 0 && box.over === undefined;
  return !around || (isInRow ? box.rest === true : sits[0] === "fill");
}
/** One box of the drawing, with all that is known before anything stands in it. */
export function cellOf(book: Book, node: Node, at: number, around: Around, parent?: Cell): Draft {
  const { tree, skin, paths } = book;
  const [part, box] = [partOf(tree, node.box), node.whole];
  const holds = node.inside.length + node.over.length > 0;
  const addresses = [part, node.box].map((one) => paths.get(one) ?? one.name);
  const isPage = !parent && box.kind === "screen";
  // The first box of a page is always to be seen.
  const isBare = holds && parent !== undefined && isUndrawn(box);
  const seen = { box, holds, isBare, addresses, ...around };
  const isBeside = parent !== undefined && standsBeside(box);
  const place = isBeside ? sitsBeside(box) : sitsOf(box, holds, around, parent !== undefined);
  // In a table, a row is as wide as all of them, and so is a box around some of them.
  const role = roleIn(tree, node, around);
  const sits = role ? (["fill", place[1]] as const) : place;
  const isWide = fillsAcross({ box, sits }, parent);
  const up = parent?.at ?? -1;
  const { size, ...looks } = lookAndSize(skin, seen, { ...around, across: sits[0] }, isPage);
  // A row of a table stands beside what scrolls there, and not in its place.
  const isHeld = around.isHeld && role !== "row";
  return {
    id: book.next(),
    at,
    end: at + 1,
    up,
    within: -1,
    ...looks,
    ...inTable(node, around, role, holds, looks.look),
    size: role ? [-1, size[1]] : size,
    along: box.row ? 0 : 1,
    holds,
    isBare,
    holdsUsed: holdsUsed(tree, node),
    carries: node.over.length > 0,
    isShared: around.isShared,
    isDialog: isDialogOf(tree, part, box, sits, parent),
    ...movesOf(skin, node, { ...around, isHeld }, { up, sits }),
    named: skin.names && namedAt({ ...seen, isWide, isBeside }, isPage),
    sits,
    place: around.place,
    needed: node.needed,
    scope: node.scope,
  };
}
const isDialogOf = (tree: Tree, part: Box, box: Box, sits: Cell["sits"], parent?: Cell): boolean =>
  parent?.box.kind === "screen" && takesOver(box, sits) && canBeUsed(tree, part);
/**
 * Whether something on top stands in the middle, or all along a side as a drawer does. A toast at an edge, and a
 * menu in a corner or beside its button, leave the page as it is.
 */
const takesOver = ({ over, near }: Box, [across, down]: Cell["sits"]): boolean =>
  over !== undefined &&
  near === undefined &&
  (down === "fill" || (down === "middle" && across === "middle"));
/** Where many things lie on top, the whole list has the place, and each of them fills it. */
function sitsOf(box: Box, holds: boolean, around: Around, hasParent: boolean): Cell["sits"] {
  const place = !hasParent && box.over !== undefined ? undefined : box.at;
  return [sitsAt(place, 0), sitsDown(box, sitsAt(place, 1), holds, around)];
}
/** What stands at another box never fills anything. Without a word, their left or upper edges are in line. */
const sitsBeside = ({ at }: Box): Cell["sits"] => [atStart(sitsAt(at, 0)), atStart(sitsAt(at, 1))];
const atStart = (says: Sits): Sits => (says === "fill" ? "start" : says);
/** What one presses isn't stretched to the height of a row. It stands in the middle of that. */
const sitsDown = (box: Box, says: Sits, holds: boolean, { isInRow }: Around): Sits =>
  says === "fill" && isInRow && isSmall(box, holds) ? "middle" : says;
/** Whether somebody can use a box, or something in it. A button can be a part from elsewhere. */
const canBeUsed = (tree: Tree, box: Box): boolean => hasIn(tree, box, ({ kind }) => isUsed(kind));
const holdsUsed = (tree: Tree, { needed, inside }: Node): boolean =>
  needed !== undefined && inside.some(({ box }) => canBeUsed(tree, box));

// --- those that are in no drawing

/** What stands below the head of a table shows nothing itself. So one sees the table behind it. */
export function belowOf(
  node: Node,
  id: number,
  at: number,
  { place }: Around,
  { at: up, look }: Cell,
): Draft {
  const { padX, padY, gap, edge } = look;
  const { isScroller: scrolls = false, shrinks = false } = node.below ?? {};
  const bare = { ...look, ...NOTHING, states: undefined, reach: 0, thick: 0, gap };
  return {
    ...{ id, at, end: at + 1, up, within: up, box: node.whole },
    ...{ along: 1, holds: true, isBare: true, holdsUsed: false, carries: false, isShared: false },
    ...{ isDialog: false, scrolls, shrinks, isBetween: true },
    ...{ size: NO_SIZE, sits: ["fill", "fill"], place, scope: node.scope },
    // Its scroll bar has the color of the edge around it.
    ...(scrolls
      ? { look: { ...bare, padX, padY: gap, edge }, isBelow: true, foot: padY - gap }
      : { look: bare }),
  };
}
/**
 * A list as one box. What the drawing says about a size counts for each of its rows. `isWide`: it's as wide as the page. And no row
 * gets lower than `least`.
 */
export function wholeList(
  cell: Cell,
  rows: Cells,
  parent: Cell,
  { isWide, least }: { readonly isWide: boolean; readonly least: number },
): Draft {
  const { along, look } = parent;
  const { name, onlyIn, rest, over, placed } = cell.box;
  // In a row of a table, each of its rows has a column, and sits in there by itself.
  const [across, down] = cell.column ? (["fill", "fill"] as const) : cell.sits;
  return {
    ...cell,
    box: {
      name,
      many: true,
      ...(onlyIn !== undefined && { onlyIn }),
      ...(rest && { rest }),
      ...(over !== undefined && { over }),
      ...(placed && { placed }),
    },
    // Where code puts them, nobody counts how high they are, and all of them are there.
    pitch: isWide && !placed ? pitchOf(cell, parent, least) : undefined,
    look: { ...cell.look, ...NOTHING, gap: look.gap },
    along,
    ...{ holds: false, carries: false, scrolls: false, shrinks: false },
    ...{ rolls: undefined, upTo: undefined, lined: undefined, isBetween: undefined },
    named: undefined,
    size: NO_SIZE,
    // Along the way the list has the place that its rows want. Across, each of them sits by itself.
    sits: over === undefined ? (along === 0 ? [across, "fill"] : ["fill", down]) : [across, down],
    rows,
  };
}
/** Nobody knows it before all rows are there when they are as high as what is in them, or the list is as wide. */
function pitchOf(row: Cell, { along, look }: Cell, least: number): number | undefined {
  const { box, size, sits } = row;
  const isWide = box.over === undefined || sits[0] === "fill";
  if (along === 0 || box.rest || size[1] < 0 || !isWide) {
    return undefined;
  }
  return Math.max(size[1], least) + look.gap;
}
const NOTHING = {
  padY: 0,
  padX: 0,
  lead: 0,
  line: 0,
  round: 0,
  wide: 0,
  high: 0,
  fill: 0,
  edge: 0,
  crossed: false,
  // Each of its rows stands at that angle by itself.
  turned: undefined,
};
