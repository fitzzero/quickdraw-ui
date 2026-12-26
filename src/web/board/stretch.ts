// A hand pulls an edge of what is selected. The page already shows how big that gets, and what the drawing
// would say about it.
import { type Laid, numberOf, rectOf } from "#board/lay";
import type { Reading } from "#board/reading";
import { end, type Point, type Rect, start, stretch } from "#board/rect";
import { resize } from "#board/resize";
import { type Act, draftOf, type Follow, type Ghost, type Tells } from "#web/board/act";
import type { Grip } from "#web/board/grips";
import type { Over } from "#web/board/over";
import { saysSame, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

export class Stretching implements Act {
  readonly cursor: string;
  ghosts: readonly Ghost[] = [];
  private readonly surface: Surface;
  private page: string;
  private path: string;
  /** The page as it was when the hand went down, and the address of the box on that one. */
  private laid: Laid;
  private was: string;
  private readonly box: Sheet["box"];
  private readonly corner: Point;
  private readonly edges: readonly Grip[];
  private readonly slack: number;
  private readonly size: Rect;
  private readonly from: Point;
  private to: Point;
  private reading: Reading | undefined;

  constructor(surface: Surface, sheet: Sheet, edges: readonly Grip[], from: Point) {
    const path = surface.picked ?? sheet.name;
    [this.surface, this.page, this.path, this.was] = [surface, sheet.name, path, path];
    [this.laid, this.box, this.corner] = [sheet.laid, sheet.box, sheet.at];
    [this.edges, this.from, this.to] = [edges, from, from];
    this.slack = 12 / surface.view.zoom;
    this.size = rectOf(sheet.laid.part, numberOf(sheet.laid.page, path));
    this.cursor = cursorOf(edges);
  }
  move(at: Point): void {
    this.to = at;
    const { laid, was, edges, slack, page, from, size } = this;
    const rect = edges.reduce((now, { way, isEnd, share }) => {
      // The edge stays below the hand, also where a box grows to both sides.
      const by = (at[way] - from[way]) / share;
      const [first, last] = [start(now, way), end(now, way)];
      return isEnd ? stretch(now, way, first, last + by) : stretch(now, way, first + by, last);
    }, size);
    const ways = edges.map(({ way }) => way);
    this.reading = resize(laid, was, { rect, ways, slack });
    this.ghosts = this.reading ? [{ page, laid: this.reading.after, box: was }] : [];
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
  /** Nobody may take it away meanwhile. */
  get tells(): Tells {
    return { does: "carries", box: this.path, draft: draftOf(this.rect) };
  }
  show(over: Over): void {
    if (this.reading) {
      over.says(sizeOf(this.reading), this.rect);
    }
  }
}
export const cursorOf = (edges: readonly Grip[]): string => {
  const [one, two] = edges;
  const corner = one?.isEnd === two?.isEnd ? "nwse-resize" : "nesw-resize";
  return two ? corner : one?.way === 0 ? "ew-resize" : "ns-resize";
};
/** What the drawing would say: a number, or that it takes the rest. */
function sizeOf({ changes, rect }: Reading): string {
  const facts = changes.flatMap((one) => (one.do === "set" ? [one.facts] : []));
  if (facts.some(({ rest }) => rest)) {
    return "rest";
  }
  return `${Math.round(rect.wide)} × ${Math.round(rect.high)}`;
}
