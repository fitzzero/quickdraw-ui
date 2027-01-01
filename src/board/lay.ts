// One page of a board, laid out. No code gives anything to it, so every box says what the drawing
// says, or else its own name.
import { entryAt } from "#bones/address";
import { leastOf, type Sits, sitsAt } from "#bones/place";
import { type Box, hasOwnSize, isPart, type Tree } from "#bones/tree";
import type { BoardRuler } from "#board/letters";
import type { Rect } from "#board/rect";
import { cellAt, insideOf, type Looking, pathOf, rectOf, shownOn } from "#board/shown";
import type { Part } from "#engine/given";
import { further, layOut } from "#engine/layout";
import type { Cell, Page } from "#engine/page";
import type { Skin } from "#skin/skin";

export {
  cellAt,
  insideOf,
  isAgain,
  isAsTable,
  numberOf,
  pathOf,
  rectOf,
  saidOfColumn,
  stateAt,
  statesAt,
  tableOf,
} from "#board/shown";
export { leastOf, PART_WIDE } from "#bones/place";

/** What it takes to show a page: how boxes look, how big words are, and what somebody looks at. */
export interface Means extends Looking {
  readonly skin: Skin;
  readonly ruler: BoardRuler;
  /** How large a page is at least. Without this, it's only what the box says itself. */
  readonly least?: (box: Box) => Least;
}
/** How large a page is at least. It can still grow with what is in it. */
export interface Least {
  readonly wide: number;
  readonly high: number;
  /** For a part, the page that says how wide it is, and the one that says how high. A number of its own counts more. */
  readonly page?: readonly [wide: string, high: string | undefined];
}
/** A page with the place and the size of every box. */
export interface Laid {
  readonly tree: Tree;
  readonly page: Page;
  readonly part: Part;
  readonly means: Means;
  readonly least: Least;
}

/** Whether a page is only as high as what is in it. So it grows with every box, and there is no free room in it. */
export const isShort = ({ least }: Pick<Laid, "least">): boolean => least.high === 0;

const TITLE = { size: 13, weight: 600, line: 18 } as const;

/** Lays out one page. It's at least as big as its screen, and grows with what is in it. */
export function layPage(tree: Tree, screen: string, means: Means): Laid {
  const top = tree.boxes.find(({ name }) => name === screen);
  if (!top) {
    throw new Error(`no page is called "${screen}"`);
  }
  const [page, part] = shownOn(tree, top, means);
  const cell = cellAt(page, 0);
  // One that shows another page is as big as that one, unless it says something else.
  const least = means.least?.(cell.box) ?? leastOf(cell.box);
  const canWiden = isPart(cell.box.kind) && cell.size[0] < 0;
  const nameWide = canWiden
    ? Math.ceil(
        means.ruler.wideOf(cell.box.name, { ...means.skin.words, ...TITLE }) + cell.look.padX * 2,
      )
    : 0;
  layOut(part, means.ruler, {
    wide: Math.max(least.wide, nameWide),
    high: least.high,
    isLeast: true,
    canWiden,
  });
  return { tree, page, part, means, least };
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

/** Whether it has a size by itself. An empty box and a picture have none. */
export const hasContent = ({ box: { kind }, holds }: Cell): boolean =>
  holds || hasOwnSize(kind) || isPart(kind);
/** Where a box sits by its own words. A small one in a row says nothing about standing in its middle. */
export const saidBy = ({ box, sits }: Cell): Cell["sits"] =>
  sits[1] === "middle" && sitsAt(box.at, 1) === "fill" ? [sits[0], "fill"] : sits;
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
