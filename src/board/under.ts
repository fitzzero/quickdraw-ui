// What is below a hand on a page. It takes whatever can be seen: words, pictures, and a box by its name.
// Everywhere else is free room, and there it draws.
import { entryAt } from "#bones/address";
import { canHold } from "#board/home";
import { type Label, labelOf, type Lettering } from "#board/labels";
import { cellAt, type Laid, pathOf, pictureOf, rectOf } from "#board/lay";
import { holds, type Point, type Rect } from "#board/rect";
import type { Cell } from "#engine/page";

export interface Under {
  /** The box there, and never a row that nobody drew. */
  readonly path: string;
  /** The hand would take it. Otherwise it would draw in there. */
  readonly isThing: boolean;
}
/** How a hand hits something. */
export interface Aim {
  /** So far beside it, it still counts, in pixels of the page. */
  readonly reach: number;
  /** A name is a handle, so it's at least so large. */
  readonly least: Pick<Rect, "wide" | "high">;
}

export function under(laid: Laid, hand: Point, lettering: Lettering, aim: Aim): Under | undefined {
  const { page, part } = laid;
  // What was drawn last lies on top.
  for (const cell of [...page.cells].reverse()) {
    const { at, isBare } = cell;
    if (!part.isThere[at] || isBare) {
      continue;
    }
    const label = labelOf(part, cell, lettering);
    if (label && holds(handleOf(label, rectOf(part, at), aim), hand)) {
      return { path: takenAs(laid, cell), isThing: true };
    }
    const isRoom = canHold(cell) && (cell.holds || cell.up < 0 || isLarge(rectOf(part, at), aim));
    const seen = canHold(cell) || cell.look.fill % 256 > 0 ? rectOf(part, at) : pictureOf(laid, at);
    if (holds(seen, hand, isRoom ? 0 : aim.reach)) {
      return { path: takenAs(laid, cell), isThing: !isRoom || isRepeated(laid, cell) };
    }
  }
  return undefined;
}
/** Whether a hand could draw in an empty box. In a smaller one, it takes the box, wherever it is on that. */
const isLarge = ({ wide, high }: Rect, { least }: Aim): boolean =>
  wide > least.wide * 1.1 && high > least.high * 1.1;
/** Around the name of a box, but never so large that nobody could draw in the box any more. */
function handleOf({ rect }: Label, box: Rect, { reach, least }: Aim): Rect {
  const wide = Math.min(Math.max(rect.wide + reach * 2, least.wide), box.wide * 0.6);
  const high = Math.min(
    Math.max(rect.high + reach * 2, least.high),
    Math.max(rect.high, box.high * 0.5),
  );
  const [x, y] = [rect.x + rect.wide / 2, rect.y + rect.high / 2];
  return { x: x - wide / 2, y: y - high / 2, wide, high };
}
const isRepeated = (laid: Laid, cell: Cell): boolean =>
  pathOf(laid.page, cell.at) !== takenAs(laid, cell);
/** What stands in a part that is used again can't be taken alone. So that's the whole part. */
function takenAs({ page, tree }: Laid, cell: Cell): string {
  const path = pathOf(page, cell.at);
  return entryAt(tree, path) || cell.up < 0
    ? path
    : takenAs({ page, tree } as Laid, cellAt(page, cell.up));
}
