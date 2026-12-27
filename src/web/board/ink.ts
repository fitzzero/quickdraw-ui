// The pen of a board. Lines end where the board's own ruler ends them, because there is no HTML. From afar,
// the board painter turns small lines into gray bars, and then nothing.
import { labelOf, type Lettering, linesOn, ROOM } from "#board/labels";
import type { BoardRuler, Line } from "#board/letters";
import { slabFor } from "#board/stands-out";
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";
import type { Pen } from "#engine/part";
import type { Rect, Shapes } from "#engine/shape";
import type { Color, Skin } from "#skin/skin";
import { inContext } from "#web/context";
import type { Letters } from "#web/letters/letters";

/** The same color, but one sees only so much of it. */
export const faded = (color: Color, part: number): Color =>
  ((color & 0xffffff00) | Math.round((color & 255) * part)) >>> 0;

/** So much too large or too small a name may get on the way to another zoom, and then it's about to be noticed. */
const OFF = Math.log(1.2);
/** From the side, the zoom is worked out from others. Then it can be the same one, but for the last digits. */
const NOTHING = 1e-9;
/** For which zoom names are drawn on the way to this goal: a bit ahead, so that they stay right for longer. */
function onTheWay(names: number, zoom: number, goal: number): number {
  const way = Math.sign(goal - names);
  const [done, left] = [Math.log(zoom / names) * way, Math.log(goal / zoom) * way];
  if (way === 0 || done < Math.min(OFF, (done + left) / 2)) {
    return names;
  }
  return left <= OFF * 1.5 ? goal : zoom * Math.exp(way * OFF);
}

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
  /**
   * The names of boxes are drawn for one zoom, and each page anew for another one. So while somebody zooms, they stay
   * as they are until that rests. But when the view goes somewhere by itself, `goal` is the zoom that it ends with.
   * Then they change on the way, and nothing jumps at the end. Says whether they are other ones now.
   */
  setZoom(zoom: number, isZooming: boolean, goal = this.zoom): boolean {
    const next = isZooming && this.zoom > 0 ? onTheWay(this.zoom, zoom, goal) : zoom;
    if (Math.abs(this.zoom - next) < next * NOTHING) {
      return false;
    }
    this.zoom = next;
    this.lettering = { ...this.lettering, zoom: next };
    return true;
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
    const { padX, words: letters } = look;
    const isField = kind === "field";
    const whole: Line = { from: 0, to: words.length, wide: (part.w[at] ?? 0) - padX * 2 };
    const lines = isField ? [whole] : this.ruler.linesOf(this.goal ?? part, at);
    // A field shows what it asks for. When nobody can use it, that's as gray as everything else.
    const color = isField && ink === look.ink ? this.skin.paper.hint : ink;
    for (const [k, { x, y }] of linesOn(part, cell, lines).entries()) {
      const { from, to } = lines[k] ?? whole;
      const said = inContext(words, from, to, false);
      this.store.put({ words: said, letters, ink: color }, { x, y, place }, shapes);
    }
  }
  slab(part: Part, cell: Cell): Rect {
    return slabFor(part, cell, this.ruler, this.goal);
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
