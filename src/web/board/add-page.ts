// Puts something on the board itself: a page, or a part of a back end.
import { wordFor } from "#board/labels";
import { between, type Point, type Rect } from "#board/rect";
import type { Thing } from "#board/thing";
import { pageFrom, PHONE } from "#board/view";
import type { Over } from "#web/board/over";
import type { Surface } from "#web/board/surface";

/** So large a part of a back end is, as long as there is nothing in it. It's never less wide than this. */
const [EMPTY, LEAST] = [{ wide: PHONE[0], high: 90 }, 120];

/** Selects it, and brings it into sight. Without a thing, it's a page. Says what it's called now. */
export function addPage(surface: Surface, rect: Rect, thing: Thing): string | undefined {
  const { x, y, wide, high } = rect;
  const name = thing === undefined ? "Page" : wordFor(thing);
  // Such a part is as high as what is in it.
  const box =
    thing === undefined
      ? ({ name, kind: "screen", wide, high } as const)
      : { name, kind: thing, ...(wide !== PHONE[0] && { wide }) };
  if (!surface.make([{ do: "add", box }], { places: { [name]: [x, y] } })) {
    return undefined;
  }
  const page = surface.copy.whereIs(name);
  surface.pick(page);
  // A part of a back end is small, and stands among others.
  surface.reveal(rect, thing === undefined ? undefined : 0);
  return page;
}
/** Where the next one would be around this point of the board, at the nearest place where it lies on nothing else. */
export function placeOfNext(surface: Surface, [x, y]: Point, thing: Thing): Rect {
  const { wide, high } = sizeOfNext(surface, thing);
  return surface.freePlace({ x: x - wide / 2, y: y - high / 2, wide, high });
}
/** What somebody means who pulls this, at such a place as well: a page for a phone or a desk, or a part so wide. */
export function pageOfPull(surface: Surface, from: Point, to: Point, thing: Thing): Rect {
  const { x, y, wide } = between(from, to);
  return surface.freePlace(
    thing === undefined
      ? pageFrom(from, to)
      : { x, y, wide: Math.round(Math.max(LEAST, wide)), high: EMPTY.high },
  );
}
/** Its outline, before it's there. */
export function showPage(over: Over, page: Rect): void {
  const { hand } = over.tint;
  over.box(page, { edge: hand, fill: (hand & 0xffffff00) | 0x14, round: 8 * over.view.zoom });
}
/** A page is as large as the last one, or as one that fits the window. */
function sizeOfNext({ pane, sheets }: Surface, thing: Thing): Pick<Rect, "wide" | "high"> {
  if (thing !== undefined) {
    return EMPTY;
  }
  const last = sheets.all.filter(({ box }) => box.kind === "screen").at(-1);
  const { wide = PHONE[0], high = PHONE[1] } =
    last?.box ?? pageFrom([0, 0], pane.wide < 700 ? [1, 2] : [2, 1]);
  return { wide, high };
}
