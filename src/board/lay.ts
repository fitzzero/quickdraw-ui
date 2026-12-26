// One page of a board, laid out. No code gives anything to it, so every box says what the drawing
// says, or else its own name.
import { entryAt, isIn, join, nameIn } from "#bones/address";
import type { Needed } from "#bones/needs";
import type { Sits } from "#bones/place";
import { type Box, isUsed, type Kind, type Tree } from "#bones/tree";
import type { BoardRuler } from "#board/letters";
import type { Rect } from "#board/rect";
import { newPart, type Part } from "#engine/given";
import { further, layOut } from "#engine/layout";
import { type Cell, isLifted, type Page, prepare, wordsOf } from "#engine/page";
import type { Full, Skin } from "#skin/skin";

/** What it takes to show a page: how boxes look, and how big words are. */
export interface Means {
  readonly skin: Skin;
  readonly ruler: BoardRuler;
  /** The address of what lies on top and is shown right now. Nothing else that lies on top is. */
  readonly over?: string | undefined;
}
/** A page with the place and the size of every box. */
export interface Laid {
  readonly tree: Tree;
  readonly page: Page;
  readonly part: Part;
  readonly means: Means;
}

/** A screen without a size is a phone. */
const PHONE = { wide: 390, high: 844 } as const;

/** Lays out one page. It's at least as big as its screen, and grows with what is in it. */
export function layPage(tree: Tree, screen: string, means: Means): Laid {
  const top = tree.boxes.find(({ name }) => name === screen);
  if (!top) {
    throw new Error(`no page is called "${screen}"`);
  }
  const page = withoutThose(prepare(tree, screen, means.skin, nothingFor(top)));
  const part = newPart(page);
  show(page, part, means.over);
  const { kind, wide = PHONE.wide, high = kind === "screen" ? PHONE.high : 0 } = top;
  layOut(part, means.ruler, { wide, high, isLeast: true });
  return { tree, page, part, means };
}
/** Code gives nothing to a page on a board. Said like this, the engine needn't look the page up. */
const nothingFor = (box: Box): Needed => ({
  ...{ key: box.name, box, entry: { box, path: box.name } },
  ...{ own: [], states: [], isMaybe: false, isOptional: false, inside: [] },
});

// --- rows that nobody drew

export const ROW = "Row";
export const COLUMN = "Column";
const UNDRAWN = new RegExp(`^(?:${ROW}|${COLUMN})(?: \\d+)?$`);
/**
 * When somebody draws beside something, the two get a row. Nobody drew that row, so it has no edge and
 * no name, and takes no room. That ends when somebody gives it a name, a kind or a size.
 */
export const isUndrawn = ({ name, kind, wide, high, same }: Box): boolean =>
  (kind ?? wide ?? high ?? same) === undefined && UNDRAWN.test(name);
const withoutThose = (page: Page): Page => ({
  ...page,
  cells: page.cells.map((cell) =>
    cell.holds && cell.up >= 0 && isUndrawn(cell.box)
      ? { ...cell, look: bare(cell.look), named: undefined }
      : cell,
  ),
});
const bareLooks = new WeakMap<Full, Full>();
function bare(look: Full): Full {
  const known = bareLooks.get(look) ?? { ...look, padX: 0, padY: 0, line: 0, fill: 0, edge: 0 };
  bareLooks.set(look, known);
  return known;
}

// --- what is there, and what it says

function show(page: Page, { isThere, words }: Part, over: string | undefined): void {
  for (const cell of page.cells) {
    const { at, up, box, holds } = cell;
    const isShown = isLifted(cell)
      ? over !== undefined && isIn(over, pathOf(page, at))
      : box.onlyIn === undefined || box.onlyIn === stateOf(page, up);
    isThere[at] = up < 0 || (isThere[up] === true && isShown);
    words[at] = holds ? "" : saysOf(box);
  }
}
/**
 * The state in which a box is shown. As long as something is always in it, that alone is there. Only
 * when nothing is, it shows its first state.
 */
export function stateOf(page: Page, at: number): string | undefined {
  const inside = insideOf(page, at);
  return inside.every(({ box }) => box.onlyIn !== undefined) ? inside[0]?.box.onlyIn : undefined;
}
const saysOf = (box: Box): string => box.words ?? (speaks(box.kind) ? box.name : wordsOf(box));
const speaks = (kind: Kind | undefined): boolean =>
  kind === "title" || kind === "text" || isUsed(kind);

// --- the boxes, by their numbers

export const cellAt = ({ cells }: Page, at: number): Cell => cells[at] as Cell;
export const rectOf = ({ x, y, w, h }: Part, at: number): Rect => ({
  x: x[at] ?? 0,
  y: y[at] ?? 0,
  wide: w[at] ?? 0,
  high: h[at] ?? 0,
});
/** The address of a box. In a part used again, it's the address that the box would have. */
export function pathOf(page: Page, at: number): string {
  const { within, box } = cellAt(page, at);
  return within < 0 ? page.screen : join(pathOf(page, within), box.name);
}
/** The number of the box at this address, or -1. */
export function numberOf(page: Page, path: string): number {
  const name = nameIn(path);
  return page.cells.findIndex(({ at, box }) => box.name === name && pathOf(page, at) === path);
}

/** What stands in a box, shown or not. What lies on top isn't among them. */
export function insideOf(page: Page, at: number): readonly Cell[] {
  const inside: Cell[] = [];
  for (let k = at + 1; k < cellAt(page, at).end; k = cellAt(page, k).end) {
    if (!isLifted(cellAt(page, k))) {
      inside.push(cellAt(page, k));
    }
  }
  return inside;
}

/** One of several boxes that follow each other. */
export interface Kid {
  readonly cell: Cell;
  readonly path: string;
  /** The box as it's written, without the facts of a part that it repeats. */
  readonly box: Box;
  readonly rect: Rect;
  /** Where in the free room it stands, by its own place or by that of one before it. */
  readonly side: Sits;
}
/** What stands in a box and is to be seen there now. */
export function kidsOf({ tree, page, part }: Laid, at: number): readonly Kid[] {
  const { along } = cellAt(page, at);
  let side: Sits = "start";
  return insideOf(page, at).flatMap((cell) => {
    side = further(side, cell.sits[along]);
    const path = pathOf(page, cell.at);
    const box = entryAt(tree, path)?.box;
    const isThere = part.isThere[cell.at] === true && box !== undefined;
    return isThere ? [{ cell, path, box, rect: rectOf(part, cell.at), side }] : [];
  });
}

/** Whether nothing is to be seen of a box but its words. */
export const isOnlyWords = ({ holds, box: { kind } }: Cell): boolean =>
  !holds && (kind === "title" || kind === "text" || kind === "link");
/** Where a box is to be seen. The room beside a short word belongs to its box, but nobody sees that. */
export function pictureOf({ page, part, means }: Laid, at: number): Rect {
  const [cell, rect] = [cellAt(page, at), rectOf(part, at)];
  if (!isOnlyWords(cell)) {
    return rect;
  }
  const { padX, middle } = cell.look;
  const wide = Math.max(0, ...means.ruler.linesOf(part, at).map((line) => line.wide));
  const spare = middle ? (rect.wide - padX * 2 - wide) / 2 : 0;
  return { ...rect, x: rect.x + padX + spare, wide };
}
