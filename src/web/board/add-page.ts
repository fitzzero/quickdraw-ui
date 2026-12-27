// Puts something on the board itself: a page, or a part of a back end.
import { wordFor } from "#board/labels";
import type { Point, Rect } from "#board/rect";
import type { Thing } from "#board/thing";
import { pageFrom, PHONE } from "#board/view";
import type { Surface } from "#web/board/surface";

/** Selects it, and brings it into sight. Without a thing, it's a page. */
export function addPage(surface: Surface, rect: Rect, thing: Thing): void {
  const { x, y, wide, high } = rect;
  const name = thing === undefined ? "Page" : wordFor(thing);
  // Such a part is as high as what is in it.
  const box =
    thing === undefined
      ? ({ name, kind: "screen", wide, high } as const)
      : { name, kind: thing, ...(wide !== PHONE[0] && { wide }) };
  if (surface.make([{ do: "add", box }], { places: { [name]: [x, y] } })) {
    surface.pick(surface.copy.whereIs(name));
    surface.reveal(rect);
  }
}
/** The same around this point of the board, as large as the last page, or as one that fits the window. */
export function putPage(surface: Surface, [x, y]: Point, thing?: Thing): void {
  const { wide, high } = sizeOfNext(surface, thing);
  addPage(surface, surface.freePlace({ x: x - wide / 2, y: y - high / 2, wide, high }), thing);
}
/** The page that somebody means who pulls this, at the nearest place where it lies on nothing else. */
export const pageOfPull = (surface: Surface, from: Point, to: Point): Rect =>
  surface.freePlace(pageFrom(from, to));
/** So large a part of a back end is, as long as there is nothing in it. */
const EMPTY = { wide: PHONE[0], high: 90 };
function sizeOfNext({ pane, sheets }: Surface, thing: Thing): Pick<Rect, "wide" | "high"> {
  if (thing !== undefined) {
    return EMPTY;
  }
  const last = sheets.all.filter(({ box }) => box.kind === "screen").at(-1);
  const { wide = PHONE[0], high = PHONE[1] } =
    last?.box ?? pageFrom([0, 0], pane.wide < 700 ? [1, 2] : [2, 1]);
  return { wide, high };
}
