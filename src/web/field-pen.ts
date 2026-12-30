// What stands in the picture where somebody types or chooses something: their words, the chosen ones, or what the drawing asks for there. All
// of that comes from the element, because the browser has it first.
import { isOff, type Part, rectOf } from "#engine/given";
import { type Cell, hasOffInk, isRolling } from "#engine/page";
import type { Pen } from "#engine/part";
import type { Shapes } from "#engine/shape";
import { type Color, SIGN, type Skin } from "#skin/skin";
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
    const own = isEmpty ? { ...letters, size: letters.size * twin.fields.hintBy(field) } : letters;
    // A field for many lines cuts off at its edge what is too long for it, and one for a line before the padding.
    const [top, end] = isRolling(cell) ? [padY, 0] : [(high - letters.line) / 2, padX];
    const spot = { x: x + padX, y: y + top, place: rolls, room: wide - padX - end };
    pictures.put({ words, letters: own, ink }, spot, shapes);
  };
  /** The words of the chosen one, in one line that ends before the sign. There's no cursor, so the browser never shows them itself. */
  const writeChoice = (part: Part, cell: Cell, color: Color, shapes: Shapes): void => {
    const { options, selectedIndex: now = 0 } =
      twin.fields.choices?.elementAt({ part, at: cell.at }) ?? {};
    const { look, place } = cell;
    const { padX, tail, words: letters } = look;
    const { x, y, wide, high } = rectOf(part, cell.at);
    const top = y + (high - letters.line) / 2;
    const line = { words: options?.[now]?.text ?? "", letters };
    const spot = { x: x + padX, y: top, place, room: wide - padX * 2 - tail };
    pictures.put({ ...line, ink: now > 0 ? color : hintInk(part, cell) }, spot, shapes);
    const middle = x + wide - padX - SIGN.wide / 2;
    const left = middle - pictures.wideOf(SIGN.says, letters) / 2;
    pictures.put({ words: SIGN.says, letters, ink: color }, { x: left, y: top, place }, shapes);
  };
  return {
    write: (part, cell, ink, shapes) =>
      (cell.box.kind === "choice" ? writeChoice : writeField)(part, cell, ink, shapes),
  };
}
