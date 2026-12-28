// A hand pulls in a page. A rectangle becomes what its tool makes, and with the tool for a box, a line right across
// another one cuts that in two. Before the hand lets go, the page shows where it lands.
import { cut } from "#board/cut";
import type { Laid } from "#board/lay";
import { type Pull, type Reading, steady } from "#board/reading";
import { between, type Point, type Rect } from "#board/rect";
import { leastHighOf, type Thing } from "#board/thing";
import { type Act, draftOf, type Follow, type Ghost, type Over, type Tells } from "#web/board/act";
import { Finder } from "#web/board/finder";
import { saysSame, type Sheet } from "#web/board/sheets";
import { BoxSnapping, type Reach } from "#web/board/snap-box";
import type { Surface } from "#web/board/surface";

/** Whoever draws the next box within so many milliseconds hasn't seen where the last one went. */
const QUICK = 1100;
/** So many milliseconds of a picture may go by with looking for a place. On a full page it goes on in the next. */
const LONG = 3.5;
/** Shorter than this, nobody means a line, in pixels of the window. */
const LINE = 48;
/** Smaller than this, it isn't a box yet. */
const LEAST = 5;
/** Whether it's a line, as straight as a hand draws one. `slack` is how far off it may be. */
export const isLine = ({ wide, high }: Rect, slack: number, zoom: number): boolean =>
  Math.max(wide, high) * zoom > LINE &&
  Math.min(wide, high) < Math.max(slack * 1.3, Math.max(wide, high) * 0.05);

/** What a tool makes, and who hears about that. */
export interface Making {
  readonly thing?: Thing;
  /** It's there, at this address. */
  readonly onMade?: (box: string) => void;
}
export class DrawBox implements Act {
  readonly cursor = "crosshair";
  ghosts: readonly Ghost[] = [];
  private readonly surface: Surface;
  private page: string;
  /** The page as it was when the hand went down. Otherwise boxes that make room would change the answer. */
  private laid: Laid;
  private readonly box: Sheet["box"];
  private readonly corner: Point;
  private readonly from: Point;
  /** How far off this hand may be, in pixels of the page. */
  private readonly slack: number;
  private readonly last: Surface["last"];
  /** Where the hand is, but it doesn't tremble along. That decides where the box lands. */
  private to: Point;
  private hand: Point;
  private readonly making: Making;
  private readonly snapping: BoxSnapping;
  /** What looks for a place, and up to where the hand had pulled for that. */
  private finder: Finder;
  private searched: Point | undefined;
  private reading: Reading | undefined;

  constructor(
    surface: Surface,
    { name, box, laid, at }: Sheet,
    from: Point,
    reach: Reach,
    making: Making = {},
  ) {
    [this.surface, this.page, this.box, this.making] = [surface, name, box, making];
    [this.laid, this.corner] = [laid, at];
    this.slack = reach.slack / surface.view.zoom;
    this.snapping = new BoxSnapping(surface, reach, []);
    this.from = [from[0] - at[0], from[1] - at[1]];
    [this.to, this.hand] = [this.from, this.from];
    const { last } = surface;
    const isQuick = last?.page === name && performance.now() - last.when < QUICK;
    this.last = isQuick ? last : undefined;
    this.finder = new Finder(laid, making.thing, this.last);
  }
  private get drawn(): Rect {
    const { from, to, making } = this;
    const drawn = between(from, to);
    return { ...drawn, high: Math.max(drawn.high, leastHighOf(making.thing) ?? 0) };
  }
  private get pull(): Pull {
    const { from, slack, drawn, to } = this;
    const { x, y, wide, high } = drawn;
    // Only words can be higher than what somebody has pulled.
    const isSame = high === Math.abs(to[1] - from[1]);
    return isSame ? { from, to, slack } : { from: [x, y], to: [x + wide, y + high], slack };
  }
  private get isLine(): boolean {
    const { drawn, slack, surface, making } = this;
    const isWords = leastHighOf(making.thing) !== undefined;
    return !isWords && isLine(drawn, slack, surface.view.zoom);
  }
  private get isBox(): boolean {
    const { drawn, surface } = this;
    return !this.isLine && Math.min(drawn.wide, drawn.high) * surface.view.zoom > LEAST;
  }
  get isBusy(): boolean {
    return this.isBox && (this.searched !== this.to || this.finder.isBusy || this.snapping.isStale);
  }
  move([x, y]: Point): void {
    const { corner, slack, snapping } = this;
    const isOther = snapping.isStale;
    snapping.listen();
    this.hand = [x - corner[0], y - corner[1]];
    const to = steady(this.to, this.hand, slack);
    if (to[0] !== this.to[0] || to[1] !== this.to[1]) {
      this.to = to;
    }
    if (!this.isBox) {
      this.cut();
    } else if (isOther || this.isBusy || this.finder.isBusy) {
      this.look(performance.now() + LONG);
    }
  }
  /** Only with the tool for a plain box. With any other one, a line is nothing yet. */
  private cut(): void {
    const { laid, pull, making } = this;
    this.anew();
    this.found(this.isLine && making.thing === undefined ? cut(laid, pull) : undefined);
  }
  private anew(): void {
    this.searched = undefined;
    this.finder = new Finder(this.laid, this.making.thing, this.last);
  }
  /** Looks for a place until then. When it isn't done, the next picture goes on for the same pull. */
  private look(until: number): void {
    const { finder, pull, to } = this;
    if (!finder.isBusy) {
      this.searched = to;
    }
    const landing = finder.find({ pull }, until);
    if (landing) {
      this.found(landing === "none" ? undefined : landing);
    }
  }
  private found(landing: Reading | undefined): void {
    const reading = this.snapping.fit(landing, this.finder.pulled, this.corner);
    this.reading = reading;
    this.ghosts = reading ? [{ page: this.page, laid: reading.after, box: reading.box }] : [];
  }
  follow(to: Follow): void {
    this.page = to(this.page);
  }
  /** Where the hand let go counts, and not where it was a moment before. */
  private finish(): void {
    while (this.isBusy || (this.isBox && this.finder.isBusy)) {
      this.look(Number.POSITIVE_INFINITY);
    }
  }
  /**
   * Somebody else has drawn on this page since the hand went down. So the same pull looks for its place once
   * more, on the page as it is now. Says whether the page is still there.
   */
  private lookAgain(): boolean {
    const sheet = this.surface.sheetNamed(this.page);
    if (sheet && !saysSame(sheet.box, this.box)) {
      this.laid = sheet.laid;
      this.snapping.forget();
      this.anew();
      if (!this.isBox) {
        this.cut();
      }
    }
    return sheet !== undefined;
  }
  end(): void {
    const { surface } = this;
    if (!this.lookAgain()) {
      surface.lose(this.page);
      return;
    }
    this.finish();
    const { reading, finder, page, drawn, making } = this;
    if (!reading || reading.changes.length === 0 || !surface.make(reading.changes)) {
      return;
    }
    const box = surface.copy.whereIs(reading.box);
    if (reading.how !== "cut") {
      surface.last = { page, drawn, rect: reading.rect, when: performance.now() };
      surface.choice = finder.choiceFor(box, reading);
    }
    surface.pick(box);
    making.onMade?.(box);
  }
  /** What the hand has pulled right now, on the board. */
  private get pulled(): Rect {
    const { from, hand, corner } = this;
    const rect = between(from, hand);
    return { ...rect, x: rect.x + corner[0], y: rect.y + corner[1] };
  }
  get hints(): BoxSnapping["hints"] {
    return this.snapping.hints;
  }
  get tells(): Tells {
    return { does: "draws", draft: draftOf(this.pulled), lines: this.snapping.lines };
  }
  show(over: Over): void {
    const { pulled: rect, snapping } = this;
    snapping.show(over);
    if (this.isLine) {
      over.line(rect, over.tint.hand);
    } else {
      over.box(rect, { edge: over.tint.soft, line: 1, round: 4 });
    }
  }
}
