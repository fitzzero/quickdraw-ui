// What stands where: the words of each box, and its name. The browser has laid the words out already, so
// the lines, and where they begin, come from the twin.
import { type Part, rectOf } from "#engine/given";
import { type Cell, isEntry, nameAt } from "#engine/page";
import type { Pen } from "#engine/part";
import type { Shapes } from "#engine/shape";
import type { Color, Skin } from "#skin/skin";
import { facePen } from "#web/face-pen";
import { fieldPen } from "#web/field-pen";
import type { Pictures } from "#web/pictures";
import type { WebRuler } from "#web/ruler";
import type { Twin } from "#web/twin";

export function newPen(twin: Twin, ruler: WebRuler, pictures: Pictures, skin: Skin): Pen {
  const names = { ...skin.words, ...skin.names };
  const [face, field] = [facePen(twin, pictures), fieldPen(twin, ruler, pictures, skin)];
  const writeWords = (part: Part, cell: Cell, ink: Color, shapes: Shapes): void => {
    const { padX, padY, lead, tail, words: letters } = cell.look;
    const all = ruler.linesOf(part, cell.at);
    const { x, y, wide, high } = rectOf(part, cell.at);
    const spare = high - padY * 2 - all.lines.length * letters.line;
    const top = y + padY + Math.max(0, spare) / 2;
    const { by = 0 } = all.sign ?? {};
    const room =
      cell.clamp !== undefined ? Math.max(0, wide - padX * 2 - lead - tail) : undefined;
    const spot = { x: x + padX + lead + (all.isRtl ? by : -by), y: top, place: cell.place, room };
    if (all.put) {
      all.put(pictures, { look: cell.look, ink, lit: twin.lit }, spot, shapes);
    } else {
      pictures.putLines(all, { letters, ink }, spot, shapes);
    }
    pictures.putSign(all, { letters, ink }, spot, shapes);
  };
  return {
    begin: () => {
      pictures.oldest = pictures.next;
    },
    oldest: () => pictures.oldest,
    gone: () => pictures.gone,
    write: (part, cell, ink, shapes) => {
      const { kind } = cell.box;
      if (isEntry(cell)) {
        field.write(part, cell, ink, shapes);
      } else if (kind === "picture") {
        face.write(part, cell, ink, shapes);
      } else if (kind !== "model" && part.words[cell.at] !== "") {
        writeWords(part, cell, ink, shapes);
      }
    },
    picture: face.picture,
    // The numbers are the same as in the twin's CSS.
    name: (part, cell, shapes) => {
      const { place, look, box } = cell;
      const named = nameAt(cell);
      if (!named) {
        return;
      }
      const rect = rectOf(part, cell.at);
      const wide = pictures.wideOf(box.name, names) + 6;
      const left = named === "middle" ? (rect.wide - wide) / 2 : 8;
      const top = { edge: -names.line / 2, top: 2, middle: (rect.high - names.line) / 2 };
      const patch = { x: rect.x + left, y: rect.y + top[named], wide, high: names.line };
      shapes.box(patch, { place, fill: look.fill, round: 3 });
      const line = { words: box.name, letters: names, ink: skin.paper.names };
      pictures.put(line, { x: patch.x + 3, y: patch.y, place }, shapes);
    },
  };
}
