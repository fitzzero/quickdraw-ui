// What stands where: the words of each box, and its name. The browser has laid the words out already, so
// the lines, and where they begin, come from the twin.
import { isOff, type Part } from "#engine/given";
import { type Cell, hasOffInk, isRolling } from "#engine/page";
import type { Pen } from "#engine/part";
import type { Rect, Shapes } from "#engine/shape";
import type { Color, Skin } from "#skin/skin";
import { inContext } from "#web/context";
import type { Pictures, Spot, Words } from "#web/pictures";
import type { Lines, WebRuler } from "#web/ruler";
import type { Twin } from "#web/twin";
import { newReader } from "#web/typed";

export function newPen(twin: Twin, ruler: WebRuler, pictures: Pictures, skin: Skin): Pen {
  const names = { ...skin.words, ...skin.names };
  const readLong = newReader(twin, ruler.bar);

  /** Puts lines below each other, the first one in this spot. */
  const putLines = (
    { words, lines, isRtl }: Lines,
    { letters, ink }: Pick<Words, "letters" | "ink">,
    { x, y, place }: Spot,
    shapes: Shapes,
  ): void => {
    for (const [k, line] of lines.entries()) {
      const { from, to, cuts } = line;
      const spot = { x: x + line.x, y: y + k * letters.line, place };
      const said = cuts ? words.slice(from, to) : inContext(words, from, to, isRtl);
      pictures.put({ words: said, letters, ink, isRtl, cuts }, spot, shapes);
    }
  };
  const writeField = (part: Part, cell: Cell, own: Color, shapes: Shapes): void => {
    const field = twin.fields.elementAt(part, cell.at);
    // The one with the focus shows its words by itself, with the cursor in them.
    if (field.matches(":focus")) {
      return;
    }
    const { look, place, upTo, rolls = place } = cell;
    const { padX, padY, words: letters } = look;
    const { x, y, wide, high } = rectOf(part, cell);
    const isEmpty = field.value === "";
    // It shows what it asks for, in a color for that. No other color glides to this one, as in the style sheets.
    const isDead = isOff(cell, part.given[cell.at]) && hasOffInk(cell);
    const hint = isDead ? look.off.ink : skin.paper.hint;
    const ink = isEmpty ? hint : own;
    if (isRolling(cell) && !(isEmpty && upTo !== undefined)) {
      const typed = readLong(part, cell);
      const spot = { x: x + padX + typed.inset, y: y + padY + typed.first * letters.line };
      putLines(typed, { letters, ink }, { ...spot, place: rolls }, shapes);
      return;
    }
    // This is one line, whatever stands in the drawing. In a field that grows, it's the first one.
    const words = (isEmpty ? field.placeholder : field.value).replaceAll(/[\r\n]/g, "");
    const top = isRolling(cell) ? padY : (high - letters.line) / 2;
    const spot = { x: x + padX, y: y + top, place: rolls, room: wide - padX * 2 };
    pictures.put({ words, letters, ink }, spot, shapes);
  };
  const writeWords = (part: Part, cell: Cell, ink: Color, shapes: Shapes): void => {
    const { padX, padY, lead, words: letters } = cell.look;
    const all = ruler.linesOf(part, cell.at);
    const { x, y, high } = rectOf(part, cell);
    const spare = high - padY * 2 - all.lines.length * letters.line;
    const top = y + padY + Math.max(0, spare) / 2;
    putLines(all, { letters, ink }, { x: x + padX + lead, y: top, place: cell.place }, shapes);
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
      } else if (kind !== "picture" && kind !== "model" && part.words[cell.at] !== "") {
        writeWords(part, cell, ink, shapes);
      }
    },
    // The numbers are the same as in the twin's CSS.
    name: (part, cell, shapes) => {
      const { place, look, named, box } = cell;
      const rect = rectOf(part, cell);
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
const rectOf = ({ x, y, w, h }: Part, { at }: Cell): Rect => ({
  x: x[at] ?? 0,
  y: y[at] ?? 0,
  wide: w[at] ?? 0,
  high: h[at] ?? 0,
});
