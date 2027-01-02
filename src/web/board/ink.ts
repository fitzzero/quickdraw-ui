// The pen of a board. Lines end where the board's own ruler ends them, because there is no HTML. From afar,
// the board painter turns small lines into gray bars, and then nothing.
import {
  type BoardRuler,
  canWrap,
  labelOf,
  type Lettering,
  type Line,
  linesOn,
  ROOM,
  slabFor,
} from "#board/labels";
import type { Part } from "#engine/given";
import { type Cell, isEntry } from "#engine/page";
import { type Pen, putSwatch, signAt } from "#engine/part";
import type { Rect, Shapes } from "#engine/shape";
import { putSlide, slideIn } from "#engine/slider";
import { type Color, signFor, type Skin } from "#skin/skin";
import { hasSides, type Light, putLight, putLitSign, putSides } from "#web/board/sides";
import { inContext, RIGHT_TO_LEFT } from "#web/context";
import type { Letters } from "#web/letters/letters";

export { faded } from "#web/board/tint";
export type { Light };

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
  /** It says neither the names of boxes nor their states. */
  isQuiet = false;
  /** It leaves out what stands at the edges. A box that shows nothing but its name still does that. */
  isWalk = false;
  private readonly ruler: BoardRuler;
  readonly store: Letters;
  readonly skin: Skin;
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

  /** Set by whoever draws the pages: what stands behind a box that can be there any number of times. */
  behind?: NonNullable<Pen["behind"]>;
  /** A part used again says so with its edge. */
  isDotted({ box }: Cell): boolean {
    return box.same !== undefined;
  }
  private goalFor(part: Part): Part {
    return this.goal?.list === part.list ? this.goal : part;
  }
  write(part: Part, cell: Cell, ink: Color, shapes: Shapes): void {
    if (cell.slide) {
      // A drawing says no number. So its knob stands in the middle.
      putSlide(part, cell, slideIn(part, cell, 0.5), shapes);
      return;
    }
    const { at, look, box } = cell;
    const { kind } = box;
    const words = part.words[at] ?? "";
    const hasSign = look.tail > 0;
    if (hasSign) {
      this.end(part, cell, ink, shapes);
    }
    if (words === "" || kind === "picture" || kind === "model") {
      return;
    }
    const { padX, lead, tail } = look;
    const room = Math.max(0, (part.w[at] ?? 0) - padX * 2 - lead - tail);
    const whole: Line = { from: 0, to: words.length, wide: room };
    const lines = canWrap(cell) ? this.ruler.linesOf(this.goalFor(part), at) : [whole];
    this.putLines(part, cell, words, lines, whole, ink, hasSign ? room : undefined, shapes);
  }
  private putLines(
    part: Part,
    cell: Cell,
    words: string,
    lines: readonly Line[],
    whole: Line,
    ink: Color,
    signRoom: number | undefined,
    shapes: Shapes,
  ): void {
    const { look, place, rolls = place } = cell;
    const color = isEntry(cell) && ink === look.ink ? this.skin.paper.hint : ink;
    const clip = signRoom ?? (cell.clamp === undefined ? undefined : whole.wide);
    for (const [k, { x, y }] of linesOn(part, cell, lines).entries()) {
      this.store.put(
        { words: lineWords(words, lines[k] ?? whole), letters: look.words, ink: color },
        { x, y, place: rolls, ...(clip !== undefined && { room: clip }) },
        shapes,
      );
    }
  }
  /** As on a page that runs: at the end, one sees that a press opens something. */
  private end(part: Part, cell: Cell, ink: Color, shapes: Shapes): void {
    if (cell.picks === "color") {
      putSwatch(part, cell, { ink, chosen: 0 }, shapes);
      return;
    }
    const { look, picks } = cell;
    const says = signFor(picks);
    const spot = signAt(part, cell, this.store.wideOf(says, look.words));
    this.store.put({ words: says, letters: look.words, ink }, spot, shapes);
  }
  slab(part: Part, cell: Cell): Rect {
    return slabFor(part, cell, this.ruler, this.goalFor(part));
  }
  rows(part: Part, cell: Cell): readonly Part[] {
    return this.ruler.rows(this.goalFor(part), cell.at) as readonly Part[];
  }
  /** Whatever stands at the edge of a box: its name, and its states or the sign of a part that is used again. */
  name(part: Part, cell: Cell, shapes: Shapes): void {
    const { place, named } = cell;
    if (this.isQuiet || (this.isWalk && named !== "middle")) {
      return;
    }
    const lettering = { ...this.lettering, isHeld: this.isHeld };
    const label = labelOf(part, cell, lettering);
    const { isLabel } = shapes;
    if (label) {
      const { words, letters, rect } = label;
      const { x, y } = rect;
      // One in the middle of its box stands on no edge.
      shapes.isLabel = isLabel && named !== "middle";
      // The line of the box ends beside it.
      shapes.box(rect, { place, fill: cell.look.fill, round: 3 });
      const line = { words, letters, ink: this.skin.paper.names };
      this.store.put(line, { x: x + ROOM, y, place }, shapes);
      shapes.isLabel = isLabel;
    }
    if (!this.isWalk) {
      putSides(part, cell, shapes, { ...this, lettering });
    }
  }
  light(part: Part, cell: Cell, light: Light, shapes: Shapes): void {
    putLight(part, cell, shapes, light, this);
  }
  sign(part: Part, cell: Cell, shapes: Shapes): void {
    putLitSign(part, cell, shapes, this);
  }
  hasMore(part: Part, cell: Cell): boolean {
    return !this.isQuiet && !this.isWalk && hasSides(part, cell);
  }
}
function lineWords(words: string, { from, to, hasEllipsis }: Line): string {
  const own = hasEllipsis
    ? inContext(words.slice(from, to), 0, to - from, false)
    : inContext(words, from, to, false);
  const mark = hasEllipsis && RIGHT_TO_LEFT.test(own) ? "\u200e" : "";
  return hasEllipsis ? `${own}${mark}…` : own;
}
