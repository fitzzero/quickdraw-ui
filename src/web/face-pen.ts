// What stands in a picture that code gives: that picture, once it's there, and until then a letter. The numbers are the
// same as in the twin's CSS.
import { faceOf, isTooLarge, letterIn, letteringOf } from "#engine/face";
import { rectOf } from "#engine/given";
import type { Pen } from "#engine/part";
import type { Pictures } from "#web/pictures";
import type { Twin } from "#web/twin";

/** From the letter to the side of the patch that it stands on. */
const ROOM = 3;

export function facePen(
  { faces }: Twin,
  pictures: Pictures,
): Required<Pick<Pen, "picture" | "write">> {
  return {
    picture: (part, cell) => {
      const { src, isWhole = false } = faceOf(part, cell) ?? {};
      const rect = rectOf(part, cell.at);
      const loaded =
        src === undefined || isTooLarge(rect.wide, rect.high) ? undefined : faces?.ask(src);
      if (src === undefined || !loaded) {
        return undefined;
      }
      const { place, look } = cell;
      const shown = { src, loaded, rect, round: look.round, isWhole };
      return (shapes) => pictures.show(shown, place, shapes);
    },
    write: (part, cell, ink, shapes) => {
      const letter = letterIn(faceOf(part, cell)?.letter ?? "");
      if (letter === "") {
        return;
      }
      const { place, look } = cell;
      const letters = letteringOf(cell);
      const { x, y, wide, high } = rectOf(part, cell.at);
      const own = pictures.wideOf(letter, letters);
      const left = x + (wide - own) / 2;
      const top = y + (high - letters.line) / 2;
      if (look.crossed) {
        // No line of the cross goes through it.
        const patch = { x: left - ROOM, y: top, wide: own + ROOM * 2, high: letters.line };
        shapes.box(patch, { place, fill: look.fill, round: 3 });
      }
      pictures.put({ words: letter, letters, ink }, { x: left, y: top, place }, shapes);
    },
  };
}
