// What one can read on a page: the names of its boxes and the words in them, and what stands above it. The words of
// an arrow never lie on any of that.
import { labelOf, linesOn } from "#board/labels";
import type { Rect } from "#board/rect";
import type { Part } from "#engine/given";
import { READABLE } from "#web/board/paint";
import type { Looks } from "#web/board/sentences";
import type { Sheet } from "#web/board/sheets";
import { titleLetters, titlesAbove } from "#web/board/titles";

interface Known {
  readonly moves: number;
  readonly zoom: number;
  readonly looks: Looks;
  readonly all: readonly Rect[];
}
/** While a hand carries a page, everything on it stays where it is. */
const known = new WeakMap<Part, Known>();

/** All of it in pixels of the window at this zoom, by the upper left corner of the page. */
export function writtenOn(sheet: Sheet, zoom: number, looks: Looks): readonly Rect[] {
  const { part, goal } = sheet.glide;
  const { moves } = part;
  const before = known.get(part);
  if (before?.moves === moves && before.zoom === zoom && before.looks === looks) {
    return before.all;
  }
  const { skin, ruler, wideOf } = looks;
  const lettering = { letters: { ...skin.words, ...skin.names }, zoom, wideOf };
  const inside = goal.page.cells.flatMap((cell) => {
    const { at, look, box } = cell;
    const isSaid = part.words[at] && box.kind !== "picture" && box.kind !== "model";
    const isRead = part.isThere[at] && isSaid && look.words.size * zoom >= READABLE;
    const label = labelOf(part, cell, lettering);
    const lines = isRead ? linesOn(part, cell, ruler.linesOf(goal.part, at)) : [];
    return label ? [label.rect, ...lines] : lines;
  });
  const letters = titleLetters(skin.words);
  const above = titlesAbove(sheet, zoom, (says) => wideOf(says, letters));
  const all = [
    ...above.map(({ rect }) => rect),
    ...inside.map(({ x, y, wide, high }) => ({
      ...{ x: x * zoom, y: y * zoom, wide: wide * zoom, high: high * zoom },
    })),
  ];
  known.set(part, { moves, zoom, looks, all });
  return all;
}
