// A hand pulls on the board itself. A rectangle becomes a page: that of a phone when it's tall, and that of a desk when
// it's wide. Or it becomes a part of a back end. With the tool for a box, a line that goes across a page cuts it,
// wherever it begins.
import { cut } from "#board/cut";
import type { Reading } from "#board/reading";
import { between, type Point, type Rect } from "#board/rect";
import type { Thing } from "#board/thing";
import { type Act, draftOf, type Ghost, type Over, type Tells } from "#web/board/act";
import { addPage, pageOfPull, showPage } from "#web/board/add-page";
import { isLine } from "#web/board/draw-box";
import type { Sheet } from "#web/board/sheets";
import { PageSnapping, type Reach } from "#web/board/snap-page";
import type { Surface } from "#web/board/surface";

/** Nobody means a page who pulls less than this, in pixels of the window. */
const LEAST = 24;

/** What a tool makes on the board itself. */
export interface Alone {
  /** How far off a hand may be when it draws a line, in pixels of the window. Without any, it never does. */
  readonly slack: number;
  /** A part of a back end. Without one, it's a page. */
  readonly thing: Thing;
  /** What it's called. A line across a page makes a box in there, and that has an address. */
  readonly onMade: (name: string) => void;
}
export class DrawPage implements Act {
  readonly cursor = "crosshair";
  ghosts: readonly Ghost[] = [];
  private readonly surface: Surface;
  private readonly from: Point;
  private readonly slack: number;
  private readonly alone: Alone;
  private readonly snapping: PageSnapping;
  private to: Point;
  private page: Rect | undefined;
  private reading: Reading | undefined;

  constructor(surface: Surface, from: Point, alone: Alone, reach?: Reach) {
    [this.surface, this.from, this.to, this.alone] = [surface, from, from, alone];
    this.slack = alone.slack / surface.view.zoom;
    this.snapping = new PageSnapping(surface, reach, []);
  }
  get isBusy(): boolean {
    return this.snapping.isStale;
  }
  private get isLine(): boolean {
    const { from, to, slack, surface } = this;
    return slack > 0 && isLine(between(from, to), slack, surface.view.zoom);
  }
  move(at: Point): void {
    const { surface, from, alone } = this;
    this.to = at;
    this.snapping.listen();
    const { wide, high } = between(from, at);
    const isBig = Math.min(wide, high) * surface.view.zoom > LEAST;
    this.page = isBig && !this.isLine ? this.placed(pageOfPull(from, at, alone.thing)) : undefined;
    const crossed = this.isLine
      ? surface.sheetAt([(from[0] + at[0]) / 2, (from[1] + at[1]) / 2])
      : undefined;
    this.reading = crossed && this.cut(crossed);
    const { reading } = this;
    this.ghosts =
      reading && crossed ? [{ page: crossed.name, laid: reading.after, box: reading.box }] : [];
  }
  /** A page has the size of a screen, so only its corner is where the hand has pulled it. A part is also as wide. */
  private placed(raw: Rect): Rect {
    const { snapping, alone } = this;
    return alone.thing === undefined ? snapping.put(raw, "drawn").rect : snapping.draw(raw);
  }
  private cut({ laid, at }: Sheet): Reading | undefined {
    const on = ([x, y]: Point): Point => [x - at[0], y - at[1]];
    return cut(laid, { from: on(this.from), to: on(this.to), slack: this.slack });
  }
  end(): void {
    const { surface, page, reading, alone } = this;
    let made: string | undefined;
    if (reading && surface.make(reading.changes)) {
      made = surface.copy.whereIs(reading.box);
      surface.pick(made);
    } else if (!reading && page) {
      made = addPage(surface, page, alone.thing);
    }
    if (made !== undefined) {
      alone.onMade(made);
    }
  }
  get hints(): PageSnapping["hints"] {
    return this.snapping.hints;
  }
  get tells(): Tells {
    const { page, snapping, from, to } = this;
    const draft = draftOf(page ?? between(from, to));
    return { does: "draws", draft, ...(page && { lines: snapping.lines }) };
  }
  show(over: Over): void {
    const { from, to, page, snapping } = this;
    const { hand } = over.tint;
    const drawn = between(from, to);
    if (this.isLine) {
      over.line(drawn, hand);
      return;
    }
    if (page) {
      showPage(over, page);
      snapping.show(over);
    }
    over.box(drawn, { edge: over.tint.soft, line: 1, round: 4 });
  }
}
