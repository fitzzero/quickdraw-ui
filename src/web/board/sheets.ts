// The pages that lie on the board: how each of them is laid out, where it lies, and what one sees of it
// while something in it is on its way.
import {
  leastOn,
  meansFor,
  openedOn,
  pagesWith,
  partsOn,
  type Shown,
  shownIn,
} from "#board/as-shown";
import { cellAt, isShort, type Laid, layPage, type Means, numberOf, rectOf } from "#board/lay";
import { holds, type Point, type Rect } from "#board/rect";
import { NO_STATES } from "#board/states";
import type { Follow } from "#board/strokes";
import { isIn, whole } from "#bones/address";
import { type Box, entriesOf, isForPages, isSame, type Tree } from "#bones/tree";
import type { Cell } from "#engine/page";
import { type Drawn, newDrawn } from "#engine/part";
import { Glide } from "#web/board/glide";

/** One page. */
export interface Sheet {
  readonly name: string;
  readonly box: Box;
  readonly laid: Laid;
  readonly glide: Glide;
  readonly drawn: Drawn;
  /** The addresses of all that lies on top of it, hidden or not. */
  readonly tops: readonly string[];
  /** The parts of other pages that this one shows. */
  readonly parts: readonly Box[];
  /** It's only a picture of a part, so many times as large, and one sees so much of it, from 0 to 1. */
  readonly picture?: { readonly scale: number; readonly much: number };
  /** It's a box in somebody's hand, and no page. */
  readonly isHeld?: boolean;
  /** Where it belongs on the board, and where one sees it right now. */
  place: Point;
  at: Point;
}
export const NOWHERE: Point = [0, 0];
/** Where a page belongs, with its size. */
export const rectOn = ({ laid, place: [x, y] }: Pick<Sheet, "laid" | "place">): Rect => ({
  ...rectOf(laid.part, 0),
  ...{ x, y },
});

/** The same for a box on it, wherever one still sees that on its way. One that isn't there right now has its page. */
export function homeOf(sheet: Sheet, path: string): Rect {
  const { laid, place } = sheet;
  const at = numberOf(laid.page, path);
  const { x, y, wide, high } = rectOf(laid.part, laid.part.isThere[at] ? at : 0);
  return { x: x + place[0], y: y + place[1], wide, high };
}

/** Whether a point is right below a page that is only as high as what is in it. There, its next box begins. */
export function isBelow(sheet: Sheet, [x, y]: Point, reach: number): boolean {
  const { wide, high } = rectOn(sheet);
  const [left, top] = sheet.at;
  return isShort(sheet.laid) && holds({ x: left, y: top + high, wide, high: reach }, [x, y]);
}
/** All that one sees on a page, where it is on the board right now. The page itself comes first. */
export const seenOn = ({
  glide: { goal, part },
  at: [x, y],
}: Sheet): readonly { readonly cell: Cell; readonly rect: Rect }[] =>
  goal.page.cells
    .filter(({ at, isBare }) => part.isThere[at] && !isBare)
    .map((cell) => {
      const rect = rectOf(part, cell.at);
      return { cell, rect: { ...rect, x: rect.x + x, y: rect.y + y } };
    });
/** The pages by their names. Another drawing has another list of them. */
const named = new WeakMap<readonly Sheet[], ReadonlyMap<string, Sheet>>();
export function sheetIn({ all }: Pick<Sheets, "all">, name = ""): Sheet | undefined {
  const found = named.get(all) ?? new Map(all.map((sheet) => [sheet.name, sheet]));
  named.set(all, found);
  return found.get(name);
}
/** The same for one box. `page` is the name of its page. */
export function seenRect(
  { sheets }: { readonly sheets: Sheets },
  path: string,
  page = path.split(".")[0],
  find = ({ part }: Laid, at: number): Rect => rectOf(part, at),
): Rect | undefined {
  const sheet = sheetIn(sheets, page);
  const at = sheet ? sheet.glide.numberOf(path) : -1;
  if (!sheet?.glide.part.isThere[at]) {
    return undefined;
  }
  const { goal, part } = sheet.glide;
  const rect = find({ ...goal, part }, at);
  return { ...rect, x: rect.x + sheet.at[0], y: rect.y + sheet.at[1] };
}
/** Whether nobody sees this box yet, because it only opens in a moment. */
export function isAwaited({ sheets }: { readonly sheets: Sheets }, path: string): boolean {
  const glide = sheets.all.find(({ name }) => name === path.split(".")[0])?.glide;
  return glide?.isAwaited(glide.numberOf(path)) === true;
}
/** Whether a page still says the same. A stroke makes it another object, also when that changes nothing. */
export const saysSame = (one: Box | undefined, two: Box | undefined): boolean => isSame(one, two);

export class Sheets {
  all: readonly Sheet[] = [];
  private tree: Tree | undefined;
  private means: Means | undefined;

  /**
   * Brings the pages in line with the drawing. Only those that changed are laid out again, and those on which somebody
   * looks at something else now. With another skin, or a font that has arrived, all of them are.
   */
  follow(tree: Tree, means: Means, to: Follow = (path) => path): void {
    if (tree === this.tree && means === this.means) {
      return;
    }
    const isOther = isNewOn(this.means, means);
    // A page that got another name is still the same one.
    const before = new Map(this.all.map((sheet) => [to(sheet.name), sheet]));
    const made = new Map<string, Sheet>();
    const shown = new Map<string, Shown | undefined>();
    const all = { ...means, least: (box: Box) => leastOn(box, shown.get(box.name)) };
    const make = (box: Box): Sheet => {
      const { name } = box;
      if (isForPages(box) && !shown.has(name)) {
        // How large it is, the pages say that show it. So those come first.
        shown.set(name, shownIn(tree, box, pagesWith(tree, box, partsOf), lay));
      }
      const sheet = made.get(name) ?? sheetOf(tree, box, all, { isOther, was: before.get(name) });
      made.set(name, sheet);
      return sheet;
    };
    const partsOf = (page: Box): readonly Box[] => make(page).parts;
    const lay = (name: string, path?: string): Laid => {
      const { laid } = make(tree.boxes.find((one) => one.name === name) as Box);
      return path === undefined ? laid : openedOn(laid, path);
    };
    this.all = tree.boxes.map(make);
    [this.tree, this.means] = [tree, means];
  }
  get sizes(): readonly (Pick<Rect, "wide" | "high"> & { readonly name: string })[] {
    return this.all.map(({ name, laid }) => {
      const { wide, high } = rectOf(laid.part, 0);
      return { name, wide, high };
    });
  }
  /** How large a page is, in this drawing or in one that somebody only thinks about. */
  sizeOf(name: string, tree: Tree): Omit<Rect, "x" | "y"> {
    const { means } = this;
    const sheet = this.all.find((one) => one.name === name);
    const box = tree.boxes.find((one) => one.name === name);
    const isStill = sheet && sheet.box === box && areStill(partsOn(tree, sheet.box), sheet.parts);
    const laid = isStill ? sheet.laid : means && layPage(tree, name, meansFor(tree, means));
    const { wide, high } = laid ? rectOf(laid.part, 0) : { wide: 0, high: 0 };
    return { wide, high };
  }
  /** Each of them goes to its place. A new one is simply there. */
  put(found: ReadonlyMap<string, Point>): void {
    for (const sheet of this.all) {
      const place = found.get(sheet.name) ?? NOWHERE;
      if (Number.isNaN(sheet.at[0])) {
        sheet.at = place;
      }
      sheet.place = place;
    }
  }
}
/** Whether a page looks different with these other means, although nobody has drawn on it. */
type IsOther = (sheet: Pick<Sheet, "name" | "parts">) => boolean;
function isNewOn(was: Means | undefined, now: Means): IsOther {
  if (was?.skin !== now.skin || was.ruler !== now.ruler) {
    return () => true;
  }
  const both = [was.states ?? NO_STATES, now.states ?? NO_STATES] as const;
  const boxes = both.flatMap((states) =>
    [...states.keys()].filter((path) => both[0].get(path) !== both[1].get(path)),
  );
  const tops = was.over === now.over ? [] : [was.over, now.over];
  // A page that shows a part of another one shows the state that the part has there.
  return ({ name, parts }) =>
    (boxes.length > 0 && parts.length > 0) ||
    [...boxes, ...tops].some((path) => path !== undefined && isIn(path, name));
}
function sheetOf(
  tree: Tree,
  box: Box,
  means: Means,
  { isOther, was }: { readonly isOther: IsOther; readonly was: Sheet | undefined },
): Sheet {
  const { name } = box;
  const parts = partsOn(tree, box);
  const isStill = was?.box === box && !isOther({ name, parts }) && areStill(parts, was.parts);
  if (was && isStill && isAsLarge(was.laid, means)) {
    // The rest of the drawing can be another one all the same.
    return { ...was, laid: { ...was.laid, tree, means } };
  }
  const laid = layPage(tree, box.name, means);
  const own = { name, box, laid, tops: topsOf(tree, box), parts };
  if (was) {
    was.glide.follow(laid);
    return { ...was, ...own };
  }
  const unknown: Point = [Number.NaN, Number.NaN];
  return { ...own, glide: new Glide(laid), drawn: newDrawn(), place: unknown, at: unknown };
}
/** A part can be larger or smaller now where a page shows it. */
const isAsLarge = ({ page, least }: Laid, means: Means): boolean =>
  isSame(least, means.least?.(cellAt(page, 0).box));
const topsOf = (tree: Tree, page: Box): readonly string[] =>
  entriesOf(page).flatMap(({ box, path }) =>
    box !== page && whole(tree, box).over !== undefined ? [path] : [],
  );
/** Whether nobody has changed any of these parts since. */
const areStill = (parts: readonly Box[], before: readonly Box[]): boolean =>
  parts.length === before.length && parts.every((one, k) => one === before[k]);
