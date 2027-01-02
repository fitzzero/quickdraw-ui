// What stands in the picture where somebody types something: their words, or what the drawing asks for there. Both come from the element,
// because the browser has them first. Where somebody chooses something, whatever the word `choice` has brought along draws that. And where a
// press opens something, one sees that at the end.
import { isOff, type Part, rectOf } from "#engine/given";
import { type Cell, hasOffInk, isRolling } from "#engine/page";
import { type Pen, putSwatch, signAt } from "#engine/part";
import type { Shapes } from "#engine/shape";
import { type Color, signFor, type Skin } from "#skin/skin";
import { readOn, readsHint } from "#web/picked";
import type { Pictures } from "#web/pictures";
import type { WebRuler } from "#web/ruler";
import type { Twin } from "#web/twin";
import { newReader } from "#web/typed";

/** What one sees of a letter in a password. */
const DOT = "•";
export function fieldPen(
  twin: Twin,
  ruler: WebRuler,
  pictures: Pictures,
  skin: Skin,
): Pick<Pen, "write"> {
  const readLong = newReader(twin, ruler.bar);
  /** What a field or a choice asks for stands there in a color for that. No other color glides to this one, as in the style sheets. */
  const hintInk = (part: Part, cell: Cell): Color =>
    isOff(cell, part.given[cell.at]) && hasOffInk(cell) ? cell.look.off.ink : skin.paper.hint;
  const { fields } = twin;
  /** A day, a time or a color says what lies on its element. */
  const writePicked = (part: Part, cell: Cell, color: Color, shapes: Shapes): void => {
    const field = fields.elementAt(part, cell.at);
    const read = readOn(field);
    const { padX, tail, words: letters } = cell.look;
    const { x, y, wide, high } = rectOf(part, cell.at);
    const isEmpty = readsHint(field);
    if (cell.picks === "color") {
      const chosen = isEmpty ? 0 : Number.parseInt(`${field.value.slice(1)}ff`, 16);
      putSwatch(part, cell, { ink: color, chosen }, shapes);
    }
    if (!fields.showsItself(field)) {
      const own = { ...letters, size: letters.size * fields.hints.by(read) };
      const line = { words: read.textContent, letters: own };
      const spot = { x: x + padX, y: y + (high - letters.line) / 2, place: cell.place };
      const ink = isEmpty ? hintInk(part, cell) : color;
      pictures.put({ ...line, ink }, { ...spot, room: wide - padX * 2 - tail }, shapes);
    }
  };
  const writeField = (part: Part, cell: Cell, color: Color, shapes: Shapes): void => {
    const field = fields.elementAt(part, cell.at);
    // The one with the focus shows its words by itself, with the cursor in them, and so does one that a browser has filled in.
    if (fields.showsItself(field)) {
      return;
    }
    const { look, place, upTo, rolls = place } = cell;
    const { padX, padY, words: letters } = look;
    const { x, y, wide, high } = rectOf(part, cell.at);
    const isEmpty = field.value === "";
    const ink = isEmpty ? hintInk(part, cell) : color;
    if (isRolling(cell) && !(isEmpty && upTo !== undefined)) {
      const typed = readLong(part, cell);
      const spot = { x: x + padX + typed.inset, y: y + padY + typed.first * letters.line };
      pictures.putLines(typed, { letters, ink }, { ...spot, place: rolls }, shapes);
      return;
    }
    // This is one line, whatever stands in the drawing. In a field that grows, it's the first one.
    const typed = field.type === "password" ? DOT.repeat([...field.value].length) : field.value;
    const words = (isEmpty ? field.placeholder : typed).replaceAll(/[\r\n]/g, "");
    const own = isEmpty ? { ...letters, size: letters.size * fields.hints.by(field) } : letters;
    // A field for many lines cuts off at its edge what is too long for it, and one for a line before the padding.
    const [top, end] = isRolling(cell) ? [padY, 0] : [(high - letters.line) / 2, padX];
    const spot = { x: x + padX, y: y + top, place: rolls, room: wide - padX - end };
    pictures.put({ words, letters: own, ink }, spot, shapes);
  };
  return {
    write: (part, cell, ink, shapes) => {
      if (cell.look.tail > 0 && cell.picks !== "color") {
        const [words, { words: letters }] = [signFor(cell.picks), cell.look];
        const spot = signAt(part, cell, pictures.wideOf(words, letters));
        pictures.put({ words, letters, ink }, spot, shapes);
      }
      if (cell.box.kind === "choice") {
        const inks = { ink, hint: hintInk(part, cell) };
        fields.choices?.draw([part, cell], inks, pictures, shapes);
      } else if (cell.picks) {
        writePicked(part, cell, ink, shapes);
      } else {
        writeField(part, cell, ink, shapes);
      }
    },
  };
}
