// What one sees of several that are selected at once: a ring around each, and one thin line around all of them. There are no
// grips, because several have no size of their own that one could pull.
import { type Rect, spanOf } from "#board/rect";
import { idIn, isWords } from "#board/several";
import { faded } from "#web/board/ink";
import { nameAgain } from "#web/board/mark-picked";
import type { Over } from "#web/board/over";
import { seenRect } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { LINE } from "#web/board/titles";

// What one sees of one box that is selected.
export { markLogic } from "#web/board/mark-logic";

/** So far outside of a box its ring is, and the line around all of them, in pixels of the window. */
const [OUT, AROUND] = [3, 11];

/** Where one sees something on the board, whatever it is. The name above a page belongs to that. */
function rectWithName(surface: Surface, name: string): Rect | undefined {
  const { sentences, view } = surface;
  if (isWords(name)) {
    return sentences.from(view.zoom).find(({ id }) => id === idIn(name))?.rect;
  }
  const rect = seenRect(surface, name);
  const above = name.includes(".") ? 0 : (LINE - AROUND / 2) / view.zoom;
  return rect && { ...rect, y: rect.y - above, high: rect.high + above };
}
export function markSeveral(over: Over, surface: Surface): void {
  const { several, act } = surface;
  const { hand } = over.tint;
  // A hand that does something shows that itself, unless it pulls a frame around some.
  const all = act ? (act.takes ?? []) : several;
  for (const name of all) {
    // The sentences among them have their ring already.
    const rect = isWords(name) ? undefined : seenRect(surface, name);
    if (rect) {
      over.box(rect, { edge: hand, line: 2, out: OUT, round: 8 * over.view.zoom + OUT });
      nameAgain(() => over, surface, name);
    }
  }
  markAround(over, surface);
}
/** The line around all of them, while no hand does something with them. */
export function markAround(over: Over, surface: Surface): void {
  const { act, marked } = surface;
  const rects = act ? [] : marked.flatMap((name) => rectWithName(surface, name) ?? []);
  if (rects.length > 1) {
    over.box(spanOf(rects), { edge: faded(over.tint.hand, 0.55), line: 1, out: AROUND });
  }
}
