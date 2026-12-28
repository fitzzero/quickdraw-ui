// Puts something on the board itself: a page, or a part of a back end.
import { wordFor } from "#board/labels";
import { PART_WIDE } from "#board/lay";
import { between, type Point, type Rect } from "#board/rect";
import type { Thing } from "#board/thing";
import { pageFrom, PHONE } from "#board/view";
import type { Over } from "#web/board/over";
import type { Surface } from "#web/board/surface";

/** So large a part of a back end is, as long as there is nothing in it. It's never less wide than this. */
const EMPTY = { wide: PART_WIDE, high: 90 };

/** Selects it, and brings it into sight. Without a thing, it's a page. Says what it's called now. */
export function addPage(surface: Surface, rect: Rect, thing: Thing): string | undefined {
  const { x, y, wide, high } = rect;
  const name = thing === undefined ? "Page" : wordFor(thing);
  // Such a part is as high as what is in it.
  const box =
    thing === undefined
      ? ({ name, kind: "screen", wide, high } as const)
      : { name, kind: thing, ...(wide !== PART_WIDE && { wide }) };
  if (!surface.make([{ do: "add", box }], { places: { [name]: [x, y] } })) {
    return undefined;
  }
  const page = surface.copy.whereIs(name);
  surface.pick(page);
  // A part of a back end is small, and stands among others.
  surface.reveal(rect, thing === undefined ? undefined : 0);
  return page;
}
/** What somebody means who presses at this point of the board: the next one, around that. */
export function nextAround(surface: Surface, [x, y]: Point, thing: Thing): Rect {
  const { wide, high } = sizeOfNext(surface, thing);
  return { x: x - wide / 2, y: y - high / 2, wide, high };
}
/** The same for whoever pulls: a page for a phone or a desk, or a part so wide. */
export function pageOfPull(from: Point, to: Point, thing: Thing): Rect {
  const { x, y, wide } = between(from, to);
  return thing === undefined
    ? pageFrom(from, to)
    : { x, y, wide: Math.max(PART_WIDE, wide), high: EMPTY.high };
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
