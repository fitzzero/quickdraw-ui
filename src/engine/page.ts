// A screen in a skin, made ready to run: one flat list of its boxes, with everything about each
// that never changes. It's worked out once. The twin, the layout and the painter walk this list
// and read nothing else.
import { entryAt, find, partOf, whole } from "#bones/address";
import { isUndrawn } from "#bones/names";
import { type Needed, needs } from "#bones/needs";
import { isPicture, isSmall, type Sits, sitsAt, type Way } from "#bones/place";
import {
  BACK_END,
  type Box,
  entries,
  isPart,
  isUsed,
  type Kind,
  type Side,
  type Tree,
} from "#bones/tree";
import { type Draft, isLarge, letGrow } from "#engine/grow";
import { forLong, highWith, longOf } from "#engine/lines";
import { isIn, isList, type Node, nodeAt, read, standsBeside, wayTo } from "#engine/nodes";
import { type Full, lookOf, type Seen, type Skin } from "#skin/skin";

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
  /** The way in which the boxes inside of it follow each other. */
  readonly along: Way;
  readonly holds: boolean;
  /** It only puts those in order, and shows nothing itself. */
  readonly isBare: boolean;
  /** Something in it can be used, such as a button. Only known where code gives something to the box. */
  readonly holdsUsed: boolean;
  /** Something can lie over it. */
  readonly carries: boolean;
  /** Another box beside it takes the rest as well, so they share. */
  readonly isShared: boolean;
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
  /** In which box that scrolls it stands: 0 in none, else its number in `scrollers` and one more. */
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
  /** Whatever stands at another box, by its number. A menu at a box in another menu comes after that one. */
  readonly standing: readonly number[];
  /** Whether there is any of that, in here or in the rows of a list. */
  readonly hasStanding: boolean;
  /** So far a shadow or light in there goes beyond it. A row that is out of sight can still be seen by that. */
  readonly reach: number;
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
/** The same where that is known already. A board uses this one, so it doesn't bring along how to find it out. */
export function prepareFor(tree: Tree, screen: string, skin: Skin, code: Needed | null): Page {
  const { box, path } = code?.entry ?? find(tree, screen);
  let count = 0;
  const book = { tree, skin, paths: pathsOf(tree, skin), next: () => count++ };
  const around: Around = {
    depth: 0,
    place: 0,
    isInOver: false,
    isInLow: false,
    isShared: false,
    isWide: true,
    isInRow: false,
    isHeld: false,
  };
  return { screen: path, skin, ...listOf(book, box, code ?? undefined, around) };
}
/** Only a skin that names single boxes has to know where they are. */
const pathsOf = (tree: Tree, { boxes }: Skin): ReadonlyMap<Box, string> =>
  new Map(boxes ? entries(tree).map(({ box, path }) => [box, path]) : []);
/** What stays the same for the whole page. */
interface Book {
  readonly tree: Tree;
  readonly skin: Skin;
  readonly paths: ReadonlyMap<Box, string>;
  readonly next: () => number;
}

/** What a box gets from those around it. */
interface Around {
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

/** The boxes of a screen, or of one row: as they're written, then what lies over what, then in line. */
function listOf(book: Book, first: Box, code: Needed | undefined, around: Around): Cells {
  const { nodes, objects, standing } = read(book.tree, first, code);
  const cells: Draft[] = [];
  lineUp(book, cells, nodes[0], { ...around, place: 0 });
  for (const { at, within } of nodes) {
    const cell = cells[at];
    if (cell) {
      cell.within = within?.at ?? -1;
    }
  }
  for (const node of standing) {
    stand(cells, node);
    tellButtons(book, nodes, cells, node, around.depth > 0);
  }
  return {
    cells,
    scopes: objects.map(({ up, key, node }) => ({ up, key, cell: node.at })),
    scrollers: cells.filter(hasPlace).map(({ at }) => at),
    standing: standing.map(({ at }) => at),
    hasStanding: standing.length > 0 || cells.some(({ rows }) => rows?.hasStanding),
    reach: Math.max(...cells.map(({ look }) => look.reach ?? 0)),
  };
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
  const box = partOf(tree, menu.box);
  const all = [box, menu.box];
  // A board can have hundreds of arrows, and their names say enough about most of them.
  const opens = tree.arrows.filter(
    ({ to, does }) =>
      all.some(({ name }) => to.endsWith(name)) &&
      !CLOSES.test(does) &&
      all.includes(entryAt(tree, to)?.box as Box),
  );
  const starts = opens
    .flatMap(({ from }) => nodeAt(tree, nodes, menu, from) ?? [])
    .filter(({ node }) => !isIn(node, menu));
  const usual = hasSomethingToDo(tree, box) ? menu.beside.slice(0, 1).map(({ to }) => to) : [];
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
/** What an arrow does that takes something away. */
const CLOSES = /clos|hid/;
/** Such as pressing a button. And code can let somebody press each row of a list. */
const hasSomethingToDo = (tree: Tree, box: Box): boolean =>
  hasIn(tree, box, ({ kind, many }) => isUsed(kind) || (many === true && kind === undefined));
/** Whether a box is like that, or something in it. It looks into each part once, however often that is repeated. */
function hasIn(tree: Tree, box: Box, isIt: (box: Box) => boolean): boolean {
  const seen = new Set<Box>();
  const look = (one: Box): boolean => {
    if (isIt(whole(tree, one))) {
      return true;
    }
    const part = partOf(tree, one);
    if (seen.has(part)) {
      return false;
    }
    seen.add(part);
    return (part.inside ?? []).some(look);
  };
  return look(box);
}

/** Puts a box into the list, then what is inside of it, and last what lies over it. */
function lineUp(book: Book, cells: Draft[], node: Node, around: Around, parent?: Cell): void {
  const cell = cellOf(book, node, cells.length, around, parent);
  node.at = cell.at;
  const isWide = around.isWide && fillsAcross(cell, parent);
  if (parent && isList(node)) {
    const rows = listOf(book, node.box, node.needed, { ...around, isShared: false, isWide });
    const list = wholeList(cell, rows, parent, around.isWide);
    cells.push(list);
    letGrow(book.skin, list, rows.cells, [0]);
    return;
  }
  cells.push(cell);
  // A part used again takes the rest when that part says so.
  const rests = node.inside.filter((kid) => kid.whole.rest).length;
  const place = hasPlace(cell) ? cells.filter(hasPlace).length : around.place;
  if (isRolling(cell)) {
    cell.rolls = place;
  }
  const inner = { ...aroundIn(cell, { ...around, place, isWide }), isHeld: holdsAll(book, node) };
  for (const kid of node.inside) {
    lineUp(book, cells, kid, { ...inner, isShared: rests > 1 && kid.whole.rest === true }, cell);
  }
  cell.shrinks ||= holdsShrinking(cell, node, cells);
  letGrow(
    book.skin,
    cell,
    cells,
    node.inside.map(({ at }) => at),
  );
  for (const kid of node.over) {
    // What lies over a box that scrolls stays where it is.
    lineUp(
      book,
      cells,
      kid,
      { ...inner, place: around.place, isInLow: false, isHeld: false },
      cell,
    );
  }
  cell.end = cells.length;
}
/** What the boxes in this one get from it. */
const aroundIn = (cell: Cell, { depth, isInOver, isInLow, isWide, ...around }: Around): Around => ({
  ...around,
  depth: depth + (cell.isBare ? 0 : 1),
  isInOver: isInOver || cell.box.over !== undefined,
  isInLow: (isInLow || isLow(cell)) && !cell.box.scrolls,
  isShared: false,
  isWide: isWide || cell.size[0] >= 0,
  isInRow: cell.along === 0,
});
/** Whether nothing in this row can make it higher, because one of its boxes scrolls. Only larger letters have to know. */
const holdsAll = ({ skin }: Book, node: Node): boolean =>
  isLarge(skin) && node.whole.row === true && hasDownScroller(node);
/** Whether something in a box gets smaller with it: what scrolls, or a box around that. Its own height comes from what is in it. */
const holdsShrinking = (cell: Draft, { inside }: Node, cells: readonly Draft[]): boolean =>
  !cell.scrolls &&
  cell.size[1] < 0 &&
  inside.some((kid) => {
    const own = cells[kid.at];
    const isAsHigh = cell.along === 1 || (own?.sits[1] === "fill" && own.size[1] < 0);
    return own?.shrinks === true && isAsHigh;
  });
/** Whether a box is as wide as the one around it leaves room for, whatever is in it. */
function fillsAcross({ box, sits }: Pick<Cell, "box" | "sits">, around: Cell | undefined): boolean {
  const isInRow = around?.along === 0 && box.over === undefined;
  return !around || (isInRow ? box.rest === true : sits[0] === "fill");
}
/** A row lower than this has room for two lines of text, but not for names and wide margins. */
const LOW = 100;
const isLow = ({ along, size: [, high], box }: Cell): boolean =>
  along === 0 && high >= 0 && (box.high ?? 0) < LOW;

function cellOf(book: Book, node: Node, at: number, around: Around, parent?: Cell): Draft {
  const { tree, skin, paths } = book;
  const [part, box] = [partOf(tree, node.box), node.whole];
  const holds = node.inside.length + node.over.length > 0;
  const addresses = [part, node.box].map((one) => paths.get(one) ?? one.name);
  const isPage = !parent && box.kind === "screen";
  // The first box of a page is always to be seen.
  const isBare = holds && parent !== undefined && isUndrawn(box);
  const seen = { box, holds, isBare, addresses, ...around };
  const isBeside = parent !== undefined && standsBeside(box);
  const sits = isBeside ? sitsBeside(box) : sitsOf(box, holds, around, parent !== undefined);
  const isWide = fillsAcross({ box, sits }, parent);
  return {
    id: book.next(),
    at,
    end: at + 1,
    up: parent?.at ?? -1,
    within: -1,
    box,
    ...lookAndSize(skin, seen, { ...around, across: sits[0] }, isPage),
    along: box.row ? 0 : 1,
    holds,
    isBare,
    holdsUsed: holdsUsed(tree, node),
    carries: node.over.length > 0,
    isShared: around.isShared,
    isDialog: isDialogOf(tree, part, box, sits, parent),
    scrolls: scrollsOf(
      ...([node, holds] as const),
      parent ? box.over !== undefined || around.isHeld : isPage && isLarge(skin),
    ),
    shrinks: box.scrolls !== undefined && holds && !box.row,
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
 * Without a box in it that scrolls, an overlay scrolls as a whole when the window gets too small. With larger letters than the
 * drawing knows, so does a page, and a part of it beside another one that scrolls. `isWhole` says that it's one of these.
 */
const scrollsOf = (node: Node, holds: boolean, isWhole: boolean): boolean =>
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
/** A text or title that stands in the middle of its box centers its lines, too. */
function lookFor(skin: Skin, seen: Seen, across: Sits): Full {
  const look = lookOf(skin, seen);
  const { box, holds } = seen;
  const isMiddle = !holds && (box.kind === "text" || box.kind === "title") && across === "middle";
  return isMiddle && !look.middle ? { ...look, middle: true } : look;
}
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
const NO_SIZE = [-1, -1] as const;
/** What it looks like, and how big the drawing makes it. The one follows from the other in a field for many lines. */
function lookAndSize(
  skin: Skin,
  seen: Seen,
  { isInRow, across }: Around & { readonly across: Sits },
  isPage: boolean,
): Pick<Cell, "look" | "size" | "rolls" | "upTo"> {
  const { box, holds } = seen;
  const look = lookFor(skin, seen, across);
  const long = longOf(box, isInRow);
  if (!long) {
    return { look, size: isPage ? NO_SIZE : sizeOf(box, skin) };
  }
  const { lines, upTo } = long;
  const own = forLong(look);
  return {
    look: own,
    size: sizeOf(box, skin, lines && highWith(lines, own)),
    // Where other boxes stand in a field, there is nothing to write into.
    ...(!holds && { rolls: 0, upTo }),
  };
}
/** What holds words grows with them, and never gets lower than it's drawn. `lines` says how high those of a field are. */
const sizeOf = (box: Box, { larger = 1 }: Skin, lines = -1): Cell["size"] => {
  const { wide = -1, high } = box;
  const by = isPicture(box.kind) ? 1 : Math.max(1, larger);
  return [wide, high === undefined ? lines : Math.round(high * by)];
};
/** A list as one box. What the drawing says about a size counts for each of its rows. */
function wholeList(cell: Cell, rows: Cells, parent: Cell, isWide: boolean): Draft {
  const { along, look } = parent;
  const { name, onlyIn, rest, over } = cell.box;
  const [across, down] = cell.sits;
  return {
    ...cell,
    box: {
      name,
      many: true,
      ...(onlyIn !== undefined && { onlyIn }),
      ...(rest && { rest }),
      ...(over !== undefined && { over }),
    },
    pitch: isWide ? pitchOf(cell, parent) : undefined,
    look: { ...cell.look, ...NOTHING, gap: look.gap },
    along,
    ...{ holds: false, carries: false, scrolls: false, shrinks: false },
    ...{ rolls: undefined, upTo: undefined },
    named: undefined,
    size: NO_SIZE,
    // Along the way the list has the place that its rows want. Across, each of them sits by itself.
    sits: over === undefined ? (along === 0 ? [across, "fill"] : ["fill", down]) : [across, down],
    rows,
  };
}
/** Nobody knows it before all rows are there when they are as high as what is in them, or the list is as wide. */
function pitchOf(row: Cell, { along, look }: Cell): number | undefined {
  const { box, size, sits } = row;
  const isWide = box.over === undefined || sits[0] === "fill";
  if (along === 0 || box.rest || size[1] < 0 || !isWide) {
    return undefined;
  }
  return Math.max(size[1], isHollow(row) ? 0 : row.look.padY * 2) + look.gap;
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
};

/** Whether what is inside of it can be longer than the box. */
export const isScroller = ({ scrolls }: Cell): boolean => scrolls;
/** Whether it opens at its end. It hangs there from then on, and whatever doesn't fit lies before its beginning. */
export const isHanging = (cell: Cell): boolean =>
  isScroller(cell) && cell.box.scrolls === "from the end";
/** Whether a box stands in one of those. Then its last rows are the ones that one sees first. */
export const isInHanging = ({ cells, scrollers }: Cells, { place }: Cell): boolean =>
  place > 0 && isHanging(cells[scrollers[place - 1] ?? 0] as Cell);
/** Whether it's a field for many lines. When there are more of them than fit, they roll in it. */
export const isRolling = ({ rolls }: Cell): boolean => rolls !== undefined;
/** Whether one sees words in it that stand on the page. In a field, somebody types them, and a picture's are only heard. */
export const showsWords = ({ box, holds, rows }: Cell): boolean =>
  !rows && !holds && box.kind !== "field" && !isPicture(box.kind);
/** Both of these move what is in them, and cut it off at their edges. */
const hasPlace = (cell: Cell): boolean => isScroller(cell) || isRolling(cell);
/** Whether its padding stands one step further in. No other box gets smaller than its padding. */
export const isHollow = (cell: Cell): boolean => cell.isShared || hasPlace(cell);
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
export const isBlock = ({ rows, along, box }: Cell): boolean =>
  rows !== undefined && along === 1 && box.rest !== true;
/**
 * Whether a browser draws it after the other boxes. One only sees that where there's too little room,
 * and boxes come to lie over each other.
 */
export const isRaised = (cell: Cell): boolean => {
  const isSwitch = cell.box.kind === "toggle" && !cell.holds;
  return cell.carries || cell.rows !== undefined || isScroller(cell) || isSwitch || isFace(cell);
};
/** The least a box gets in one direction, when the drawing gives it no size there. */
export const leastOf = ({ size, holds, look, least = 0, tall = 0 }: Cell, way: Way): number =>
  size[way] >= 0
    ? 0
    : Math.max(way === 0 ? 0 : tall, holds ? least : way === 0 ? look.wide : look.high);

/** Whether somebody can use a box, or something in it. A button can be a part from elsewhere. */
const canBeUsed = (tree: Tree, box: Box): boolean => hasIn(tree, box, ({ kind }) => isUsed(kind));
const holdsUsed = (tree: Tree, { needed, inside }: Node): boolean =>
  needed !== undefined && inside.some(({ box }) => canBeUsed(tree, box));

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
  box.example ? "" : (box.words ?? (isPart(box.kind) ? nameOf(box) : ""));

/** Kinds that show words of their own, or that somebody can use. */
const SPEAKS = new Set<Kind | undefined>([
  "title",
  "text",
  "button",
  "link",
  "field",
  "toggle",
  ...BACK_END,
]);
/** A box narrower than this has no room for its name. */
const TINY = 40;
/**
 * Without a size, a picture is as small as an icon. But it's large when it takes the rest, when it's high in a column
 * that it fills, and when it covers what it lies over.
 */
const isIcon = ({ box: { kind, rest, high = 0, over, at }, isWide }: Named): boolean => {
  const isHigh = rest || high >= TINY || (over !== undefined && sitsAt(at, 1) === "fill");
  return kind === "picture" && !(isWide && isHigh);
};
/** `isWide`: it's as wide as the one around it leaves room for. `isBeside`: it lies on top and stands at another box. */
type Named = Seen & { readonly isWide: boolean; readonly isBeside: boolean };
function namedAt(seen: Named, isPage: boolean): Cell["named"] {
  const { box, holds, isBare, isInLow, isBeside } = seen;
  const { kind, words, many, over, at, wide } = box;
  if (holds) {
    const isAtTop = over !== undefined && !isBeside && ["fill", "start"].includes(sitsAt(at, 1));
    return many || isInLow || isBare || isPage ? undefined : isAtTop ? "top" : "edge";
  }
  if (words !== undefined || SPEAKS.has(kind)) {
    return undefined;
  }
  const isTiny = wide === undefined ? isIcon(seen) : wide < TINY;
  return isTiny ? undefined : "middle";
}
