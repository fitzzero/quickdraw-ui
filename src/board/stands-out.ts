// How high the boxes of a page on a board stand, and which of them stand turned. No code says there what somebody can press.
// So beside buttons and the like, that's whatever an arrow of the drawing begins at.
import { frontsOn, namesOf } from "#board/in-front";
import { cellAt, isOnlyWords, type Laid, pictureOf, rectOf } from "#board/lay";
import type { BoardRuler } from "#board/letters";
import type { Rect } from "#board/rect";
import { join } from "#bones/address";
import { isPart, type Tree } from "#bones/tree";
import { hasBox } from "#engine/colors";
import type { Part } from "#engine/given";
import { type Askew, type Front, type Heights, heightsOf } from "#engine/heights";
import type { Cell, Page } from "#engine/page";

interface Known {
  readonly tree: Tree;
  readonly pressed: readonly number[];
  /** What is in front of what. As long as it's the same page, it says the same about that. */
  readonly fronts: readonly Front[];
  readonly heights: Heights;
}
const known = new WeakMap<Page, Known>();

/** As long as all boxes of a page stand as high as before, it's the same object. */
export function heightsOn({ tree, page, part }: Pick<Laid, "tree" | "page" | "part">): Heights {
  const before = known.get(page);
  if (before?.tree === tree) {
    return before.heights;
  }
  const pressed = pressedOn(tree, page);
  const isStill =
    before?.pressed.length === pressed.length && pressed.every((at, k) => at === before.pressed[k]);
  const fronts = before?.fronts ?? frontsOn(tree, page);
  const heights = isStill
    ? before.heights
    : heightsOf(page, new Set(pressed), fronts, askewOn(page, part));
  known.set(page, { tree, pressed, fronts, heights });
  return heights;
}
/** What the drawing says about that: 390 degrees are 30. A page is laid out only once, so they stay as wide as they are. */
const askewOn = ({ cells }: Page, { w }: Part): readonly Askew[] =>
  cells.flatMap(({ at, box: { turned = 0 } }) => {
    const degrees = turned - Math.round(turned / 360) * 360;
    return degrees === 0 ? [] : [{ at, degrees, wide: w[at] ?? 0 }];
  });

/** Where one sees a box from the side. */
export function slabOf(laid: Laid, at: number): Rect {
  const isThick = (heightsOn(laid).thick[at] ?? 0) > 0;
  const { page, part, means } = laid;
  return isThick ? slabFor(part, cellAt(page, at), means.ruler) : pictureOf(laid, at);
}
/**
 * How large a slab is. When there is nothing of a box but words, such as a link, it's only as wide as those, with the
 * room that is around them in the box. `goal` is the page once all boxes have arrived.
 */
export function slabFor(part: Part, cell: Cell, ruler: BoardRuler, goal = part): Rect {
  const rect = rectOf(part, cell.at);
  if (!isOnlyWords(cell) || hasBox(part, cell)) {
    return rect;
  }
  const { padX, middle } = cell.look;
  const lines = ruler.linesOf(goal, cell.at);
  const wide = Math.min(rect.wide, Math.max(0, ...lines.map((line) => line.wide)) + padX * 2);
  return { ...rect, x: rect.x + (middle ? (rect.wide - wide) / 2 : 0), wide };
}

/**
 * The numbers of all boxes that an arrow begins at. When it begins at a part that is used again, or in one, that counts
 * wherever the part is. But nobody presses a whole page, or a part of a back end. And nobody sees a row that nobody drew.
 */
function pressedOn(tree: Tree, { screen, cells }: Page): readonly number[] {
  const starts = startsIn(tree);
  const found: number[] = [];
  /** Where what is in a box is written. In one that repeats a part, that's in there. */
  const inside: string[] = [];
  for (const { at, up, within, box, isBare } of cells) {
    const names = namesOf(tree, within < 0 ? screen : join(inside[within] ?? "", box.name), box);
    inside[at] = names.at(-1) ?? "";
    if (up >= 0 && !isBare && !isPart(box.kind) && names.some((name) => starts.has(name))) {
      found.push(at);
    }
  }
  return found;
}
const startsOf = new WeakMap<Tree, ReadonlySet<string>>();
function startsIn(tree: Tree): ReadonlySet<string> {
  const found = startsOf.get(tree) ?? new Set(tree.arrows.map(({ from }) => from));
  startsOf.set(tree, found);
  return found;
}
