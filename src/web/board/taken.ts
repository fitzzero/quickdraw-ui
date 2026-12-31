// What a bubble leaves alone: words and pictures, the names above the pages, sentences, and whatever stands in the corners of
// the window. All of it is where one sees it from here.
import { common, type Rect } from "#board/rect";
import { thingsOn } from "#board/spot";
import { heightsOn, slabOf } from "#board/stands-out";
import { rectOnPane } from "#board/view";
import { rectSeen } from "#web/board/lifted";
import { rectOn, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { highOn } from "#web/board/turned";

/** So high is the name above a page, with the room below it. */
export const TITLE = 26;
/** And so high is whatever stands on the edge of a box. */
const ON_EDGE = 12;

/** Only the pages in this part of the window count, and what is on them. */
export function takenIn(
  surface: Surface,
  room: Rect,
  signs: readonly HTMLElement[],
): { readonly pages: readonly Rect[]; readonly things: readonly Rect[] } {
  const { sheets, sentences, pane, view } = surface;
  const pages: Rect[] = [];
  // From afar, a sentence is larger than it is.
  const things = sentences
    .from(view.zoom)
    .map(({ rect }) => rectSeen(surface, rectOnPane(view, pane, rect), 0));
  for (const { offsetLeft: x, offsetTop: y, offsetWidth, offsetHeight } of signs) {
    things.push(...(offsetWidth > 0 ? [{ x, y, wide: offsetWidth, high: offsetHeight }] : []));
  }
  const die = surface.die();
  things.push(...(die ? [die] : []));
  for (const sheet of sheets.all) {
    const own = rectOnPane(view, pane, rectOn(sheet));
    // Its name lies on the board, also when the page floats somewhere else.
    const name = rectSeen(surface, { ...own, y: own.y - TITLE, high: TITLE }, 0);
    if (common(name, room) > 0) {
      pages.push(name);
      things.push(name);
    }
    const { foot } = heightsOn(sheet.laid);
    const floor = highOn(sheets.all, sheet, 0, foot[0] ?? 0, [sheet.laid.part, sheet.place]);
    const page = rectSeen(surface, own, floor);
    if (common(page, room) > 0) {
      pages.push(page);
      things.push(...(surface.camera ? thingsAside(surface, sheet) : thingsFront(surface, sheet)));
    }
  }
  return { pages, things };
}
const thingsFront = ({ view, pane }: Surface, { laid, place }: Sheet): readonly Rect[] =>
  thingsOn(laid).map((one) => rectOnPane(view, pane, one, place));
/**
 * From the side, each is as high as its box. It's every box without others in it, and the upper edge of all others that show
 * a name.
 */
function thingsAside(surface: Surface, sheet: Sheet): readonly Rect[] {
  const { view, pane } = surface;
  const { laid, place } = sheet;
  const { page, part } = laid;
  const { foot, thick } = heightsOn(laid);
  return page.cells.flatMap(({ at, up, holds, named }) => {
    const isFree = holds ? !named : up < 0 && !part.words[at];
    if (isFree || !part.isThere[at]) {
      return [];
    }
    const own = slabOf(laid, at);
    const rect = holds ? { ...own, y: own.y - ON_EDGE / 2, high: ON_EDGE } : own;
    const face = (foot[at] ?? 0) + (thick[at] ?? 0);
    const high = highOn(surface.sheets.all, sheet, at, face, [part, place]);
    return [rectSeen(surface, rectOnPane(view, pane, rect, place), high)];
  });
}
