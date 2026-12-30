// What stands where: the words of each box, and its name. The browser has laid the words out already, so
// the lines, and where they begin, come from the twin.
import { isOff, type Part, rectOf } from "#engine/given";
import { type Cell, hasOffInk, isRolling, nameAt } from "#engine/page";
import type { Pen } from "#engine/part";
import type { Shapes } from "#engine/shape";
import type { Color, Skin } from "#skin/skin";
import { facePen } from "#web/face-pen";
import type { Pictures } from "#web/pictures";
import type { WebRuler } from "#web/ruler";
import type { Twin } from "#web/twin";
import { newReader } from "#web/typed";

/** What one sees of a letter in a password. */
const DOT = "•";
export function newPen(twin: Twin, ruler: WebRuler, pictures: Pictures, skin: Skin): Pen {
  const names = { ...skin.words, ...skin.names };
  const readLong = newReader(twin, ruler.bar);
  const face = facePen(twin, pictures);

  const writeField = (part: Part, cell: Cell, color: Color, shapes: Shapes): void => {
    const field = twin.fields.elementAt(part, cell.at);
    // The one with the focus shows its words by itself, with the cursor in them, and so does one that a browser has filled in.
    if (field.matches(":focus") || twin.fields.isFilled(field)) {
      return;
    }
    const { look, place, upTo, rolls = place } = cell;
    const { padX, padY, words: letters } = look;
    const { x, y, wide, high } = rectOf(part, cell.at);
    const isEmpty = field.value === "";
    // It shows what it asks for, in a color for that. No other color glides to this one, as in the style sheets.
    const isDead = isOff(cell, part.given[cell.at]) && hasOffInk(cell);
    const hint = isDead ? look.off.ink : skin.paper.hint;
    const ink = isEmpty ? hint : color;
    if (isRolling(cell) && !(isEmpty && upTo !== undefined)) {
      const typed = readLong(part, cell);
      const spot = { x: x + padX + typed.inset, y: y + padY + typed.first * letters.line };
      pictures.putLines(typed, { letters, ink }, { ...spot, place: rolls }, shapes);
      return;
    }
    // This is one line, whatever stands in the drawing. In a field that grows, it's the first one.
    const typed = field.type === "password" ? DOT.repeat([...field.value].length) : field.value;
    const words = (isEmpty ? field.placeholder : typed).replaceAll(/[\r\n]/g, "");
    const own = isEmpty ? { ...letters, size: letters.size * twin.fields.hintBy(field) } : letters;
    // A field for many lines cuts off at its edge what is too long for it, and one for a line before the padding.
    const [top, end] = isRolling(cell) ? [padY, 0] : [(high - letters.line) / 2, padX];
    const spot = { x: x + padX, y: y + top, place: rolls, room: wide - padX - end };
    pictures.put({ words, letters: own, ink }, spot, shapes);
  };
  const writeWords = (part: Part, cell: Cell, ink: Color, shapes: Shapes): void => {
    const { padX, padY, lead, words: letters } = cell.look;
    const all = ruler.linesOf(part, cell.at);
    const { x, y, high } = rectOf(part, cell.at);
    const spare = high - padY * 2 - all.lines.length * letters.line;
    const top = y + padY + Math.max(0, spare) / 2;
    const { by = 0 } = all.sign ?? {};
    const spot = { x: x + padX + lead + (all.isRtl ? by : -by), y: top, place: cell.place };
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
