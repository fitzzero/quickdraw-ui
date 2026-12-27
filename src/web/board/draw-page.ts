// A hand pulls on the board itself. A rectangle becomes a page: that of a phone when it's tall, and that of a desk when
// it's wide. Or it becomes a part of a back end. With the tool for a box, a line that goes across a page cuts it,
// wherever it begins.
import { cut } from "#board/cut";
import { wordFor } from "#board/labels";
import type { Reading } from "#board/reading";
import { between, type Point, type Rect } from "#board/rect";
import type { Thing } from "#board/thing";
import { pageFrom, PHONE } from "#board/view";
import { type Act, draftOf, type Ghost, type Tells } from "#web/board/act";
import { isLine } from "#web/board/draw-box";
import type { Over } from "#web/board/over";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** Nobody means a page who pulls less than this, in pixels of the window. */
const LEAST = 24;

/** What a tool makes on the board itself. */
export interface Alone {
  /** How far off a hand may be when it draws a line, in pixels of the window. Without any, it never does. */
  readonly slack: number;
  /** A part of a back end. Without one, it's a page. */
  readonly thing: Thing;
  readonly onMade: () => void;
}
export class DrawPage implements Act {
  readonly cursor = "crosshair";
  ghosts: readonly Ghost[] = [];
  private readonly surface: Surface;
  private readonly from: Point;
  private readonly slack: number;
  private readonly alone: Alone;
  private to: Point;
  private page: Rect | undefined;
  private reading: Reading | undefined;

  constructor(surface: Surface, from: Point, alone: Alone) {
    [this.surface, this.from, this.to, this.alone] = [surface, from, from, alone];
    this.slack = alone.slack / surface.view.zoom;
  }
  private get isLine(): boolean {
    const { from, to, slack, surface } = this;
    return slack > 0 && isLine(between(from, to), slack, surface.view.zoom);
  }
  move(at: Point): void {
    const { surface, from } = this;
    this.to = at;
    const { wide, high } = between(from, at);
    const isBig = Math.min(wide, high) * surface.view.zoom > LEAST;
    this.page = isBig && !this.isLine ? surface.freePlace(pageFrom(from, at)) : undefined;
    const crossed = this.isLine
      ? surface.sheetAt([(from[0] + at[0]) / 2, (from[1] + at[1]) / 2])
      : undefined;
    this.reading = crossed && this.cut(crossed);
    const { reading } = this;
    this.ghosts =
      reading && crossed ? [{ page: crossed.name, laid: reading.after, box: reading.box }] : [];
  }
  private cut({ laid, at }: Sheet): Reading | undefined {
    const on = ([x, y]: Point): Point => [x - at[0], y - at[1]];
    return cut(laid, { from: on(this.from), to: on(this.to), slack: this.slack });
  }
  end(): void {
    const { surface, page, reading, alone } = this;
    if (reading && surface.make(reading.changes)) {
      surface.pick(surface.copy.whereIs(reading.box));
      alone.onMade();
    } else if (!reading && page) {
      addPage(surface, page, alone.thing);
      alone.onMade();
    }
  }
  get tells(): Tells {
    return { does: "draws", draft: draftOf(between(this.from, this.to)) };
  }
  show(over: Over): void {
    const { from, to, page } = this;
    const { hand } = over.tint;
    const drawn = between(from, to);
    if (this.isLine) {
      over.line(drawn, hand);
      return;
    }
    if (page) {
      over.box(page, { edge: hand, fill: (hand & 0xffffff00) | 0x14, round: 8 * over.view.zoom });
    }
    over.box(drawn, { edge: over.tint.soft, line: 1, round: 4 });
  }
}
/** Puts a page there, or a part of a back end, selects it, and brings it into sight. */
function addPage(surface: Surface, rect: Rect, thing: Thing): void {
  const { x, y, wide, high } = rect;
  const name = thing === undefined ? "Page" : wordFor(thing);
  // Such a part is as high as what is in it.
  const box =
    thing === undefined
      ? ({ name, kind: "screen", wide, high } as const)
      : { name, kind: thing, ...(wide !== PHONE[0] && { wide }) };
  if (surface.make([{ do: "add", box }], { places: { [name]: [x, y] } })) {
    surface.pick(surface.copy.whereIs(name));
    surface.reveal(rect);
  }
}
/** The same around this point of the board, as large as the last page, or as one that fits the window. */
export function putPage(surface: Surface, [x, y]: Point, thing?: Thing): void {
  const { wide, high } = sizeOfNext(surface, thing);
  addPage(surface, surface.freePlace({ x: x - wide / 2, y: y - high / 2, wide, high }), thing);
}
/** So large a part of a back end is, as long as there is nothing in it. */
const EMPTY = { wide: PHONE[0], high: 90 };
function sizeOfNext({ pane, sheets }: Surface, thing: Thing): Pick<Rect, "wide" | "high"> {
  if (thing !== undefined) {
    return EMPTY;
  }
  const last = sheets.all.filter(({ box }) => box.kind === "screen").at(-1);
  const { wide = PHONE[0], high = PHONE[1] } =
    last?.box ?? pageFrom([0, 0], pane.wide < 700 ? [1, 2] : [2, 1]);
  return { wide, high };
}
