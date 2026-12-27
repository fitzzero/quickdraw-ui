// What stands where: the words of each box, and its name. The browser has laid the words out already, so
// the lines, and where they begin, come from the twin.
import { type Part, rectOf } from "#engine/given";
import type { Cell } from "#engine/page";
import type { Pen } from "#engine/part";
import type { Shapes } from "#engine/shape";
import type { Color, Skin } from "#skin/skin";
import { inContext } from "#web/context";
import { facePen } from "#web/face-pen";
import type { Pictures } from "#web/pictures";
import type { WebRuler } from "#web/ruler";
import type { Twin } from "#web/twin";

export function newPen(twin: Twin, ruler: WebRuler, pictures: Pictures, skin: Skin): Pen {
  const names = { ...skin.words, ...skin.names };
  const face = facePen(twin, pictures);

  const writeField = (part: Part, cell: Cell, ink: Color, shapes: Shapes): void => {
    const field = twin.fieldAt(part, cell.at);
    // The one with the focus shows its words by itself, with the cursor in them.
    if (field.matches(":focus")) {
      return;
    }
    const { padX, words: letters } = cell.look;
    const { x, y, wide, high } = rectOf(part, cell.at);
    const isEmpty = field.value === "";
    // A field is one line, whatever stands in the drawing.
    const words = (isEmpty ? field.placeholder : field.value).replaceAll(/[\r\n]/g, "");
    const spot = { x: x + padX, y: y + (high - letters.line) / 2, place: cell.place };
    const isHint = isEmpty && ink === cell.look.ink;
    const line = { words, letters, ink: isHint ? skin.paper.hint : ink };
    pictures.put(line, { ...spot, room: wide - padX * 2 }, shapes);
  };
  const writeWords = (part: Part, cell: Cell, ink: Color, shapes: Shapes): void => {
    const { padX, padY, lead, words: letters } = cell.look;
    const { words, lines, isRtl } = ruler.linesOf(part, cell.at);
    const { x, y, high } = rectOf(part, cell.at);
    const spare = high - padY * 2 - lines.length * letters.line;
    const top = y + padY + Math.max(0, spare) / 2;
    for (const [k, line] of lines.entries()) {
      const { from, to, cuts } = line;
      const spot = { x: x + padX + lead + line.x, y: top + k * letters.line, place: cell.place };
      const said = cuts ? words.slice(from, to) : inContext(words, from, to, isRtl);
      pictures.put({ words: said, letters, ink, isRtl, cuts }, spot, shapes);
    }
  };
  return {
    begin: () => {
      pictures.oldest = pictures.next;
    },
    oldest: () => pictures.oldest,
    gone: () => pictures.gone,
    write: (part, cell, ink, shapes) => {
      const { kind } = cell.box;
      if (kind === "field") {
        writeField(part, cell, ink, shapes);
      } else if (kind === "picture") {
        face.write(part, cell, ink, shapes);
      } else if (kind !== "model" && part.words[cell.at] !== "") {
        writeWords(part, cell, ink, shapes);
      }
    },
    picture: face.picture,
    // The numbers are the same as in the twin's CSS.
    name: (part, cell, shapes) => {
      const { place, look, named, box } = cell;
      const rect = rectOf(part, cell.at);
      const wide = pictures.wideOf(box.name, names) + 6;
      const left = named === "middle" ? (rect.wide - wide) / 2 : 8;
      const top = { edge: -names.line / 2, top: 2, middle: (rect.high - names.line) / 2 };
      const patch = { x: rect.x + left, y: rect.y + top[named ?? "edge"], wide, high: names.line };
      shapes.box(patch, { place, fill: look.fill, round: 3 });
      const line = { words: box.name, letters: names, ink: skin.paper.names };
      pictures.put(line, { x: patch.x + 3, y: patch.y, place }, shapes);
    },
  };
}
