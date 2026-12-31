// When something on a board is drawn once more, and when only its place in the picture is another one.
import { expect, it } from "vitest";
import { MEANS, widths } from "#board/fixture";
import { newRuler } from "#board/letters";
import { bones } from "#skin/bones";
import { surfaceWith } from "#web/board/fixture";
import { Ink } from "#web/board/ink";
import type { Paint } from "#web/board/paint";
import { Spread } from "#web/board/spread";
import type { Letters } from "#web/letters/letters";

it("draws a picture of a part anew with other letters, and never only because the view is another one", () => {
  const surface = surfaceWith("Page: 300 x 200\n  Who: text\n  Go: button\n");
  const [sheet] = surface.sheets.all;
  const picture = { scale: 0.5, much: 1 };
  let count = 0;
  const letters: Partial<Letters> = {
    wideOf: (words, own) => widths(words, own),
    put: () => void (count += 1),
  };
  const ink = new Ink(newRuler(widths), letters as Letters, MEANS.skin);
  const paint = { density: 2, skin: bones, tint: { shadow: 0x00000033 } } as unknown as Paint;
  /** So many lines were written for one more picture of the board from there. */
  const draw = (spread: Spread, zoom: number): number => {
    count = 0;
    const view = { x: 100, y: 100, zoom };
    const sheets = sheet ? [{ ...sheet, picture }] : [];
    const layers = spread.layOut(
      { view, pane: surface.pane, sheets, isZooming: false },
      paint,
      ink,
    );
    // The shadows, and the part itself.
    expect(layers).toHaveLength(2);
    return count;
  };
  // The words of both boxes, and nobody says their names.
  const [first, second] = [new Spread(), new Spread()];
  expect([draw(first, 1), draw(first, 0.5), draw(first, 2)]).toEqual([2, 0, 0]);
  expect([draw(second, 2), draw(second, 1)]).toEqual([2, 0]);
});

it("says nothing at the edges of boxes while somebody walks, and a box with nothing else in it still says its name", () => {
  const surface = surfaceWith(`Page: screen, 390 x 844
  List: 300 high
    Save: button
    Hint: text "Nothing yet", only in empty
  Empty: 100 high
`);
  const { sheets, pane } = surface;
  let said: string[] = [];
  const letters: Partial<Letters> = {
    wideOf: (words, own) => widths(words, own),
    put: ({ words }) => void said.push(words),
  };
  const ink = new Ink(newRuler(widths), letters as Letters, MEANS.skin);
  const paint = { density: 2, skin: bones, tint: { shadow: 0x00000033 } } as unknown as Paint;
  const wordsOf = (isWalk: boolean): readonly string[] => {
    said = [];
    ink.isWalk = isWalk;
    const view = { x: 195, y: 422, zoom: 1 };
    new Spread().layOut({ view, pane, sheets: sheets.all, isZooming: false }, paint, ink);
    return said.sort();
  };
  expect(wordsOf(false)).toEqual(["Empty", "List", "Save", "empty"]);
  expect(wordsOf(true)).toEqual(["Empty", "Save"]);
});
