// The pages that lie on the board: how each of them is laid out, where it lies, and what one sees of it
// while something in it is on its way.
import { arrange } from "#board/arrange";
import { type Laid, layPage, type Means, rectOf } from "#board/lay";
import type { Point, Rect } from "#board/rect";
import { around, entryAt } from "#bones/address";
import { type Box, entries, type Tree } from "#bones/tree";
import { type Drawn, newDrawn } from "#engine/part";
import { Glide } from "#web/board/glide";

/** One page. */
export interface Sheet {
  readonly name: string;
  readonly box: Box;
  readonly laid: Laid;
  readonly glide: Glide;
  readonly drawn: Drawn;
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

export class Sheets {
  all: readonly Sheet[] = [];
  private tree: Tree | undefined;
  private means: Means;
  constructor(means: Means) {
    this.means = means;
  }
  /** With another skin, or when a font has arrived, everything is laid out again. */
  renew(means: Means): void {
    this.means = means;
    const { tree } = this;
    this.tree = undefined;
    if (tree) {
      this.follow(tree, new Map(this.all.map(({ name, place }) => [name, place])), undefined, true);
    }
  }
  /** Brings the pages in line with the drawing. Only those that changed are laid out again. */
  follow(
    tree: Tree,
    places: ReadonlyMap<string, Point>,
    moved: ReadonlyMap<string, string> = new Map(),
    isNew = false,
  ): void {
    if (tree !== this.tree) {
      // A page that got another name is still the same one.
      const before = new Map(this.all.map((sheet) => [moved.get(sheet.name) ?? sheet.name, sheet]));
      this.all = tree.boxes.map((box) => this.sheetOf(tree, box, before.get(box.name), isNew));
      this.tree = tree;
    }
    const sizes = this.all.map(({ name, laid }) => ({ ...rectOf(laid.part, 0), name }));
    const found = arrange(sizes, places);
    for (const sheet of this.all) {
      const place = found.get(sheet.name) ?? NOWHERE;
      if (Number.isNaN(sheet.at[0])) {
        sheet.at = place;
      }
      sheet.place = place;
    }
  }
  private sheetOf(tree: Tree, box: Box, was: Sheet | undefined, isNew: boolean): Sheet {
    if (was && was.box === box && !isNew && !repeats(box)) {
      // The rest of the drawing can be another one all the same.
      return { ...was, laid: { ...was.laid, tree } };
    }
    const laid = layPage(tree, box.name, this.means);
    const own = { name: box.name, box, laid };
    if (was) {
      was.glide.follow(laid);
      return { ...was, ...own };
    }
    const unknown: Point = [Number.NaN, Number.NaN];
    return { ...own, glide: new Glide(laid), drawn: newDrawn(), place: unknown, at: unknown };
  }
}
/** A part used again can change without the page that shows it. */
const repeats = (box: Box): boolean =>
  entries({ boxes: [box], arrows: [] }).some((entry) => entry.box.same !== undefined);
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
  const sheet = { name: box.name, box, laid, glide: new Glide(laid), drawn: newDrawn() };
  return { ...sheet, place: NOWHERE, at: NOWHERE, isHeld: true };
}
