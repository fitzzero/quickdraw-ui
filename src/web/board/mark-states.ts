// The words for states that look different for a moment: the one below the mouse, because one can press it, and those for
// states in which somebody else has just drawn something. One doesn't see that, so the word says it.
import { cellAt, numberOf } from "#board/lay";
import type { Letters } from "#skin/skin";
import type { Light } from "#web/board/ink";
import type { PenFor } from "#web/board/over";
import { litAmong, lookOf } from "#web/board/sides";
import type { Surface } from "#web/board/surface";
import { ROUND, stateLetters, statesAmong, tabOf, titlesOn, widthsAbove } from "#web/board/titles";

export function markStates(penFor: PenFor, surface: Surface, words: Letters): void {
  const { hand, raised } = penFor().tint;
  const { turning, act } = surface;
  for (const { path, to, color, share } of surface.news()) {
    lightUp(penFor, surface, path, { to, isPress: false, color, raised, share }, words);
  }
  if (turning && !turning.isShown && !act) {
    const { path, to } = turning;
    lightUp(penFor, surface, path, { to, isPress: true, color: hand, raised, share: 1 }, words);
  }
}
function lightUp(
  penFor: PenFor,
  surface: Surface,
  path: string,
  light: Light,
  letters: Letters,
): void {
  const sheet = surface.sheetNamed(path.split(".")[0]);
  const page = sheet?.glide.goal.page;
  if (!sheet || !page) {
    return;
  }
  const at = numberOf(page, path);
  if (at !== 0) {
    // Somebody can have deleted that box right after they have drawn in it.
    if (at > 0) {
      penFor(path).light(sheet, cellAt(page, at), light);
    }
    return;
  }
  // Those of a page stand beside its name, and that lies on the board.
  const over = penFor();
  const wideOf = widthsAbove(letters, (says, own) => over.wideOf(says, own));
  const titles = titlesOn(surface, wideOf);
  const all = statesAmong(titles[surface.sheets.all.indexOf(sheet)] ?? []);
  for (const { words, rect, isOn } of litAmong(all, light)) {
    const { fill, ink } = lookOf(light, isOn, over.tint.ground);
    over.patch(tabOf(rect), { fill, round: ROUND });
    over.words(words, stateLetters(letters), [rect.x, rect.y], ink);
  }
}
