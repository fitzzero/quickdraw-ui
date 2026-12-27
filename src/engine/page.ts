// A screen in a skin, made ready to run: one flat list of its boxes, with everything about each
// that never changes. It's worked out once. The twin, the layout and the painter walk this list
// and read nothing else.
import { find, insideOf, partOf, whole } from "#bones/address";
import { isUndrawn } from "#bones/names";
import { type Needed, needs } from "#bones/needs";
import { isSmall, type Sits, sitsAt, type Way } from "#bones/place";
import { BACK_END, type Box, entries, isPart, isUsed, type Kind, type Tree } from "#bones/tree";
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
  /**
   * Where its name stands: on its edge, below its edge when that lies at the edge of what is
   * around it, or in the middle of a box that shows nothing else.
   */
  readonly named?: "edge" | "top" | "middle" | undefined;
  /** The size that the drawing gives it, or -1. */
  readonly size: readonly [wide: number, high: number];
  /** So large it is at least, although it holds others. On a board, all of those can be hidden. */
  readonly least?: number;
  /** Where nothing is said, a small box in a row stands in the middle. */
  readonly sits: readonly [across: Sits, down: Sits];
  /** In which box that scrolls it stands: 0 in none, else its number in `scrollers` and one more. */
  readonly place: number;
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
  /** The boxes that scroll, by their number. */
  readonly scrollers: readonly number[];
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
  const around = {
    ...{ depth: 0, place: 0, isInOver: false, isInLow: false },
    ...{ isShared: false, isWide: true, isInRow: false },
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

/** A box while the list is made. */
interface Node {
  readonly box: Box;
  /** The same with all that it has from the part that it repeats. */
  readonly whole: Box;
  readonly needed: Needed | undefined;
  readonly scope: number;
  /** The one it's written in. */
  readonly within?: Node | undefined;
  readonly inside: Node[];
  /** What lies over it, wherever that is written. */
  readonly over: Node[];
  /** Its number in the list, once it has one. */
  at: number;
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
}

/** The boxes of a screen, or of one row: as they're written, then what lies over what, then in line. */
function listOf(book: Book, first: Box, code: Needed | undefined, around: Around): Cells {
  const { nodes, objects } = read(book.tree, first, code);
  const [root] = nodes;
  for (const node of nodes) {
    if (node.whole.over !== undefined && node !== root) {
      const { box } = find(book.tree, node.whole.over);
      // On another screen, that can be a part which is used again there. Or it isn't there, and the page carries it.
      const carrier =
        nodes.find((one) => one.box === box) ??
        nodes.find((one) => partOf(book.tree, one.box) === box);
      (carrier && canCarry(carrier.box) ? carrier : root).over.push(node);
    }
  }
  const cells: Draft[] = [];
  lineUp(book, cells, root, { ...around, place: 0 });
  for (const { at, within } of nodes) {
    const cell = cells[at];
    if (cell) {
      cell.within = within?.at ?? -1;
    }
  }
  const scopes = objects.map(({ up, key, node }) => ({ up, key, cell: node.at }));
  const reach = Math.max(...cells.map(({ look }) => look.reach ?? 0));
  return { cells, scopes, scrollers: cells.filter(isScroller).map(({ at }) => at), reach };
}
type Draft = { -readonly [K in keyof Cell]: Cell[K] };

/** Something can lie over a screen and over a plain box. A button has no place for it. */
const canCarry = ({ kind }: Box): boolean => kind === undefined || kind === "screen";

interface Read {
  readonly nodes: readonly [Node, ...Node[]];
  /** The objects of `fill`, each after the one it stands in. */
  readonly objects: readonly { readonly up: number; readonly key: string; readonly node: Node }[];
}
/** The boxes in the order in which they're written, and which of them have an object of their own. */
function read(tree: Tree, first: Box, code: Needed | undefined): Read {
  const root: Node = { ...fresh(tree, first), needed: code, scope: 0 };
  const nodes: [Node, ...Node[]] = [root];
  const objects = [{ up: -1, key: "", node: root }];
  const walk = (node: Node, known: readonly Needed[]): void => {
    for (const box of insideOf(tree, node.box)) {
      const needed = known.find(({ entry }) => entry.box === box);
      const isOwn = needed?.group === "part" || needed?.group === "on top";
      const scope = isOwn ? objects.length : node.scope;
      const kid: Node = { ...fresh(tree, box), needed, scope, within: node };
      nodes.push(kid);
      if (isOwn) {
        objects.push({ up: node.scope, key: needed.key, node: kid });
      }
      if (kid.whole.over === undefined) {
        node.inside.push(kid);
      }
      if (!isList(kid)) {
        walk(kid, isOwn ? needed.inside : known);
      }
    }
  };
  walk(root, code?.inside ?? []);
  return { nodes, objects };
}
/** Whether code gives it rows. */
const isList = ({ needed }: Node): boolean => needed?.group === "rows";
const fresh = (tree: Tree, box: Box): Pick<Node, "box" | "whole" | "inside" | "over" | "at"> => ({
  ...{ box, whole: whole(tree, box) },
  inside: [],
  over: [],
  at: -1,
});

/** Puts a box into the list, then what is inside of it, and last what lies over it. */
function lineUp(book: Book, cells: Draft[], node: Node, around: Around, parent?: Cell): void {
  const cell = cellOf(book, node, cells.length, around, parent);
  node.at = cell.at;
  const isWide = around.isWide && fillsAcross(cell, parent);
  if (parent && isList(node)) {
    const rows = listOf(book, node.box, node.needed, { ...around, isShared: false, isWide });
    cells.push(wholeList(cell, rows, parent, around.isWide));
    return;
  }
  cells.push(cell);
  const rests = node.inside.filter(({ box }) => box.rest).length;
  const inner = {
    depth: around.depth + (cell.isBare ? 0 : 1),
    place: isScroller(cell) ? cells.filter(isScroller).length : around.place,
    isInOver: around.isInOver || cell.box.over !== undefined,
    isInLow: (around.isInLow || isLow(cell, book.skin)) && !cell.box.scrolls,
    isShared: false,
    isWide: isWide || cell.size[0] >= 0,
    isInRow: cell.along === 0,
  };
  for (const kid of node.inside) {
    lineUp(book, cells, kid, { ...inner, isShared: rests > 1 && kid.box.rest === true }, cell);
  }
  for (const kid of node.over) {
    // What lies over a box that scrolls stays where it is.
    lineUp(book, cells, kid, { ...inner, place: around.place, isInLow: false }, cell);
  }
  cell.end = cells.length;
}
/** Whether a box is as wide as the one around it leaves room for, whatever is in it. */
function fillsAcross({ box, sits }: Pick<Cell, "box" | "sits">, around: Cell | undefined): boolean {
  const isInRow = around?.along === 0 && box.over === undefined;
  return !around || (isInRow ? box.rest === true : sits[0] === "fill");
}
/** A row lower than this has room for two lines of text, but not for names and wide margins. */
const LOW = 100;
const isLow = ({ along, size: [, high] }: Cell, { larger = 1 }: Skin): boolean =>
  along === 0 && high >= 0 && high < LOW * larger;

function cellOf(book: Book, node: Node, at: number, around: Around, parent?: Cell): Draft {
  const { tree, skin, paths } = book;
  const [part, box] = [partOf(tree, node.box), node.whole];
  const holds = node.inside.length + node.over.length > 0;
  const addresses = [part, node.box].map((one) => paths.get(one) ?? one.name);
  const isPage = !parent && box.kind === "screen";
  // The first box of a page is always to be seen.
  const isBare = holds && parent !== undefined && isUndrawn(box);
  const seen = { box, holds, isBare, addresses, ...around };
  // Where many things lie on top, the whole list has the place, and each of them fills it.
  const place = !parent && box.over !== undefined ? undefined : box.at;
  const sits = [sitsAt(place, 0), sitsDown(box, sitsAt(place, 1), holds, around)] as const;
  const isWide = fillsAcross({ box, sits }, parent);
  return {
    id: book.next(),
    at,
    end: at + 1,
    up: parent?.at ?? -1,
    within: -1,
    box,
    look: lookOf(skin, seen),
    along: box.row ? 0 : 1,
    holds,
    isBare,
    holdsUsed: holdsUsed(tree, node),
    carries: node.over.length > 0,
    isShared: around.isShared,
    isDialog: parent?.box.kind === "screen" && takesOver(box, sits) && canBeUsed(tree, part),
    named: skin.names && namedAt({ ...seen, isWide }, isPage),
    size: isPage ? NO_SIZE : sizeOf(box, skin),
    sits,
    place: around.place,
    needed: node.needed,
    scope: node.scope,
  };
}
/**
 * Whether something on top stands in the middle, or all along a side as a drawer does. A toast at an edge, and a
 * menu in a corner or beside its button, leave the page as it is.
 */
const takesOver = ({ over, near }: Box, [across, down]: Cell["sits"]): boolean =>
  over !== undefined &&
  near === undefined &&
  (down === "fill" || (down === "middle" && across === "middle"));
/** What one presses isn't stretched to the height of a row. It stands in the middle of that. */
const sitsDown = (box: Box, says: Sits, holds: boolean, { isInRow }: Around): Sits =>
  says === "fill" && isInRow && isSmall(box, holds) ? "middle" : says;
const NO_SIZE = [-1, -1] as const;
/** What holds words grows with them. */
const sizeOf = ({ kind, wide = -1, high = -1 }: Box, { larger = 1 }: Skin): Cell["size"] => [
  wide,
  high < 0 || kind === "picture" || kind === "model" ? high : Math.round(high * larger),
];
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
    ...{ holds: false, carries: false },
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
  // No box gets smaller than its padding, unless that stands one step further in.
  return Math.max(size[1], isScroller(row) ? 0 : row.look.padY * 2) + look.gap;
}
const NOTHING = {
  ...{ padY: 0, padX: 0, lead: 0, line: 0, round: 0, wide: 0, high: 0 },
  ...{ fill: 0, edge: 0, crossed: false },
};

/** Whether what is inside of it can be longer than the box. It scrolls the way its boxes follow each other. */
export const isScroller = ({ box, holds }: Cell): boolean => box.scrolls === true && holds;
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
export const leastOf = ({ size, holds, look, least = 0 }: Cell, way: Way): number =>
  size[way] >= 0 ? 0 : holds ? least : way === 0 ? look.wide : look.high;

const canBeUsed = (tree: Tree, box: Box): boolean =>
  isUsed(box.kind) || insideOf(tree, box).some((kid) => canBeUsed(tree, kid));
const holdsUsed = (tree: Tree, { needed, inside }: Node): boolean =>
  needed !== undefined && inside.some(({ box }) => canBeUsed(tree, box));

/** What a box shows as its name. A part of a back end also says what it is. */
export const nameOf = ({ name, kind }: Box): string => (isPart(kind) ? `${name} · ${kind}` : name);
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
/** `isWide`: it's as wide as the one around it leaves room for. */
type Named = Seen & { readonly isWide: boolean };
function namedAt(seen: Named, isPage: boolean): Cell["named"] {
  const { box, holds, isBare, isInLow } = seen;
  const { kind, words, many, over, at, wide } = box;
  if (holds) {
    const isAtTop = over !== undefined && ["fill", "start"].includes(sitsAt(at, 1));
    return many || isInLow || isBare || isPage ? undefined : isAtTop ? "top" : "edge";
  }
  if (words !== undefined || SPEAKS.has(kind)) {
    return undefined;
  }
  const isTiny = wide === undefined ? isIcon(seen) : wide < TINY;
  return isTiny ? undefined : "middle";
}
