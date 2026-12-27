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
  /** So far beside words, it still takes them, in pixels of the page. Beside a box, it's half as far. */
  readonly reach: number;
  /** A name is a handle, so it's at least so large. */
  readonly least: Pick<Rect, "wide" | "high">;
  /** In an empty box that is no larger than this, nobody draws. So a hand can take it anywhere. */
  readonly room: Pick<Rect, "wide" | "high">;
  /** In a long one somebody does from so many pixels on, across it: in a bar or a rail, but not in a line of text. */
  readonly bar: number;
}

export function under(laid: Laid, hand: Point, lettering: Lettering, aim: Aim): Under | undefined {
  const { page, part } = laid;
  // What was drawn last lies on top.
  for (const cell of [...page.cells].reverse()) {
    if (!part.isThere[cell.at] || cell.isBare) {
      continue;
    }
    const label = labelOf(part, cell, lettering);
    if (label && holds(handleOf(label, rectOf(part, cell.at), aim), hand)) {
      return { path: takenAs(laid, cell), isThing: true };
    }
    const { rect, reach, isRoom } = bodyOf(laid, cell, aim);
    if (holds(rect, hand, reach)) {
      return { path: takenAs(laid, cell), isThing: !isRoom || isRepeated(laid, cell) };
    }
  }
  return undefined;
}
interface Body {
  readonly rect: Rect;
  /** So far beside it, it still counts. */
  readonly reach: number;
  /** One draws in there. */
  readonly isRoom: boolean;
}
/** What one sees of a box, besides its name. */
function bodyOf(laid: Laid, cell: Cell, aim: Aim): Body {
  const { reach } = aim;
  const own = rectOf(laid.part, cell.at);
  const isOpen = canHold(cell);
  if (!isOpen && cell.look.fill % 256 === 0) {
    return { rect: pictureOf(laid, cell.at), reach, isRoom: false };
  }
  const isRoom = isOpen && (cell.holds || cell.up < 0 || isLarge(own, aim));
  // Right beside a box, somebody draws the next one.
  return { rect: own, reach: isRoom ? 0 : reach / 2, isRoom };
}
/** Whether somebody would draw in an empty box. */
function isLarge({ wide, high }: Rect, { room, bar }: Aim): boolean {
  const isLong = Math.max(wide, high) > room.wide * 2;
  return isLong ? Math.min(wide, high) > bar : wide > room.wide && high > room.high;
}
/**
 * Around the name of a box, but never so large that nobody could draw in the box any more. Below a name on an
 * edge, somebody draws in the corner of the box.
 */
function handleOf({ rect }: Label, box: Rect, { reach, least }: Aim): Rect {
  const wide = Math.min(Math.max(rect.wide + reach * 2, least.wide), box.wide * 0.6);
  const high = Math.min(
    Math.max(rect.high + reach * 2, least.high),
    Math.max(rect.high, box.high * 0.5),
  );
  const [x, y] = [rect.x + rect.wide / 2, rect.y + rect.high / 2];
  const below = rect.y < box.y ? rect.high / 2 : high / 2;
  return { x: x - wide / 2, y: y - high / 2, wide, high: high / 2 + below };
}
const isRepeated = (laid: Laid, cell: Cell): boolean =>
  pathOf(laid.page, cell.at) !== takenAs(laid, cell);
/** What stands in a part that is used again can't be taken alone. So that's the whole part. */
export function takenAs({ page, tree }: Laid, cell: Cell): string {
  const path = pathOf(page, cell.at);
  return entryAt(tree, path) || cell.up < 0
    ? path
    : takenAs({ page, tree } as Laid, cellAt(page, cell.up));
}
