// The names above the pages, and where their screens end.
import { isIn } from "#bones/address";
import type { Letters } from "#skin/skin";
import { faded } from "#web/board/ink";
import type { Over } from "#web/board/over";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { TAB, type Title, titleLetters, titlesOn } from "#web/board/titles";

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
  const titles = titlesOn(surface, (says) => over.wideOf(says, letters));
  for (const [page, ...tops] of titles) {
    if (page) {
      const isOn = [surface.picked, surface.hovered].includes(page.path);
      over.words(page.words, letters, [page.rect.x, page.rect.y], isOn ? tint.hand : tint.soft);
    }
    for (const top of tops) {
      markTop(over, surface, top, letters);
    }
  }
}
/** What lies on top of a page looks like that in its name as well. Faint, while nobody sees it there. */
function markTop(
  over: Over,
  { hovered, picked = "" }: Surface,
  { path, words, rect }: Title,
  letters: Letters,
): void {
  const isOn = path === hovered || isIn(picked, path);
  const { rim, top, ink } = over.tint;
  const { x, y, wide, high } = rect;
  const tab = { x: x - TAB, y: y - 1, wide: wide + TAB * 2, high: high + 2 };
  const look = { edge: faded(rim, isOn ? 1 : 0.55), fill: faded(top, isOn ? 1 : 0.5) };
  over.patch(tab, { ...look, line: 1, round: 6 });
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
