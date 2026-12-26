// A hand pulls in a page. A rectangle becomes a box, and a line right across a box cuts it in two. Before the
// hand lets go, the page shows where that lands.
import { cut } from "#board/cut";
import { type Landing, Search } from "#board/land";
import type { Laid } from "#board/lay";
import { type Pull, type Reading, steady } from "#board/reading";
import { between, type Point, type Rect } from "#board/rect";
import { type Act, draftOf, type Follow, type Ghost, type Tells } from "#web/board/act";
import { choiceOf } from "#web/board/choice";
import type { Over } from "#web/board/over";
import { saysSame, type Sheet } from "#web/board/sheets";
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
  private to: Point;
  /** What is still looking for a place, and up to where the hand had pulled for that. */
  private search: Search | undefined;
  private searched: Point | undefined;
  private landings: readonly Landing[] = [];
  private reading: Reading | undefined;

  constructor(surface: Surface, { name, box, laid, at }: Sheet, from: Point, slack: number) {
    [this.surface, this.page, this.box] = [surface, name, box];
    [this.laid, this.corner] = [laid, at];
    this.slack = slack / surface.view.zoom;
    this.from = [from[0] - at[0], from[1] - at[1]];
    this.to = this.from;
    const { last } = surface;
    const isQuick = last?.page === name && performance.now() - last.when < QUICK;
    this.last = isQuick ? last : undefined;
  }
  private get drawn(): Rect {
    return between(this.from, this.to);
  }
  private get pull(): Pull {
    const { from, to, slack } = this;
    return { from, to, slack };
  }
  private get isBox(): boolean {
    const { drawn, slack, surface } = this;
    const { zoom } = surface.view;
    return !isLine(drawn, slack, zoom) && Math.min(drawn.wide, drawn.high) * zoom > LEAST;
  }
  get isBusy(): boolean {
    return this.isBox && this.searched !== this.to;
  }
  move([x, y]: Point): void {
    const { corner, slack } = this;
    const to = steady(this.to, [x - corner[0], y - corner[1]], slack);
    if (to[0] !== this.to[0] || to[1] !== this.to[1]) {
      this.to = to;
    }
    if (!this.isBox) {
      this.cut();
    } else if (this.isBusy || this.search) {
      this.look(performance.now() + LONG);
    }
  }
  private cut(): void {
    const { laid, pull, drawn, slack, surface } = this;
    const isCut = isLine(drawn, slack, surface.view.zoom);
    [this.search, this.searched] = [undefined, undefined];
    this.found(isCut ? cut(laid, pull) : undefined, []);
  }
  /** Looks for a place until then. When it isn't done, the next picture goes on for the same pull. */
  private look(until: number): void {
    const { laid, last, pull, to } = this;
    if (!this.search) {
      this.search = new Search(laid, pull, { name: "Box" }, last);
      this.searched = to;
    }
    const landings = this.search.go(() => performance.now() > until);
    if (landings) {
      this.search = undefined;
      this.found(landings[0], landings);
    }
  }
  private found(reading: Reading | undefined, landings: readonly Landing[]): void {
    const { page } = this;
    [this.reading, this.landings] = [reading, landings];
    this.ghosts = reading ? [{ page, laid: reading.after, box: reading.box }] : [];
  }
  follow(to: Follow): void {
    this.page = to(this.page);
  }
  /** Where the hand let go counts, and not where it was a moment before. */
  private finish(): void {
    while (this.isBusy || this.search) {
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
      [this.laid, this.search, this.searched] = [sheet.laid, undefined, undefined];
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
    const { reading, landings, page, drawn } = this;
    if (!reading || reading.changes.length === 0 || !surface.make(reading.changes)) {
      return;
    }
    const box = surface.copy.whereIs(reading.box);
    if (reading.how !== "cut") {
      surface.last = { page, drawn, rect: reading.rect, when: performance.now() };
      surface.choice = choiceOf(box, landings);
    }
    surface.pick(box);
  }
  /** On the board, and not on the page. */
  private get pulled(): Rect {
    const { drawn, corner } = this;
    return { ...drawn, x: drawn.x + corner[0], y: drawn.y + corner[1] };
  }
  get tells(): Tells {
    return { does: "draws", draft: draftOf(this.pulled) };
  }
  show(over: Over): void {
    const { slack, pulled: rect } = this;
    if (isLine(rect, slack, over.view.zoom)) {
      over.line(rect, over.tint.hand);
    } else {
      over.box(rect, { edge: over.tint.soft, line: 1, round: 4 });
    }
  }
}
