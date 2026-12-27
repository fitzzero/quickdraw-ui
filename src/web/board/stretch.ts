// A hand pulls an edge of what is selected. The page already shows how big that gets, and what the drawing would say about
// it. Mostly that's as large as something beside it.
import { type Laid, numberOf, rectOf } from "#board/lay";
import type { Reading } from "#board/reading";
import { end, type Point, type Rect, start, stretch } from "#board/rect";
import { resize } from "#board/resize";
import { type Act, draftOf, type Follow, type Ghost, type Over, type Tells } from "#web/board/act";
import type { Grip } from "#web/board/grips";
import { saysSame, type Sheet } from "#web/board/sheets";
import { BoxSnapping } from "#web/board/snap-box";
import { PageSnapping, type Reach } from "#web/board/snap-page";
import type { Surface } from "#web/board/surface";

export class Stretching implements Act {
  readonly cursor: string;
  ghosts: readonly Ghost[] = [];
  private readonly surface: Surface;
  private readonly snapping: PageSnapping | BoxSnapping;
  private page: string;
  private path: string;
  /** The page as it was when the hand went down, and the address of the box on that one. */
  private laid: Laid;
  private was: string;
  private readonly box: Sheet["box"];
  private readonly corner: Point;
  private readonly edges: readonly Grip[];
  private readonly size: Rect;
  private readonly from: Point;
  private to: Point;
  private reading: Reading | undefined;

  constructor(surface: Surface, sheet: Sheet, edges: readonly Grip[], from: Point, reach?: Reach) {
    const path = surface.picked ?? sheet.name;
    [this.surface, this.page, this.path, this.was] = [surface, sheet.name, path, path];
    [this.laid, this.box, this.corner] = [sheet.laid, sheet.box, sheet.at];
    [this.edges, this.from, this.to] = [edges, from, from];
    this.snapping = new (path === sheet.name ? PageSnapping : BoxSnapping)(surface, reach);
    this.size = rectOf(sheet.laid.part, numberOf(sheet.laid.page, path));
    this.cursor = cursorOf(edges);
    // And as large as another one it can be already.
    this.readingOf(this.size);
  }
  get isBusy(): boolean {
    return this.snapping.isStale;
  }
  move(at: Point): void {
    this.to = at;
    this.snapping.listen();
    const { was, edges, page, from, size } = this;
    const rect = edges.reduce((now, { way, isEnd, share }) => {
      // The edge stays below the hand, also where a box grows to both sides.
      const by = (at[way] - from[way]) / share;
      const [first, last] = [start(now, way), end(now, way)];
      return isEnd ? stretch(now, way, first, last + by) : stretch(now, way, first + by, last);
    }, size);
    this.reading = this.readingOf(rect);
    this.ghosts = this.reading ? [{ page, laid: this.reading.after, box: was }] : [];
  }
  private readingOf(rect: Rect): Reading | undefined {
    const { laid, was, corner, edges, snapping, page } = this;
    if (snapping instanceof BoxSnapping) {
      const shares = new Map(edges.map(({ way, share }) => [way, share]));
      return snapping.pull(laid, was, corner, rect, shares)?.reading;
    }
    const ways = edges.map(({ way }) => way);
    const own = snapping.stretch({ ...rect, x: corner[0], y: corner[1] }, ways, page);
    return resize(laid, was, { rect: own, ways, slack: 0, exact: ways });
  }
  follow(to: Follow): void {
    [this.page, this.path] = [to(this.page), to(this.path)];
  }
  end(): void {
    const { surface, path } = this;
    const sheet = surface.sheetNamed(this.page);
    if (!sheet || !surface.has(path)) {
      surface.lose(path);
      return;
    }
    if (!saysSame(sheet.box, this.box)) {
      // Somebody else has drawn on this page meanwhile. The box gets as big all the same.
      [this.laid, this.was] = [sheet.laid, path];
      if (this.snapping instanceof BoxSnapping) {
        this.snapping.forget();
      }
      this.move(this.to);
    }
    const { reading } = this;
    if (reading && reading.changes.length > 0) {
      surface.make(reading.changes);
    }
  }
  /** The box as it would be, on the board. */
  private get rect(): Rect {
    const { reading, corner, size } = this;
    const { x, y, wide, high } = reading?.rect ?? size;
    return { x: x + corner[0], y: y + corner[1], wide, high };
  }
  get hints(): PageSnapping["hints"] {
    return this.snapping.hints;
  }
  /** Nobody may take it away meanwhile. */
  get tells(): Tells {
    const { path, rect, snapping } = this;
    return { does: "carries", box: path, draft: draftOf(rect), lines: snapping.lines };
  }
  show(over: Over): void {
    if (this.reading) {
      this.snapping.show(over);
    }
  }
}
export const cursorOf = (edges: readonly Grip[]): string => {
  const [one, two] = edges;
  const corner = one?.isEnd === two?.isEnd ? "nwse-resize" : "nesw-resize";
  return two ? corner : one?.way === 0 ? "ew-resize" : "ns-resize";
};
