// Where all pages and sentences lie on the board, and where there is room beside them.
import { type Point, type Rect, spanOf } from "#board/rect";
import { type Lying, takes, wordsCalled } from "#board/several";
import { freePlace, type Taken, WORDS_GAP } from "#board/view";
import { rectOn } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

const NONE: ReadonlySet<string> = new Set();

/** By the names that one selects them by, and wherever they are on their way to. */
export const lyingOn = ({ sheets, sentences }: Surface): readonly Lying[] => [
  ...sheets.all.map((sheet) => ({ name: sheet.name, ...rectOn(sheet) })),
  ...sentences.all.map((one) => ({ name: wordsCalled(one.id), ...one.rect, isWords: true })),
];
/** Those that are selected. Boxes in a page aren't among them, because they lie nowhere themselves. */
export const lyingNow = (surface: Surface): readonly Lying[] =>
  lyingOn(surface).filter(({ name }) => surface.names.includes(name));
/**
 * Brings these into sight. Somebody who has a new page draws in it next, so the view comes near enough for that. Whoever has
 * several puts them in order, and keeps the overview.
 */
export function showAll(surface: Surface, all: readonly Rect[]): void {
  if (all.length > 0) {
    surface.reveal(spanOf(all), all.length > 1 ? 0 : undefined);
  }
}
/** Whatever a page can't lie on. `but` has the names of those that go somewhere else themselves. */
export const takenBut = (surface: Surface, but = NONE): readonly Taken[] =>
  lyingOn(surface)
    .filter(({ name }) => !but.has(name))
    .map(takes);
/** The nearest place for a sentence where it lies on no page. Another sentence may be as near as somebody likes. */
export function freeSpot({ sheets, view, pane }: Surface, rect: Rect): Point {
  const taken = sheets.all.map((sheet) => ({ ...rectOn(sheet), gap: WORDS_GAP }));
  const { x, y } = freePlace(rect, taken, view, pane);
  return [Math.round(x), Math.round(y)];
}
