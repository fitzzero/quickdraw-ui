// The words for states that look different for a moment: the one below the mouse, because one can press it, and those for
// states in which somebody else has just drawn something. One doesn't see that, so the word says it.
import { patchOf } from "#board/labels";
import { cellAt, numberOf } from "#board/lay";
import type { Letters } from "#skin/skin";
import { faded, type Light } from "#web/board/ink";
import type { Over } from "#web/board/over";
import { litAmong } from "#web/board/sides";
import type { Surface } from "#web/board/surface";
import { statesAmong, titleLetters, titlesOn } from "#web/board/titles";

/** The corners of whatever is filled behind a state of a page. */
export const ROUND = 5;
export function markStates(over: Over, surface: Surface, words: Letters): void {
  const { hand, ground, raised } = over.tint;
  const { turning, act } = surface;
  for (const { path, to, color, share } of surface.news()) {
    const look = { fill: faded(color, share), ink: faded(raised, share) };
    lightUp(over, surface, path, { to, isPress: false, ...look }, words);
  }
  if (turning && !act) {
    const shown = { fill: faded(ground, 0.25), ink: ground };
    const look = { fill: faded(hand, 0.14), ink: hand, shown };
    lightUp(over, surface, turning.path, { to: turning.to, isPress: true, ...look }, words);
  }
}
function lightUp(over: Over, surface: Surface, path: string, light: Light, letters: Letters): void {
  const sheet = surface.sheetNamed(path.split(".")[0]);
  const page = sheet?.glide.goal.page;
  if (!sheet || !page) {
    return;
  }
  const at = numberOf(page, path);
  if (at !== 0) {
    // Somebody can have deleted that box right after they have drawn in it.
    if (at > 0) {
      over.light(sheet, cellAt(page, at), light);
    }
    return;
  }
  // Those of a page stand beside its name.
  const own = titleLetters(letters);
  const titles = titlesOn(surface, (says) => over.wideOf(says, own));
  const all = statesAmong(titles[surface.sheets.all.indexOf(sheet)] ?? []);
  for (const { words, rect, isOn } of litAmong(all, light)) {
    const { fill, ink } = (isOn ? light.shown : undefined) ?? light;
    over.patch(patchOf({ rect }), { fill, round: ROUND });
    const weight = isOn ? own.weight : letters.weight;
    over.words(words, { ...own, weight }, [rect.x, rect.y], ink);
  }
}
