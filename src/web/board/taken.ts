// What a bubble leaves alone: words and pictures, the names above the pages, sentences, and whatever stands in the corners of
// the window. All of it is where one sees it from here.
import { center, common, type Point, type Rect } from "#board/rect";
import { thingsOn } from "#board/spot";
import { rectOnPane } from "#board/view";
import { heightOn, rectSeen } from "#web/board/lifted";
import { rectOn } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** So high is the name above a page, with the room below it. */
export const TITLE = 26;

/** Only the pages in this part of the window count, and what is on them. */
export function takenIn(
  surface: Surface,
  room: Rect,
  signs: readonly HTMLElement[],
): { readonly pages: readonly Rect[]; readonly things: readonly Rect[] } {
  const { sheets, sentences, pane, view, camera } = surface;
  const flat = (rect: Rect, from?: Point): Rect => rectOnPane(view, pane, rect, from);
  const pages: Rect[] = [];
  // From afar, a sentence is larger than it is.
  const things = sentences.from(view.zoom).map(({ rect }) => rectSeen(surface, flat(rect), 0));
  for (const { offsetLeft: x, offsetTop: y, offsetWidth, offsetHeight } of signs) {
    things.push(...(offsetWidth > 0 ? [{ x, y, wide: offsetWidth, high: offsetHeight }] : []));
  }
  const die = surface.die();
  things.push(...(die ? [die] : []));
  for (const sheet of sheets.all) {
    const own = flat(rectOn(sheet));
    const above = { ...own, y: own.y - TITLE, high: own.high + TITLE };
    const page = rectSeen(surface, above, 0);
    if (common(page, room) > 0) {
      pages.push(page);
      things.push(rectSeen(surface, { ...above, high: TITLE }, 0));
      for (const one of thingsOn(sheet.laid)) {
        const height = camera ? heightOn(sheet, [center(one, 0), center(one, 1)]) : 0;
        things.push(rectSeen(surface, flat(one, sheet.place), height));
      }
    }
  }
  return { pages, things };
}
