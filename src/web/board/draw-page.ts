// A hand pulls on the empty board. A rectangle becomes a page: that of a phone when it's tall, and that of a
// desk when it's wide. A line that goes across a page cuts it, wherever it begins. And one from a page to another
// one is an arrow.
import { cut } from "#board/cut";
import type { Reading } from "#board/reading";
import { between, type Point, type Rect } from "#board/rect";
import { pageFrom } from "#board/view";
import { type Act, draftOf, type Follow, type Ghost, type Tells } from "#web/board/act";
import { type Ask, DrawArrow, pagesOf } from "#web/board/draw-arrow";
import { isLine } from "#web/board/draw-box";
import type { Over } from "#web/board/over";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** Nobody means a page who pulls less than this, in pixels of the window. */
const LEAST = 24;

export class DrawPage implements Act {
  readonly cursor = "crosshair";
  ghosts: readonly Ghost[] = [];
  private readonly surface: Surface;
  private readonly from: Point;
  private readonly slack: number;
  /** What to do with a line that cuts nothing: somebody wants to write on it. */
  private readonly onLine: (line: Rect) => void;
  private readonly ask: Ask;
  private arrow: DrawArrow | undefined;
  private to: Point;
  private page: Rect | undefined;
  private reading: Reading | undefined;

  constructor(
    surface: Surface,
    from: Point,
    slack: number,
    onLine: (line: Rect) => void,
    ask: Ask,
  ) {
    [this.surface, this.from, this.to, this.onLine, this.ask] = [surface, from, from, onLine, ask];
    this.slack = slack / surface.view.zoom;
  }
  private get isLine(): boolean {
    return isLine(between(this.from, this.to), this.slack, this.surface.view.zoom);
  }
  move(at: Point): void {
    const { surface, from } = this;
    this.to = at;
    const { wide, high } = between(from, at);
    const isBig = Math.min(wide, high) * surface.view.zoom > LEAST;
    const [home, goal] = pagesOf(surface, from, at, this.isLine) ?? [];
    this.arrow = home && goal ? new DrawArrow(surface, home, this.ask, () => goal) : undefined;
    this.arrow?.move(at);
    const isPage = isBig && !this.isLine && !this.arrow;
    this.page = isPage ? surface.freePlace(pageFrom(from, at)) : undefined;
    const crossed =
      this.isLine && !this.arrow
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
    const { surface, page, reading, from, to, arrow } = this;
    if (arrow) {
      arrow.end();
    } else if (reading) {
      if (surface.make(reading.changes)) {
        surface.pick(surface.copy.whereIs(reading.box));
      }
    } else if (this.isLine) {
      this.onLine(between(from, to));
    } else if (page) {
      addPage(surface, page);
    }
  }
  follow(to: Follow): void {
    this.arrow?.follow(to);
  }
  get tells(): Tells {
    return { does: "draws", draft: draftOf(between(this.from, this.to)) };
  }
  show(over: Over): void {
    const { from, to, page, arrow } = this;
    const { hand } = over.tint;
    const drawn = between(from, to);
    if (arrow) {
      arrow.show(over);
      return;
    }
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
/** Puts a page there, selects it, and brings it into sight. */
export function addPage(surface: Surface, rect: Rect): void {
  const { x, y, wide, high } = rect;
  const box = { name: "Page", kind: "screen", wide, high } as const;
  if (surface.make([{ do: "add", box }], { places: { Page: [x, y] } })) {
    surface.pick(surface.copy.whereIs("Page"));
    surface.reveal(rect);
  }
}
