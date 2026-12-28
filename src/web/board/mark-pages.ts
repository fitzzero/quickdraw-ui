// The names above the pages, and where their screens end.
import { isIn } from "#bones/address";
import type { Letters } from "#skin/skin";
import { faded } from "#web/board/ink";
import type { Over } from "#web/board/over";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import {
  ROUND,
  stateLetters,
  tabOf,
  type Title,
  titleLetters,
  titlesOn,
  widthsAbove,
} from "#web/board/titles";

export function markPages(over: Over, surface: Surface, words: Letters): void {
  markNames(over, surface, words);
  for (const sheet of surface.sheets.all) {
    markEnd(over, sheet);
  }
}
/** From the side, there are only the names. They lie flat on the board, and the ends would be below the pages. */
export function markNames(over: Over, surface: Surface, words: Letters): void {
  const { tint } = over;
  const letters = titleLetters(words);
  const wideOf = widthsAbove(words, (says, own) => over.wideOf(says, own));
  const { marked, hovered } = surface;
  for (const [page, ...others] of titlesOn(surface, wideOf)) {
    if (page) {
      const isOn = marked.includes(page.path) || hovered === page.path;
      over.words(page.words, letters, [page.rect.x, page.rect.y], isOn ? tint.hand : tint.soft);
    }
    for (const other of others) {
      const { state, rect, isLooks } = other;
      if (isLooks) {
        const isOver = surface.library?.hovered?.name === other.path;
        const ink = isOver ? tint.hand : tint.soft;
        over.words(other.words, stateLetters(words), [rect.x, rect.y], ink);
      } else if (state) {
        if (state.isOn) {
          over.patch(tabOf(rect), { fill: tint.hand, round: ROUND });
        }
        const ink = state.isOn ? tint.raised : tint.soft;
        over.words(state.words, stateLetters(words), [rect.x, rect.y], ink);
      } else {
        markTop(over, surface, other, letters);
      }
    }
  }
}
/** What lies on top of a page looks like that in its name as well. Faint, while nobody sees it there. */
function markTop(
  over: Over,
  { hovered, marked }: Surface,
  { path, words, rect }: Title,
  letters: Letters,
): void {
  const isOn = path === hovered || marked.some((one) => isIn(one, path));
  const { rim, top, ink } = over.tint;
  const look = { edge: faded(rim, isOn ? 1 : 0.55), fill: faded(top, isOn ? 1 : 0.5) };
  over.patch(tabOf(rect), { ...look, line: 1, round: ROUND });
  over.words(words, letters, [rect.x, rect.y], faded(ink, isOn ? 1 : 0.75));
}
/** Somebody drew more than fits on the screen. It ends here. */
function markEnd(over: Over, { at, glide }: Sheet): void {
  const [wide = 0, high = 0] = [glide.part.w[0], glide.part.h[0]];
  // One that shows another page ends where that one does.
  const box = glide.goal.page.cells[0]?.box;
  const screen = box?.kind === "screen" ? (box.high ?? 844) : high;
  if (high > screen + 4) {
    const line = { x: at[0], y: at[1] + screen, wide, high: 1.5 / over.view.zoom };
    over.box(line, { fill: faded(over.tint.rim, 0.67), round: 0 });
  }
}
