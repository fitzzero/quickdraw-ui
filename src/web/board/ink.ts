// The pen of a board. Lines end where the board's own ruler ends them, because there is no HTML. From afar,
// words are gray bars, and then nothing.
import type { BoardRuler, Line } from "#board/letters";
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";
import type { Pen } from "#engine/part";
import type { Shapes } from "#engine/shape";
import type { Color, Letters, Skin } from "#skin/skin";
import { labelOf, type Lettering, ROOM } from "#board/labels";
import { inContext } from "#web/context";
import type { Pictures } from "#web/pictures";

/** So large on the screen, letters can be read. And so large, they still are a bar. */
const [READABLE, VISIBLE] = [5, 1.7];
/** The same color, but one sees only so much of it. */
export const faded = (color: Color, part: number): Color =>
  ((color & 0xffffff00) | Math.round((color & 255) * part)) >>> 0;

export class Ink implements Pen {
  readonly lettering: Lettering;
  /** The page as it will be. Its words stand in the same lines while the boxes are on their way. */
  goal: Part | undefined;
  isHeld = false;
  private readonly ruler: BoardRuler;
  private readonly pictures: Pictures;
  private readonly skin: Skin;
  private readonly zoom: number;
  /** How many pixels of the screen one of the page has. */
  private readonly scale: number;

  constructor(ruler: BoardRuler, pictures: Pictures, skin: Skin, zoom: number, density: number) {
    this.ruler = ruler;
    this.pictures = pictures;
    this.skin = skin;
    this.zoom = zoom;
    this.scale = zoom * density;
    const letters = { ...skin.words, ...skin.names };
    this.lettering = { letters, zoom, wideOf: (words, own) => pictures.wideOf(words, own) };
  }
  begin(): void {
    this.pictures.oldest = this.pictures.next;
  }
  oldest(): number {
    return this.pictures.oldest;
  }
  gone(): number {
    return this.pictures.gone;
  }

  write(part: Part, cell: Cell, ink: Color, shapes: Shapes): void {
    const { at, look, box, place } = cell;
    const { kind } = box;
    const words = part.words[at] ?? "";
    if (words === "" || kind === "picture" || kind === "model") {
      return;
    }
    const { padX, padY, lead, middle, words: letters } = look;
    const [x = 0, y = 0, wide = 0, high = 0] = [part.x[at], part.y[at], part.w[at], part.h[at]];
    const isField = kind === "field";
    const whole: Line = { from: 0, to: words.length, wide: wide - padX * 2 };
    const lines = isField ? [whole] : this.ruler.linesOf(this.goal ?? part, at);
    const top = y + padY + Math.max(0, high - padY * 2 - lines.length * letters.line) / 2;
    const color = isField ? this.skin.paper.hint : ink;
    for (const [k, line] of lines.entries()) {
      const left = middle ? (wide - line.wide) / 2 : padX + lead;
      const spot = { x: x + left, y: top + k * letters.line, place };
      this.line({ words, letters, ink: color, ...line }, spot, shapes);
    }
  }
  private line(
    { words, letters, ink, from, to, wide }: Line & { words: string; letters: Letters; ink: Color },
    { x, y, place }: { readonly x: number; readonly y: number; readonly place: number },
    shapes: Shapes,
  ): void {
    const size = letters.size * this.zoom;
    if (size >= READABLE) {
      const said = inContext(words, from, to, false);
      this.pictures.put({ words: said, letters, ink }, { x: this.whole(x), y, place }, shapes);
    } else if (size >= VISIBLE) {
      const high = letters.size * 0.4;
      const bar = { x, y: y + (letters.line - high) / 2, wide, high };
      shapes.box(bar, { place, fill: faded(ink, 0.4), round: high / 2 });
    }
  }
  name(part: Part, cell: Cell, shapes: Shapes): void {
    const label = labelOf(part, cell, { ...this.lettering, isHeld: this.isHeld });
    if (!label) {
      return;
    }
    const { words, letters, rect } = label;
    const { place, look } = cell;
    const { x, y } = rect;
    // The line of the box ends beside it.
    shapes.box(rect, { place, fill: look.fill, round: 3 });
    const line = { words, letters, ink: this.skin.paper.names };
    this.pictures.put(line, { x: this.whole(x + ROOM), y, place }, shapes);
  }
  /** Letters begin on a whole pixel. So while a box glides, they need no new picture for each frame. */
  private whole(x: number): number {
    return Math.round(x * this.scale) / this.scale;
  }
}
