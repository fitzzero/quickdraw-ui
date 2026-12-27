// What one sees of several that are selected at once: a ring around each, and one thin line around all of them. There are no
// grips, because several have no size of their own that one could pull.
import { type Rect, spanOf } from "#board/rect";
import { idIn, isWords } from "#board/several";
import { faded } from "#web/board/ink";
import { nameAgain } from "#web/board/mark-picked";
import type { Over } from "#web/board/over";
import { seenRect } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

export { markPicked } from "#web/board/mark-picked";

/** So far outside of a box and of a sentence its ring is, and the line around all of them, in pixels of the window. */
const [OUT, WORDS_OUT, AROUND] = [3, 6, 11];

/** Where one sees something on the board, whatever it is. Nothing comes back for what isn't there right now. */
export function rectOfName(surface: Surface, name: string): Rect | undefined {
  const { sentences, view } = surface;
  return isWords(name)
    ? sentences.from(view.zoom).find(({ id }) => id === idIn(name))?.rect
    : seenRect(surface, name);
}
export function ringEach(over: Over, surface: Surface, names: readonly string[]): readonly Rect[] {
  const { hand } = over.tint;
  return names.flatMap((name) => {
    const rect = rectOfName(surface, name);
    if (rect && isWords(name)) {
      over.box(rect, { edge: hand, line: 2, out: WORDS_OUT });
    } else if (rect) {
      over.box(rect, { edge: hand, line: 2, out: OUT, round: 8 * over.view.zoom + OUT });
      nameAgain(over, surface, name);
    }
    return rect ? [rect] : [];
  });
}
export function markSeveral(over: Over, surface: Surface): void {
  const { several, act } = surface;
  // A hand that does something shows that itself.
  const rects = act ? [] : ringEach(over, surface, several);
  if (rects.length > 1) {
    over.box(spanOf(rects), { edge: faded(over.tint.hand, 0.55), line: 1, out: AROUND });
  }
}
