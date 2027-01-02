// A screen in a skin, made ready to run: one flat list of its boxes, with everything about each
// that never changes. It's worked out once. The twin, the layout and the painter walk this list
// and read nothing else.
import { entryAt, find, partOf } from "#bones/address";
import { type Needed, needs } from "#bones/needs";
import { isPicture, type Sits, type Way } from "#bones/place";
import {
  type Box,
  entries,
  type Entry,
  isMistake,
  isInput,
  isOpenChoice,
  isPart,
  isSwitch,
  looksLikeField,
  type Picks,
  type Side,
  type Tree,
} from "#bones/tree";
import { type Around, aroundIn, holdsIn, isKeeping, OUTSIDE } from "#engine/around";
import {
  cellOf,
  choiceKit,
  fillsAcross,
  type Fold,
  optionRowsOf,
  type Tab,
  tellStates,
  wholeList,
} from "#engine/cell";
import { type Draft, keepRoom, letGrow } from "#engine/grow";
import {
  asIn,
  fresh,
  hasSomethingToDo,
  insideAs,
  isClosing,
  isIn,
  isList,
  type Node,
  nodeAt,
  read,
  wayTo,
} from "#engine/nodes";
import { type Column, type Lined, type Table, tableKit } from "#engine/table-kit";
import { type Full, type Sign, type Skin, skinWantsOptions } from "#skin/skin";

/** One box in the list. */
export interface Cell {
  /** Its number on the page. No two boxes share one, not even in the rows of a list. */
  readonly id: number;
  /** Its number in its list. What is inside of it follows right behind, up to `end`. */
  readonly at: number;
  readonly end: number;
  /** The box around it, or the one it lies over. The first box of a list has -1. */
  readonly up: number;
  /** The box it's written in. That one's state says whether it's there. */
  readonly within: number;
  /** What is known about it. A part used again has the facts of that part, with its own on top. */
  readonly box: Box;
  readonly look: Full;
  /** Only for a slider: what its line, the bar on that and its knob look like. Its box shows nothing itself. */
  readonly slide?: Full | undefined;
  /** The way in which the boxes inside of it follow each other. */
  readonly along: Way;
  readonly holds: boolean;
  /** It only puts those in order, and shows nothing itself. */
  readonly isBare: boolean;
  /** Something in it can be used, such as a button. Only known where code gives something to the box. */
  readonly holdsUsed: boolean;
  /** It stands in something like that itself. */
  readonly isInUsed: boolean;
  /** Its words have the ink of this box while that is on or off: a button, a link or a row around it, in the same list. */
  readonly inkFrom?: number | undefined;
  /** Something can lie over it. */
  readonly carries: boolean;
  /** Another box beside it takes the rest as well, so they share. */
  readonly isShared: boolean;
  /** Its width comes from outside, or from the drawing, and doesn't follow from what is in it. */
  readonly isWide?: boolean;
  /** It lies over the screen and wants all of somebody's attention. So the page below it is darker, and can't be used. */
  readonly isDialog: boolean;
  /** What is in it can scroll: because the drawing says so, or because it lies on top without a scroller in it. */
  readonly scrolls: boolean;
  /** It gets smaller when a column around it has too little room: a vertical scroller, or a box around one. */
  readonly shrinks: boolean;
  /**
   * Where its name stands: on its edge, below its edge when that lies at the edge of what is
   * around it, or in the middle of a box that shows nothing else.
   */
  readonly named?: "edge" | "top" | "middle" | undefined;
  /** The size that the drawing gives it, or -1. */
  readonly size: readonly [wide: number, high: number];
  /** So large it is at least, although it holds others. On a board, all of those can be hidden. */
  readonly least?: number;
  /**
   * Its letters are larger than the drawing knows, and nothing in it scrolls. So it's always as high as what is in it. The
   * height that the drawing says is in `tall` then, and only the least that it gets.
   */
  readonly grows?: boolean;
  readonly tall?: number;
  /** Such a row, with words in it: what has no room any more goes on in a new line. */
  readonly wraps?: boolean;
  /** In one of those, it takes the rest of a line, but not less than this. In a column, a picture does so with its height. */
  readonly wants?: number;
  /** It lies on top and is wider than somebody has drawn it, but it leaves so much room free. */
  readonly over?: { readonly drawn: number; readonly free: number } | undefined;
  /** Where nothing is said, a small box in a row stands in the middle. */
  readonly sits: readonly [across: Sits, down: Sits];
  /**
   * In which box that scrolls it stands: 0 in none, else its number in `scrollers` and one more. Behind those come the boxes
   * that code gives a place: each has a number for itself and all that is on it.
   */
  readonly place: number;
  /** A field for many lines: the same number for its words, because those that don't fit roll in it. */
  readonly rolls?: number | undefined;
  /** Such a field is one line high, and grows up to so many. Without this, its height comes from somewhere else. */
  readonly upTo?: number | undefined;
  /** The boxes that it stands at, such as a menu at its button: one for each direction at most. Only what lies on top has any. */
  readonly stands?: readonly Stand[];
  /** The menus that somebody opens with it. That's mostly one, or one for each state. */
  readonly menus?: readonly Menu[];
  /** It's the only menu of its kind on the page, and a button names it. */
  readonly isMenu?: boolean;
  /** It holds two or more buttons whose arrows lead into different states of one other box. */
  readonly tablist?: true | undefined;
  /** It's one of those buttons. */
  readonly tab?: Tab | undefined;
  /** Those buttons show its states: their numbers in this list. */
  readonly tabpanel?: readonly number[] | undefined;
  /** The state boxes that this button unfolds and folds in their place. */
  readonly folds?: readonly Fold[] | undefined;
  /** A button unfolds and folds it. */
  readonly isFolded?: boolean | undefined;
  /** For a text: the number of the field or the switch that it's for. */
  readonly field?: number;
  /** And for that one: the numbers of all texts for it, in their order. */
  readonly texts?: readonly number[];
  /**
   * The drawing has it only in these states. But this page always shows the box around it in all of them, as in `same as Sidebar,
   * as signed out`. So its own box says none, and nobody says in which state that one is.
   */
  readonly always?: readonly string[] | undefined;
  /** For a field: this page always shows it with something wrong. Code can still say what. */
  readonly isWrong?: boolean;
  /** What code gives to it, and in which object of `fill` that stands. */
  readonly needed?: Needed | undefined;
  readonly scope: number;
  /** It stands for a whole list. The boxes of one row are a list of their own. */
  readonly rows?: Cells;
  /**
   * From the top of one row to the top of the next, where the drawing makes all of them equally high.
   * Then nobody needs all rows to know where one stands.
   */
  readonly pitch?: number | undefined;
  /** It's a table: all rows in it line up. When its columns have too little room, it scrolls to the side. */
  readonly table?: Table | undefined;
  /** It stands in a table, and has rows of it inside. */
  readonly isBetween?: boolean | undefined;
  /**
   * It's what scrolls below the head of a table. No drawing has this box. It covers the padding around it, and has the same
   * itself, but above its rows only as much as is between two of them.
   */
  readonly isBelow?: boolean | undefined;
  /** So much more room it has below what is in it than above. */
  readonly foot?: number | undefined;
  /** It's a row of a table. */
  readonly lined?: Lined | undefined;
  /** It stands in such a row, and there in this column. */
  readonly column?: Column | undefined;
  /**
   * It stands beside others in one box of such a row. There, nobody knows how wide a column gets. So when that has too little
   * room, its words go on in a new line, or else it keeps all of its width, and no column gets narrower than that.
   */
  readonly gives?: boolean | undefined;
  /** Which sign stands before its words, when it isn't a toggle switch or a dressed bar option. */
  readonly sign?: Sign | undefined;
  /** What the device opens for this field, such as a calendar. One reads there what is chosen, and only whoever types sees the browser's own words. */
  readonly picks?: Picks | undefined;
  /** It's the repeated `Option` box of an open choice, and belongs to that group. */
  readonly isOption?: boolean | undefined;
  readonly group?: { readonly id: number; readonly cell: Cell } | undefined;
  /** The addresses by which a look can name this choice. */
  readonly addresses?: readonly string[] | undefined;
  /** For a choice whose list we draw ourselves: the number of its `<Choice>.Options` popup box. */
  readonly optionsAt?: number | undefined;
  /** For a choice inside a `many` row: the number and listbox id of its `<Choice>.Options` popup on the page. */
  readonly pageOptionsAt?: number | undefined;
  readonly pageListboxId?: number | undefined;
  /** For `<Choice>.Options` and what stands inside it: the number of its choice box on the page, or its path into a `many` row. */
  readonly choiceAt?: number | undefined;
  readonly rowChoice?: readonly [number, ...number[]] | undefined;
  /** It's the `<Choice>.Options` popup list of a choice. */
  readonly isOptions?: true | undefined;
  /** It's the `<Choice>.Option` row list (or row) inside `<Choice>.Options`. */
  readonly isListOption?: true | undefined;
  /** It's the empty/waiting status text inside `<Choice>.Options`. */
  readonly isOptionsStatus?: true | undefined;
}
/** A box that something on top stands at. In the direction for which there is none, it's in line with the other one. */
export interface Stand {
  /** It stands beside that box, or else below or above it. */
  readonly way: Way;
  /** To the right or below, and not before it. */
  readonly isAfter: boolean;
  /** How far from it. */
  readonly by: number;
  /**
   * The number of that box. One in the rows of a list has several: that of the list, then its own in a row. And a row can
   * hold a list again.
   */
  readonly at: readonly [number, ...number[]];
}
/** A menu, for its button. */
export interface Menu {
  /** Its number on the page. */
  readonly id: number;
  /** Its number in the list that its button is in. When that is in a row, and the menu isn't, there is none. */
  readonly at: number | undefined;
  /** There is only one of it. In the rows of a list, each of them has its own. */
  readonly isOne: boolean;
}
export type { Fold, Tab };
/** An object of `fill`: the page has one, and so has a part used again and what lies on top. */
export interface Scope {
  /** The object it stands in, which always comes before it, and its key there. The first has -1. */
  readonly up: number;
  readonly key: string;
  readonly cell: number;
}
export interface Cells {
  readonly cells: readonly Cell[];
  readonly scopes: readonly Scope[];
  /** The boxes that scroll, by their number, and the fields in which words can roll. */
  readonly scrollers: readonly number[];
  /** The boxes that code gives a place, and in which place they are at rest. A row that gets one as a whole isn't here. */
  readonly placed: readonly { readonly at: number; readonly around: number }[];
  /** Whatever stands at another box, by its number. A menu at a box in another menu comes after that one. */
  readonly standing: readonly number[];
  /** Whether there is any of that, in here or in the rows of a list. */
  readonly hasStanding: boolean;
  /** So far a shadow or light in there goes beyond it. A row that is out of sight can still be seen by that. */
  readonly reach: number;
  /** Whether something in here can say what is wrong with a field, or in the rows of a list. */
  readonly hasMistakes: boolean;
}
export interface Page extends Cells {
  /** The address of the screen. */
  readonly screen: string;
  readonly skin: Skin;
}

/**
 * The list for a screen of a drawing. `code` is what code gives to it. `null` means that there is
 * none, as on a board that somebody draws on: nothing is asked for then, and one of many is a box
 * like any other.
 */
export const prepare = (
  tree: Tree,
  screen: string,
  skin: Skin,
  code: Needed | null = needs(tree, screen),
): Page => prepareFor(tree, screen, skin, code);
/**
 * The same where that is known already. A board uses this one, so it doesn't bring along how to find it out. It also knows its
 * page, so nobody has to look that up.
 */
export function prepareFor(
  tree: Tree,
  screen: string,
  skin: Skin,
  code: Needed | null,
  { box, path }: Entry = code?.entry ?? find(tree, screen),
): Page {
  let count = 0;
  const hasCode = code !== null;
  const book = { tree, skin, paths: pathsOf(tree, skin), next: () => count++, hasCode };
  return { screen: path, skin, ...listOf(book, box, code ?? undefined, OUTSIDE, undefined, true) };
}
/** Only a skin that names single boxes has to know where they are. */
const pathsOf = (tree: Tree, { boxes }: Skin): ReadonlyMap<Box, string> =>
  new Map(boxes ? entries(tree).map(({ box, path }) => [box, path]) : []);
/** What stays the same for the whole page. */
export interface Book {
  readonly tree: Tree;
  readonly skin: Skin;
  readonly paths: ReadonlyMap<Box, string>;
  readonly next: () => number;
  /**
   * Without any code, as on a board, nobody gives a box a place, and all of them stand where the layout has them. Nothing is
   * scrolled there either. So all rows of a table stand in the table itself, as in the drawing.
   */
  readonly hasCode: boolean;
}

/**
 * The boxes of a screen, or of one row: as they're written, then what lies over what, then in line. `as` are the states that count
 * around the first one.
 */
function listOf(
  book: Book,
  first: Box,
  code: Needed | undefined,
  around: Around,
  as?: readonly string[],
  isPage = false,
): Cells {
  const { nodes, objects, standing } = read(book.tree, first, code, as, (root, all) =>
    choiceKit().cells?.addAllOptions(book, isPage, root, all, {
      fresh,
      skinWantsOptions,
      asIn,
      insideAs,
    }),
  );
  const cells: Draft[] = [];
  lineUp(book, cells, nodes[0], { ...around, place: 0 });
  const placed = book.hasCode ? numberPlaced(cells) : [];
  linkCells(nodes, cells);
  if (book.tree.arrows.length > 0) tellStates(book, nodes, cells);
  for (const node of standing) {
    stand(cells, node);
    if (!node.isOptions) {
      tellButtons(book, nodes, cells, node, around.depth > 0);
    }
  }
  return {
    cells,
    scopes: objects.map(({ up, key, node }) => ({ up, key, cell: node.at })),
    scrollers: cells.filter(hasPlace).map(({ at }) => at),
    placed,
    standing: standing.map(({ at }) => at),
    hasStanding: standing.length > 0 || cells.some(({ rows }) => rows?.hasStanding),
    reach: Math.max(...cells.map(({ look, rows }) => Math.max(look.reach ?? 0, rows?.reach ?? 0))),
    hasMistakes: cells.some(({ box, rows }) => rows?.hasMistakes ?? isMistake(box)),
  };
}
function linkCells(nodes: readonly Node[], cells: readonly Draft[]): void {
  for (const node of nodes) {
    const cell = cells[node.at];
    if (cell) {
      cell.within = node.within?.at ?? -1;
      choiceKit().cells?.linkChoiceCell(node, cell, cells, numbersIn);
    }
    const [text, own] = [cell, node.field && cells[node.field.at]];
    if (text && own) {
      text.field = own.at;
      own.texts = [...(own.texts ?? []), node.at];
    }
  }
}
/**
 * Whatever code gives a place has a number for that. So has all that is on it, but for what scrolls in there. Those numbers
 * come behind the ones of the boxes that scroll.
 */
function numberPlaced(cells: readonly Draft[]): Cells["placed"] {
  const count = cells.filter(hasPlace).length;
  return cells.filter(isPlaced).map(({ at, end, place: around }, k) => {
    for (const cell of cells.slice(at, end)) {
      if (cell.place === around) {
        cell.place = count + k + 1;
      }
    }
    return { at, around };
  });
}

// --- what stands at another box

/** Now that every box has its number, what stands at another one can say at which. */
function stand(cells: readonly Draft[], { at, beside }: Node): void {
  const cell = cells[at] as Draft;
  const all = beside.map(({ near: { side, by }, to: { node, names } }): Stand => {
    const [way = 1, isAfter = true] = wayTo(side) ?? [];
    const { rows } = cells[node.at] as Draft;
    const numbers = [node.at, ...(rows ? numbersIn(rows, names) : [])] as const;
    return { way, isAfter, by: by ?? cell.look.apart, at: numbers };
  });
  // It's open for one row only. So a second box counts when it's in the same one, or in none.
  const [row = []] = all.map((one) => one.at).sort((one, other) => other.length - one.length);
  cell.stands = all.filter((one) => one.at.slice(0, -1).every((number, k) => number === row[k]));
  // How wide it may get there, beside.ts says.
  cell.over = undefined;
}
/** The numbers of a box in the rows of a list. */
function numbersIn({ cells }: Cells, [...names]: readonly string[]): readonly number[] {
  let at = 0;
  for (let name = names.shift(); name !== undefined; name = names.shift()) {
    const [around, wanted] = [at, name];
    const next = cells.find(({ within, box }) => within === around && box.name === wanted);
    if (next?.rows) {
      return [next.at, ...numbersIn(next.rows, names)];
    }
    at = next?.at ?? at;
  }
  return [at];
}
/**
 * The buttons of a menu: those from which an arrow leads to it, or else the box that it stands at. A few words on top,
 * such as a hint, are no menu. Only an arrow says that one opens them.
 */
function tellButtons(
  book: Book,
  nodes: readonly Node[],
  cells: readonly Draft[],
  menu: Node,
  isRow: boolean,
): void {
  const { tree } = book;
  const all = [partOf(tree, menu.box), menu.box];
  // A board can have hundreds of arrows, and their names say enough about most of them.
  const opens = tree.arrows.filter(
    ({ to, does }) =>
      all.some(({ name }) => to.endsWith(name)) &&
      !isClosing(does) &&
      all.includes(entryAt(tree, to)?.box as Box),
  );
  const starts = opens
    .flatMap(({ from }) => nodeAt(tree, nodes, menu, from) ?? [])
    .filter(({ node }) => !isIn(node, menu));
  const usual = hasSomethingToDo(tree, menu) ? menu.beside.slice(0, 1).map(({ to }) => to) : [];
  for (const { node, names } of starts.length > 0 ? starts : usual) {
    let button = cells[node.at] as Draft;
    for (const at of button.rows ? numbersIn(button.rows, names) : []) {
      button = button.rows?.cells[at] as Draft;
    }
    const isInRows = (cells[node.at] as Draft).rows !== undefined;
    const own = cells[menu.at] as Draft;
    const about = { id: own.id, at: isInRows ? undefined : menu.at, isOne: !isRow };
    button.menus = [...(button.menus ?? []), about];
    own.isMenu = !isRow;
  }
}

function isWideCell(cell: Cell, around: Around, parent: Cell | undefined): boolean {
  const isRestInRow =
    around.isInRow && !parent?.lined && cell.box.over === undefined && cell.box.rest === true;
  return (around.isWide && fillsAcross(cell, parent)) || (cell.size[0] >= 0 && !isRestInRow);
}

/** Puts a box into the list, then what is inside of it, and last what lies over it. */
function lineUp(
  book: Book,
  cells: Draft[],
  node: Node,
  around: Around,
  parent?: Cell,
  isAlone = false,
): void {
  const at = cells.length;
  const { boxes } = tableKit();
  const cell =
    boxes && node.below && parent
      ? boxes.belowOf(node, book.next(), at, around, parent)
      : cellOf(book, node, at, around, parent);
  node.at = cell.at;
  const isWide = isWideCell(cell, around, parent);
  if (parent && isList(node)) {
    lineUpList(book, cells, node, cell, { around, parent, isWide, isAlone });
    return;
  }
  if (isWide) {
    cell.isWide = true;
  }
  cells.push(cell);
  if (cell.table) {
    boxes?.goAcross(book, node, cell);
  }
  const place = hasPlace(cell) ? cells.filter(hasPlace).length : around.place;
  if (isRolling(cell)) {
    cell.rolls = place;
  }
  const inner = {
    ...aroundIn(cell, { ...around, place, isWide }),
    isHeld: false,
    isKept: isKeeping(book.skin, cell, around),
  };
  lineUpInside(book, cells, node, inner, cell);
  settle(book, cells, node, cell, around.isKept, inner.isTaking);
  attachOptions(book, node, cell, inner, around.isTaking);
  for (const kid of node.over) {
    // What lies over a box that scrolls stays where it is.
    const own = { place: around.place, isInLow: false, isKept: false, isTaking: false };
    lineUp(book, cells, kid, { ...inner, ...own, isAmong: undefined }, cell);
  }
  cell.end = cells.length;
  if (cell.table) {
    boxes?.lineTable(cells, cell);
  }
}
function attachOptions(
  book: Book,
  node: Node,
  cell: Draft,
  inner: Around,
  isTaking: boolean,
): void {
  if (isOpenChoice(node.whole) && !cell.holds) {
    cell.rows = optionRowsOf(book, node, cell, inner);
    letGrow(book.skin, cell, cell.rows.cells, [0], isTaking);
  }
}
function lineUpList(
  book: Book,
  cells: Draft[],
  node: Node,
  cell: Cell,
  {
    around,
    parent,
    isWide,
    isAlone,
  }: {
    readonly around: Around;
    readonly parent: Cell;
    readonly isWide: boolean;
    readonly isAlone: boolean;
  },
): void {
  // A row counts its own boxes, so no number from out here means anything in there.
  const inRow = { ...around, isShared: false, isKept: false, isWide, inkFrom: undefined };
  if (node.isListOption) {
    const rows = choiceKit().cells?.listOptionRowsOf(book, node, inRow, cellOf);
    if (!rows) {
      return;
    }
    const option = rows.cells[0] as Cell;
    const list = wholeList({ ...cell, size: option.size }, rows, parent, {
      isWide: true,
      least: 0,
      isAlone: false,
    });
    list.isListOption = true;
    cells.push(list);
    return;
  }
  const rows = listOf(book, node.box, node.needed, inRow, node.as);
  const least = isHollow(cell) ? 0 : cell.look.padY * 2;
  const list = wholeList(cell, rows, parent, { isWide: around.isWide, least, isAlone });
  cells.push(list);
  letGrow(book.skin, list, rows.cells, [0], around.isTaking);
}
function lineUpInside(book: Book, cells: Draft[], node: Node, inner: Around, cell: Cell): void {
  // A part used again takes the rest when that part says so.
  const rests = node.inside.filter((kid) => kid.whole.rest).length;
  const isAlone = node.inside.length === 1;
  for (const kid of node.inside) {
    const isHeld = holdsIn(book.skin, node, inner.isKept, kid);
    // A row of a table shares nothing out. Its columns do.
    const isShared = rests > 1 && kid.whole.rest === true && !cell.lined;
    lineUp(book, cells, kid, { ...inner, isHeld, isShared }, cell, isAlone);
  }
}
/** Tells a box what follows from all that stands in it. */
function settle(
  { skin }: Book,
  cells: readonly Draft[],
  node: Node,
  cell: Draft,
  isKept: boolean,
  isTaking: boolean,
): void {
  cell.shrinks ||= holdsShrinking(cell, node, cells);
  if (cell.shrinks && isKept) {
    keepRoom(skin, cell);
  }
  const kids = node.inside.map((kid) => kid.at);
  if (cell.lined) {
    tableKit().boxes?.numberColumns(kids.map((one) => cells[one] as Draft));
  }
  letGrow(skin, cell, cells, kids, isTaking);
}
/** Whether something in a box gets smaller with it: what scrolls, or a box around that. Its own height comes from what is in it. */
const holdsShrinking = (cell: Draft, { inside }: Node, cells: readonly Draft[]): boolean =>
  !scrollsDown(cell) &&
  cell.size[1] < 0 &&
  inside.some((kid) => {
    const own = cells[kid.at];
    const isAsHigh = cell.along === 1 || (own?.sits[1] === "fill" && own.size[1] < 0);
    return own?.shrinks === true && isAsHigh;
  });
/** Whether what is inside of it can be longer than the box. */
export const isScroller = ({ scrolls }: Cell): boolean => scrolls;
/** Which way that goes. What scrolls as a whole always goes down, and a table to the side. */
export const scrollWay = ({ box, along, table }: Cell): Way =>
  box.scrolls === undefined ? (table ? 0 : 1) : box.wraps ? 1 : along;
export const scrollsDown = (cell: Cell): boolean => isScroller(cell) && scrollWay(cell) === 1;
/**
 * Whether it opens at its end. It hangs there from then on, and whatever doesn't fit lies before its beginning. A table never
 * does itself, or one wouldn't see its head.
 */
export const isHanging = (cell: Cell): boolean =>
  isScroller(cell) && cell.box.scrolls === "from the end" && cell.table === undefined;
/** Whether a box stands in one of those. Then its last rows are the ones that one sees first. */
export function isInHanging(list: Cells, { place }: Cell): boolean {
  const scroller = scrollerOf(list, place);
  return scroller !== undefined && isHanging(scroller);
}
/** The box that scrolls everything with this place. What code has given a place stands in what that one is in at rest. */
export function scrollerOf({ cells, scrollers, placed }: Cells, place: number): Cell | undefined {
  let at = place;
  while (at > scrollers.length) {
    at = placed[at - scrollers.length - 1]?.around ?? 0;
  }
  return cells[scrollers[at - 1] ?? -1];
}
/** Whether it's a field for many lines. When there are more of them than fit, they roll in it. */
export const isRolling = ({ rolls }: Cell): boolean => rolls !== undefined;
/**
 * Whether one sees words in it that stand on the page. In a field, somebody types them, or chooses them. And those of a picture or a
 * slider are only heard.
 */
export const showsWords = ({ box, holds, rows }: Cell): boolean =>
  !rows && !holds && !isInput(box.kind) && !isPicture(box.kind);
/** Whether somebody types or chooses something there. With other boxes in it, or over it, there's no room for that. */
export const isEntry = ({ box, holds, rows }: Cell): boolean =>
  !holds && !rows && looksLikeField(box.kind);
/** Whether they choose one out of a list there. */
export const isChoice = ({ box, holds, rows }: Cell): boolean =>
  box.kind === "choice" && !holds && !rows;
/** Whether it's a toggle with a track and a knob, and not an option of an open choice. */
export const isToggle = ({ box, holds, isOption }: Cell): boolean =>
  box.kind === "toggle" && !holds && !isOption;
/** Whether somebody pulls a knob there. */
export const isSlider = ({ slide }: Cell): boolean => slide !== undefined;
/** Whether what somebody uses is an element of its own, and not that of the box: it can stand one step further in. */
export const hasInput = (cell: Cell): boolean => isEntry(cell) || isSlider(cell) || hasCheck(cell);
/** Whether its element is a `<label>` with a native radio or checkbox `<input class="e">` inside it. */
export const hasCheck = ({ box, holds, isOption }: Cell): boolean =>
  !holds && (box.kind === "tick" || isOption === true);
/** Whether it stands for a drawn `many` list of rows, and not for the options of an open choice. */
export const isRowList = ({ rows, box }: Pick<Cell, "rows" | "box">): boolean =>
  rows !== undefined && !isOpenChoice(box);
/** Both of these move what is in them, and cut it off at their edges. */
const hasPlace = (cell: Cell): boolean => isScroller(cell) || isRolling(cell);
/**
 * Whether its padding stands one step further in. No other box gets smaller than its padding. In a choice, a sign stands there, too, and so
 * does what one reads in a field for which the device opens something, or what one sees of a slider.
 */
export const isHollow = (cell: Cell): boolean =>
  cell.isShared || hasPlace(cell) || isChoice(cell) || cell.picks !== undefined || isSlider(cell);
/**
 * Whether its words have another color when nobody can use it. Where a skin has none for that, the hint of a field stays
 * as light as it is. In the color of all other words, it would look like something that somebody has written there.
 */
export const hasOffInk = ({ look }: Cell): boolean => look.off.ink !== look.ink;
/**
 * Whether code can give it a picture to show. One that holds others only puts them in order. And without code, as on a
 * board, every picture is a cross.
 */
export const isFace = ({ box, holds, needed }: Cell): boolean =>
  box.kind === "picture" && !holds && needed !== undefined;
/**
 * Whether code may let somebody press it. It doesn't for a box that it gives nothing, and for most pictures: those need an
 * arrow, or are one of many.
 */
export const canBePressed = ({ box, needed }: Cell): boolean =>
  needed !== undefined &&
  (box.kind !== "picture" || needed.own.includes("onPress") || needed.group === "rows");
/** Whether code gives it a place, and not to the rows of a list, or to one of those as a whole. */
const isPlaced = ({ box, up, rows }: Cell): boolean =>
  box.placed === true && up >= 0 && rows === undefined;
/** Whether it lies over another box. Where many do, that's the whole list and not each row. */
export const isLifted = ({ box, up }: Cell): boolean => box.over !== undefined && up >= 0;
/** Whether two boxes stand in the same one. What lies on top of that stands in none. */
export const sharesBox = (one: Cell, other: Cell): boolean =>
  one === other || (one.up === other.up && !isLifted(one) && !isLifted(other));
/** Whether something on top is to stand at that side of a box which isn't on this page. Then nobody knows where it opens. */
export function lacks({ box, stands = [] }: Cell, side: Side): boolean {
  const [way] = wayTo(side) ?? [];
  return box.over !== undefined && way !== undefined && !stands.some((one) => one.way === way);
}
/** Whether something in a list of boxes can lie on top of something. In most rows, nothing does. */
export const canLift = ({ cells }: Cells): boolean =>
  cells.some((cell) => isLifted(cell) || (cell.rows !== undefined && canLift(cell.rows)));
/** Rows below each other, each as high as it wants. */
export const isBlock = (cell: Cell): boolean =>
  isRowList(cell) && cell.along === 1 && cell.box.rest !== true && !isLifted(cell);
/**
 * Whether a browser draws it after the other boxes. One only sees that where there's too little room,
 * and boxes come to lie over each other.
 */
export const isRaised = (cell: Cell): boolean => {
  const isTurn = isSwitch(cell.box.kind) && !cell.holds;
  return cell.carries || cell.rows !== undefined || isScroller(cell) || isTurn || isFace(cell);
};
/** The least a box gets in one direction, when the drawing gives it no size there. */
export const leastOf = ({ size, holds, look, least = 0, tall = 0 }: Cell, way: Way): number =>
  size[way] >= 0
    ? 0
    : Math.max(way === 0 ? 0 : tall, holds ? least : way === 0 ? look.wide : look.high);

/** What a box shows as its name. A part of a back end also says what it is. */
export const nameOf = ({ name, kind }: Box): string => (isPart(kind) ? `${name} · ${kind}` : name);
/**
 * Where that stands on a page that runs. A part can be all of the page. Then its edge is where the page ends, and nobody
 * could read a name there, so whoever shows the part says it. A board writes every name itself.
 */
export const nameAt = ({ named, up }: Cell): Cell["named"] =>
  named === "edge" && up < 0 ? undefined : named;
/**
 * What a box says when code gives it no words. A part of a back end has nothing but its name. And nobody ever takes an
 * example for the real thing.
 */
export const wordsOf = (box: Box): string =>
  box.example || isOpenChoice(box) || box.moreWords !== undefined
    ? ""
    : (box.words ?? (isPart(box.kind) ? nameOf(box) : ""));
/**
 * Whether the head of a column can show that. The sign stands right behind its words, so it needs some. One that holds other
 * boxes draws that itself, however it likes.
 */
export const canSort = (cell: Cell): boolean =>
  cell.column?.isHead === true && showsWords(cell) && !hasCheck(cell);
