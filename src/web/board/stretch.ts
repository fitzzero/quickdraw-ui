// A hand pulls an edge of what is selected. The page already shows how big that gets, and what the drawing
// would say about it.
import { type Laid, numberOf, rectOf } from "#board/lay";
import type { Reading } from "#board/reading";
import { end, type Point, type Rect, start, stretch } from "#board/rect";
import { resize } from "#board/resize";
import type { Act, Ghost } from "#web/board/act";
import type { Grip } from "#web/board/grips";
import type { Over } from "#web/board/over";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

export class Stretching implements Act {
  readonly cursor: string;
  ghosts: readonly Ghost[] = [];
  private readonly surface: Surface;
  private readonly page: string;
  private readonly path: string;
  private readonly laid: Laid;
  private readonly corner: Point;
  private readonly edges: readonly Grip[];
  private readonly slack: number;
  private readonly size: Rect;
  private readonly from: Point;
  private reading: Reading | undefined;

  constructor(surface: Surface, sheet: Sheet, edges: readonly Grip[], from: Point) {
    const path = surface.picked ?? sheet.name;
    [this.surface, this.page, this.path] = [surface, sheet.name, path];
    [this.laid, this.corner, this.edges, this.from] = [sheet.laid, sheet.at, edges, from];
    this.slack = 12 / surface.view.zoom;
    this.size = rectOf(sheet.laid.part, numberOf(sheet.laid.page, path));
    this.cursor = cursorOf(edges);
  }
  move(at: Point): void {
    const { laid, path, edges, slack, page, from, size } = this;
    const rect = edges.reduce((now, { way, isEnd, share }) => {
      // The edge stays below the hand, also where a box grows to both sides.
      const by = (at[way] - from[way]) / share;
      const [first, last] = [start(now, way), end(now, way)];
      return isEnd ? stretch(now, way, first, last + by) : stretch(now, way, first + by, last);
    }, size);
    const ways = edges.map(({ way }) => way);
    this.reading = resize(laid, path, { rect, ways, slack });
    this.ghosts = this.reading ? [{ page, laid: this.reading.after, box: path }] : [];
  }
  end(): void {
    const { reading, surface } = this;
    if (reading && reading.changes.length > 0) {
      surface.make(reading.changes);
    }
  }
  show(over: Over): void {
    const { reading, corner } = this;
    if (reading) {
      const { x, y, wide, high } = reading.rect;
      over.says(sizeOf(reading), { x: x + corner[0], y: y + corner[1], wide, high });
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
