// A hand pulls in a page. A rectangle becomes a box, and a line right across a box cuts it in two. Before the
// hand lets go, the page shows where that lands.
import { cut } from "#board/cut";
import { land, type Landing } from "#board/land";
import type { Laid } from "#board/lay";
import { type Pull, type Reading, steady } from "#board/reading";
import { between, type Point, type Rect } from "#board/rect";
import type { Act, Ghost } from "#web/board/act";
import { choiceOf } from "#web/board/choice";
import type { Over } from "#web/board/over";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** Shorter than this, nobody means a line, in pixels of the window. */
const LONG = 48;
/** Whether it's a line, as straight as a hand draws one. `slack` is how far off it may be. */
export const isLine = ({ wide, high }: Rect, slack: number, zoom: number): boolean =>
  Math.max(wide, high) * zoom > LONG &&
  Math.min(wide, high) < Math.max(slack * 1.3, Math.max(wide, high) * 0.05);

export class DrawBox implements Act {
  readonly cursor = "crosshair";
  ghosts: readonly Ghost[] = [];
  private readonly surface: Surface;
  private readonly page: string;
  /** The page as it was when the hand went down. Otherwise boxes that make room would change the answer. */
  private readonly laid: Laid;
  private readonly corner: Point;
  private readonly from: Point;
  /** How far off this hand may be, in pixels of the page. */
  private readonly slack: number;
  private to: Point;
  private landings: readonly Landing[] = [];
  private reading: Reading | undefined;

  constructor(surface: Surface, { name, laid, at }: Sheet, from: Point, slack: number) {
    [this.surface, this.page, this.laid, this.corner] = [surface, name, laid, at];
    this.slack = slack / surface.view.zoom;
    this.from = [from[0] - at[0], from[1] - at[1]];
    this.to = this.from;
  }
  move([x, y]: Point): void {
    const { corner, slack, from, laid, page, surface } = this;
    this.to = steady(this.to, [x - corner[0], y - corner[1]], slack);
    const pull: Pull = { from, to: this.to, slack };
    const drawn = between(from, this.to);
    const { zoom } = surface.view;
    const isCut = isLine(drawn, slack, zoom);
    const isBig = Math.min(drawn.wide, drawn.high) * zoom > 5;
    const last = surface.last?.page === page ? surface.last : undefined;
    this.landings = !isCut && isBig ? land(laid, pull, { name: "Box" }, last) : [];
    this.reading = isCut ? cut(laid, pull) : this.landings[0];
    const { reading } = this;
    this.ghosts = reading ? [{ page, laid: reading.after, box: reading.box }] : [];
  }
  end(): void {
    const { surface, reading, landings, page, from, to } = this;
    if (!reading || reading.changes.length === 0 || !surface.make(reading.changes)) {
      return;
    }
    const box = surface.copy.whereIs(reading.box);
    surface.pick(box);
    if (reading.how !== "cut") {
      surface.last = { page, drawn: between(from, to), rect: reading.rect };
      surface.choice = choiceOf(landings);
      surface.ears.refresh();
    }
  }
  show(over: Over): void {
    const { from, to, corner, slack } = this;
    const { x, y, wide, high } = between(from, to);
    const rect = { x: x + corner[0], y: y + corner[1], wide, high };
    if (isLine(rect, slack, over.view.zoom)) {
      over.line(rect, over.tint.hand);
    } else {
      over.box(rect, { edge: over.tint.soft, line: 1, round: 4 });
    }
  }
}
