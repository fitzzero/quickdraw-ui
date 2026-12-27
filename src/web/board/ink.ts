// The pen of a board. Lines end where the board's own ruler ends them, because there is no HTML. From afar,
// the board painter turns small lines into gray bars, and then nothing.
import { labelOf, type Lettering, ROOM } from "#board/labels";
import type { BoardRuler, Line } from "#board/letters";
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";
import type { Pen } from "#engine/part";
import type { Shapes } from "#engine/shape";
import type { Color, Skin } from "#skin/skin";
import { inContext } from "#web/context";
import type { Letters } from "#web/letters/letters";

/** The same color, but one sees only so much of it. */
export const faded = (color: Color, part: number): Color =>
  ((color & 0xffffff00) | Math.round((color & 255) * part)) >>> 0;

export class Ink implements Pen {
  lettering: Lettering;
  /** The page as it will be. Its words stand in the same lines while the boxes are on their way. */
  goal: Part | undefined;
  isHeld = false;
  private readonly ruler: BoardRuler;
  private readonly store: Letters;
  private readonly skin: Skin;
  private zoom = 0;

  constructor(ruler: BoardRuler, store: Letters, skin: Skin) {
    this.ruler = ruler;
    this.store = store;
    this.skin = skin;
    const letters = { ...skin.words, ...skin.names };
    this.lettering = { letters, zoom: 1, wideOf: (words, own) => store.wideOf(words, own) };
  }
  /** Updates the zoom for box labels at rest, and says whether it changed. */
  setZoom(zoom: number): boolean {
    if (this.zoom === zoom) {
      return false;
    }
    this.zoom = zoom;
    this.lettering = { ...this.lettering, zoom };
    return true;
  }
  get hasZoom(): boolean {
    return this.zoom > 0;
  }
  // The painter makes the picture of a letter once more when it's gone. So no page has to be drawn anew for that.
  begin(): void {}
  oldest(): number {
    return 0;
  }
  gone(): number {
    return 0;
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
      const said = inContext(words, line.from, line.to, false);
      this.store.put(
        { words: said, letters, ink: color },
        { x: x + left, y: top + k * letters.line, place },
        shapes,
      );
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
    this.store.put(line, { x: x + ROOM, y, place }, shapes);
  }
}
