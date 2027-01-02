// The boxes of a page. Most of them stand in the drawing. But a list is one box as well, however many rows it has. And in a table,
// all that stands behind the head is in one that can scroll alone.
import { partOf } from "#bones/address";
import { isUndrawn } from "#bones/names";
import { isPicture, isSmall, type Sits, sitsAt } from "#bones/place";
import { type Box, isInput, mostOf, picksOf, type Tree } from "#bones/tree";
import { type Around, inkFor, movesOf } from "#engine/around";
import { type Draft, letGrow } from "#engine/grow";
import { lookAndSize, namedAt, NO_SIZE, NOTHING } from "#engine/looks";
import { canBeUsed, type Node, standsBeside } from "#engine/nodes";
import type { Book, Cell, Cells } from "#engine/page";
import { tableKit } from "#engine/table-kit";

export { choiceKit } from "#engine/choice-kit";
export { type Fold, type Tab, tellStates } from "#engine/states";

/** Whether a box is as wide as the one around it leaves room for, whatever is in it. */
export function fillsAcross(
  { box, sits }: Pick<Cell, "box" | "sits">,
  around: Cell | undefined,
): boolean {
  const isInRow = around?.along === 0 && box.over === undefined;
  return !around || (isInRow ? box.rest === true : sits[0] === "fill");
}
/** What an implicit `Option` box knows about the open choice around it. */
export interface OptionCell {
  readonly addresses: readonly string[];
  readonly group: NonNullable<Cell["group"]>;
}
function addressesOf(
  { tree, paths }: Book,
  node: Node,
  option: OptionCell | undefined,
): readonly string[] {
  return (
    option?.addresses ??
    node.addresses ??
    [partOf(tree, node.box), node.box].map((one) => paths.get(one) ?? one.name)
  );
}
type TableBoxes = NonNullable<ReturnType<typeof tableKit>["boxes"]>;
function tableIn(
  tree: Tree,
  node: Node,
  around: Around,
  place: Cell["sits"],
): readonly [role: ReturnType<TableBoxes["roleIn"]>, sits: Cell["sits"]] {
  const role = tableKit().boxes?.roleIn(tree, node, around);
  return [role, role ? ["fill", place[1]] : place];
}
const clampOf = (box: Box, holds: boolean): number | undefined =>
  !holds && !isInput(box.kind) && !isPicture(box.kind) && box.lines !== undefined
    ? mostOf(box.lines)
    : undefined;
/** One box of the drawing, with all that is known before anything stands in it. */
export function cellOf(
  book: Book,
  node: Node,
  at: number,
  around: Around,
  parent?: Cell,
  option?: OptionCell,
): Draft {
  const { tree, skin } = book;
  const { whole: box } = node;
  const holds = node.inside.length + node.over.length > 0;
  const hasParent = parent !== undefined;
  const isPage = !hasParent && box.kind === "screen";
  // The first box of a page is always to be seen.
  const isBare = !node.isOptions && holds && hasParent && isUndrawn(box);
  const addresses = addressesOf(book, node, option);
  const picks = holds ? undefined : picksOf(box.takes);
  const seen = {
    box,
    holds,
    isBare,
    addresses,
    picks,
    isOption: option !== undefined,
    isOptions: node.isOptions,
    isListOption: node.isListOption,
    ...around,
  };
  const isBeside = hasParent && standsBeside(box);
  const place = isBeside ? sitsBeside(box) : sitsOf(box, holds, around, hasParent);
  // In a table, a row is as wide as all of them, and so is a box around some of them.
  const [role, sits] = tableIn(tree, node, around, place);
  const isWide = fillsAcross({ box, sits }, parent);
  const up = parent?.at ?? -1;
  const { size, ...looks } = statusLooks(
    node,
    lookAndSize(skin, seen, { ...around, across: sits[0] }, isPage),
  );
  const { boxes } = tableKit();
  const inTable = boxes ? boxes.inTable(node, around, role, holds, looks.look) : { box };
  // A row of a table stands beside what scrolls there, and not in its place.
  const isHeld = around.isHeld && role !== "row";
  const clamp = clampOf(box, holds);
  return {
    id: book.next(),
    at,
    end: at + 1,
    up,
    within: -1,
    ...looks,
    ...inTable,
    size: role ? [-1, size[1]] : size,
    along: box.row ? 0 : 1,
    ...wrapsOf(box, role),
    holds,
    isBare,
    holdsUsed: holdsUsed(book, node),
    isInUsed: around.isInUsed,
    inkFrom: inkFor(skin, seen, looks.look, around),
    carries: node.over.length > 0,
    isShared: around.isShared,
    isDialog: isDialogOf(book, node, sits, parent),
    ...movesOf(skin, node, { ...around, isHeld }, { up, sits }),
    ...(clamp !== undefined && { clamp }),
    named: cellNameOf(skin, node, { ...seen, isWide, isBeside }, isPage),
    sits,
    place: around.place,
    ...{ always: node.always, isWrong: node.isWrong },
    needed: node.needed,
    scope: node.scope,
    ...extraCellOf(node, box, holds, addresses, option),
  };
}
function statusLooks<T extends { readonly look: Cell["look"] }>(node: Node, raw: T): T {
  return node.isOptionsStatus
    ? { ...raw, look: { ...raw.look, padY: 8, padX: 12, fill: 0, line: 0 } }
    : raw;
}
function cellNameOf(
  skin: Book["skin"],
  node: Node,
  seen: Parameters<typeof namedAt>[0],
  isPage: boolean,
): Cell["named"] {
  return node.isOptions || node.isListOption || node.isOptionsStatus
    ? undefined
    : skin.names && namedAt(seen, isPage);
}
function extraCellOf(
  node: Node,
  box: Box,
  holds: boolean,
  addresses: readonly string[],
  option?: OptionCell,
): Partial<Cell> {
  return {
    ...(box.kind === "choice" && !holds && { addresses }),
    ...(node.isOptions && { isOptions: true }),
    ...(node.isListOption && { isListOption: true }),
    ...(node.isOptionsStatus && { isOptionsStatus: true }),
    ...optionOf(option),
  };
}
const wrapsOf = (box: Box, role?: string): { readonly wraps?: true } =>
  box.wraps && role !== "row" ? { wraps: true } : {};
const optionOf = (option?: OptionCell): Pick<Cell, "isOption" | "group"> =>
  option ? { isOption: true, group: option.group } : {};
const isDialogOf = ({ tree, used }: Book, node: Node, sits: Cell["sits"], parent?: Cell): boolean =>
  parent?.box.kind === "screen" && takesOver(node.whole, sits) && canBeUsed(tree, node, used);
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
const holdsUsed = ({ tree, used }: Book, { needed, inside }: Node): boolean =>
  needed !== undefined && inside.some((kid) => canBeUsed(tree, kid, used));

/**
 * A list as one box. What the drawing says about a size counts for each of its rows. `isWide`: it's as wide as the page. And no row
 * gets lower than `least`.
 */
export function wholeList(
  cell: Cell,
  rows: Cells,
  parent: Cell,
  {
    isWide,
    least,
    isAlone = false,
  }: { readonly isWide: boolean; readonly least: number; readonly isAlone?: boolean },
): Draft {
  const { along, look } = parent;
  const { over, placed } = cell.box;
  const wraps = parent.box.wraps === true && !parent.lined && !cell.column && over === undefined;
  const pitch = isWide && !placed ? pitchOf(cell, parent, least, wraps && isAlone) : undefined;
  const sits = listSitsOf(cell, along);
  const { wraps: _wraps, isWide: _isWide, ...base } = cell;
  return {
    ...base,
    box: listBoxOf(cell.box, wraps),
    ...(isWideList(cell, along, sits, wraps, pitch, isWide) && { isWide: true }),
    // Where code puts them, nobody counts how high they are, and all of them are there.
    pitch,
    look: { ...cell.look, ...NOTHING, gap: look.gap },
    along,
    ...(wraps && { wraps: true }),
    ...{ holds: false, carries: false, scrolls: false, shrinks: false },
    ...{ rolls: undefined, upTo: undefined, clamp: undefined, holdsClamp: undefined },
    ...{ picks: undefined, slide: undefined },
    ...{ lined: undefined, isBetween: undefined },
    named: undefined,
    size: NO_SIZE,
    sits,
    rows,
  };
}
const isWideList = (
  { box }: Cell,
  along: 0 | 1,
  sits: Cell["sits"],
  wraps: boolean,
  pitch: number | undefined,
  isWide: boolean,
): boolean =>
  isWide &&
  (along === 0 && box.over === undefined
    ? Boolean(box.rest || (wraps && pitch !== undefined))
    : sits[0] === "fill");
function listBoxOf({ name, onlyIn, rest, over, placed }: Box, wraps: boolean): Box {
  return {
    name,
    many: true,
    ...(wraps && { wraps: true }),
    ...(onlyIn !== undefined && { onlyIn }),
    ...(rest && { rest }),
    ...(over !== undefined && { over }),
    ...(placed && { placed }),
  };
}
function listSitsOf(cell: Cell, along: 0 | 1): Cell["sits"] {
  // In a row of a table, each of its rows has a column, and sits in there by itself.
  const [across, down] = cell.column ? (["fill", "fill"] as const) : cell.sits;
  // Along the way the list has the place that its rows want. Across, each of them sits by itself.
  return cell.box.over === undefined
    ? along === 0
      ? [across, "fill"]
      : ["fill", down]
    : [across, down];
}
/** Nobody knows it before all rows are there when they are as high as what is in them, or the list is as wide. */
function pitchOf(
  row: Cell,
  { along, box: parentBox, look }: Cell,
  least: number,
  isAlone: boolean,
): number | undefined {
  const { box, size, sits } = row;
  if (parentBox.wraps) {
    return box.over === undefined && size[0] >= 0 && size[1] >= 0 && (box.rest === true || isAlone)
      ? Math.max(size[1], least) + look.gap
      : undefined;
  }
  const isWide = box.over === undefined || sits[0] === "fill";
  if (along === 0 || box.rest || size[1] < 0 || !isWide) {
    return undefined;
  }
  return Math.max(size[1], least) + look.gap;
}

/** The repeated `Option` box inside a choice that lies open on the page. */
export function optionRowsOf(book: Book, node: Node, cell: Draft, inner: Around): Cells {
  const { tree, paths, skin, hasCode } = book;
  const optionBox: Box = {
    name: "Option",
    kind: node.whole.several ? "tick" : "toggle",
    many: true,
  };
  const addresses = [partOf(tree, node.box), node.box].map(
    (one) => `${paths.get(one) ?? one.name}.Option`,
  );
  const path = `${node.needed?.entry.path ?? node.box.name}.Option`;
  const needed: Node["needed"] = hasCode
    ? {
        entry: { box: optionBox, path },
        box: optionBox,
        key: "",
        isOptional: false,
        isMaybe: false,
        own: ["says", "on", "onToggle"],
        states: [],
        inside: [],
      }
    : undefined;
  const optionNode: Node = {
    box: optionBox,
    whole: optionBox,
    needed,
    scope: 0,
    ...{ as: [], always: undefined, isWrong: false, isThere: true },
    inside: [],
    over: [],
    beside: [],
    at: 0,
  };
  const inOption: Around = {
    ...inner,
    place: 0,
    isShared: false,
    isKept: false,
    inkFrom: undefined,
    isAmong: inner.isAmong === "words" ? "words" : undefined,
  };
  const option = cellOf(book, optionNode, 0, inOption, undefined, {
    addresses,
    group: { id: cell.id, cell },
  });
  letGrow(skin, option, [option], [], inOption.isTaking);
  return {
    cells: [option],
    scopes: [{ up: -1, key: "", cell: 0 }],
    scrollers: [],
    placed: [],
    standing: [],
    hasStanding: false,
    reach: option.look.reach ?? 0,
    hasMistakes: false,
  };
}
