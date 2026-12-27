// The names above the pages, and where their screens end.
import { patchOf } from "#board/labels";
import { isIn } from "#bones/address";
import type { Letters } from "#skin/skin";
import { faded } from "#web/board/ink";
import { ROUND } from "#web/board/mark-states";
import type { Over } from "#web/board/over";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { TAB, type Title, titleLetters, titlesOn } from "#web/board/titles";

export function markPages(over: Over, surface: Surface, words: Letters): void {
  const { tint } = over;
  const letters = titleLetters(words);
  const titles = titlesOn(surface, (says) => over.wideOf(says, letters));
  for (const [k, sheet] of surface.sheets.all.entries()) {
    const [page, ...others] = titles[k] ?? [];
    if (page) {
      const isOn = [surface.picked, surface.hovered].includes(page.path);
      over.words(page.words, letters, [page.rect.x, page.rect.y], isOn ? tint.hand : tint.soft);
    }
    for (const other of others) {
      const { state, rect } = other;
      if (state?.isOn) {
        over.patch(patchOf(other), { fill: tint.hand, round: ROUND });
        over.words(state.words, letters, [rect.x, rect.y], tint.ground);
      } else if (state) {
        const own = { ...letters, weight: words.weight };
        over.words(state.words, own, [rect.x, rect.y], tint.soft);
      } else {
        markTop(over, surface, other, letters);
      }
    }
    markEnd(over, sheet);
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
