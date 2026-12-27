// The pages that lie on the board: how each of them is laid out, where it lies, and what one sees of it
// while something in it is on its way.
import { arrange, type Sized } from "#board/arrange";
import { isShort, type Laid, layPage, type Means, numberOf, rectOf } from "#board/lay";
import { holds, type Point, type Rect } from "#board/rect";
import type { Follow } from "#board/strokes";
import { around, entryAt, find } from "#bones/address";
import { type Box, entriesOf, isSame, type Tree } from "#bones/tree";
import type { Cell } from "#engine/page";
import { type Drawn, newDrawn } from "#engine/part";
import { Glide } from "#web/board/glide";
import type { Sentences } from "#web/board/sentences";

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
  return isShort(sheet.box) && holds({ x: left, y: top + high, wide, high: reach }, [x, y]);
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
): Rect | undefined {
  const sheet = sheetIn(sheets, page);
  const at = sheet ? numberOf(sheet.glide.goal.page, path) : -1;
  if (!sheet?.glide.part.isThere[at]) {
    return undefined;
  }
  const rect = rectOf(sheet.glide.part, at);
  return { ...rect, x: rect.x + sheet.at[0], y: rect.y + sheet.at[1] };
}
/** Whether nobody sees this box yet, because it only opens in a moment. */
export function isAwaited({ sheets }: { readonly sheets: Sheets }, path: string): boolean {
  const glide = sheets.all.find(({ name }) => name === path.split(".")[0])?.glide;
  return glide?.isAwaited(numberOf(glide.goal.page, path)) === true;
}
/** Whether a page still says the same. A stroke makes it another object, also when that changes nothing. */
export const saysSame = (one: Box | undefined, two: Box | undefined): boolean => isSame(one, two);

export class Sheets {
  all: readonly Sheet[] = [];
  private tree: Tree | undefined;
  private means: Means | undefined;

  /**
   * Brings the pages in line with the drawing. Only those that changed are laid out again. With other means,
   * all of them are: another skin, a font that has arrived, or something else on top.
   */
  follow(tree: Tree, means: Means, to: Follow = (path) => path): void {
    const isNew = means !== this.means;
    if (tree !== this.tree || isNew) {
      // A page that got another name is still the same one.
      const before = new Map(this.all.map((sheet) => [to(sheet.name), sheet]));
      this.all = tree.boxes.map((box) => sheetOf(tree, box, means, isNew, before.get(box.name)));
      [this.tree, this.means] = [tree, means];
    }
  }
  get sizes(): readonly Sized[] {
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
    const isStill = sheet && sheet.box === box && areStill(partsIn(tree, sheet.box), sheet.parts);
    const laid = isStill ? sheet.laid : means && layPage(tree, name, means);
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
/** All that is on the board goes to its place. `places` has those that somebody has given to pages. */
export function putAll(
  sheets: Sheets,
  sentences: Sentences,
  places: Iterable<readonly [name: string, at: Point]>,
): void {
  const found = arrange(
    [...sheets.sizes, ...sentences.sizes],
    new Map([...places, ...sentences.places]),
  );
  sheets.put(found);
  sentences.put(found, sheets.all.map(rectOn));
}
function sheetOf(tree: Tree, box: Box, means: Means, isNew: boolean, was?: Sheet): Sheet {
  const parts = partsIn(tree, box);
  if (was && was.box === box && !isNew && areStill(parts, was.parts)) {
    // The rest of the drawing can be another one all the same.
    return { ...was, laid: { ...was.laid, tree } };
  }
  const laid = layPage(tree, box.name, means);
  const own = { name: box.name, box, laid, tops: topsOf(box), parts };
  if (was) {
    was.glide.follow(laid);
    return { ...was, ...own };
  }
  const unknown: Point = [Number.NaN, Number.NaN];
  return { ...own, glide: new Glide(laid), drawn: newDrawn(), place: unknown, at: unknown };
}
const topsOf = (page: Box): readonly string[] =>
  entriesOf(page).flatMap(({ box, path }) =>
    box !== page && box.over !== undefined ? [path] : [],
  );
/** Whether nobody has changed any of these parts since. */
const areStill = (parts: readonly Box[], before: readonly Box[]): boolean =>
  parts.length === before.length && parts.every((one, k) => one === before[k]);
/** The parts that a page repeats, and those that they repeat. They can change without the page that shows them. */
function partsIn(tree: Tree, page: Box): readonly Box[] {
  const found = new Set<Box>();
  const walk = (box: Box): void => {
    const part = box.same === undefined ? undefined : find(tree, box.same).box;
    if (part && !found.has(part)) {
      found.add(part);
      walk(part);
    }
    box.inside?.forEach(walk);
  };
  walk(page);
  return [...found];
}
/** A box in somebody's hand, as a page of its own. So it looks the same there as it did before. */
export function inHand(
  { tree, means }: Laid,
  path: string,
  { wide, high }: Rect,
): Sheet | undefined {
  const before = entryAt(tree, path)?.box;
  if (!before || around(path) === "") {
    return undefined;
  }
  const { rest: _rest, at: _at, over: _over, ...own } = before;
  const box = { ...own, wide: Math.ceil(wide), high: Math.floor(high) };
  const others = tree.boxes.filter(({ name }) => name !== box.name);
  const laid = layPage({ boxes: [box, ...others], arrows: [] }, box.name, means);
  const sheet = { name: box.name, box, laid, tops: [], parts: [], glide: new Glide(laid) };
  return { ...sheet, drawn: newDrawn(), place: NOWHERE, at: NOWHERE, isHeld: true };
}
