// Puts the pages that can be seen into a picture. While somebody only moves the view, no page is drawn anew.
// It gets another row in the table of places.
import { end, type Rect } from "#board/rect";
import { onPane, type Pane, type View } from "#board/view";
import { Composer, type Scene } from "#engine/frame";
import type { Part } from "#engine/given";
import { type Drawn, drawPart } from "#engine/part";
import type { Clip } from "#engine/places";
import type { Ink } from "#web/board/ink";
import type { Paint } from "#web/board/paint";
import { shade } from "#web/board/shadow";
import type { Sheet } from "#web/board/sheets";

export interface Seen {
  readonly view: View;
  readonly pane: Pane;
  readonly sheets: readonly Sheet[];
  /** Somebody zooms right now. Then nothing stands on whole pixels, or it would tremble. */
  readonly isZooming: boolean;
  /** The zoom that this is going to end with, when the view goes somewhere by itself. */
  readonly goal?: number | undefined;
}
export class Spread implements Scene {
  readonly composer = new Composer(this);
  /** The number of the oldest picture of letters in it. */
  oldest = 0;
  private ink: Ink | undefined;
  private paint: Paint | undefined;
  private readonly sheetOf = new Map<Part, Sheet>();

  add(seen: Seen, paint: Paint, ink: Ink): void {
    const { view, pane, sheets, isZooming } = seen;
    const { composer, sheetOf } = this;
    [this.paint, this.ink] = [paint, ink];
    this.oldest = Number.POSITIVE_INFINITY;
    sheetOf.clear();
    const { density } = paint;
    const clip = clipOf(pane, density);
    const scale = view.zoom * density;
    for (const sheet of sheets) {
      const { part } = sheet.glide;
      const rect = inPane(sheet, view, pane);
      if (part.isThere[0] && isIn(rect, pane)) {
        sheetOf.set(part, sheet);
        // A page lies on the board, so it has a shadow.
        shade(composer, rect, paint);
        // At rest, a page begins on a whole pixel, and so do all lines and letters in it.
        const [x, y] = [rect.x, rect.y].map((size) =>
          isZooming ? size * density : Math.round(size * density),
        ) as [number, number];
        composer.add(part, { x, y, scale, clip, isMoving: isZooming });
      }
    }
  }

  // --- what the composer asks

  drawnOf(part: Part): Drawn {
    const { sheetOf, paint, ink } = this;
    const { drawn, glide, isHeld = false } = sheetOf.get(part) as Sheet;
    if (paint && ink && (drawn.moves !== part.moves || drawn.since < ink.gone())) {
      [ink.goal, ink.isHeld] = [glide.goal.part, isHeld];
      drawPart(part, paint.skin.paper, ink, drawn, -1);
    }
    this.oldest = Math.min(this.oldest, drawn.since);
    return drawn;
  }
  rowsOf(): readonly Part[] {
    return [];
  }
  scrolledTo(): number {
    return 0;
  }
}
export const clipOf = ({ wide, high }: Pane, density: number): Clip => ({
  ...{ left: 0, top: 0, right: wide * density, bottom: high * density, round: 0 },
});
/** Where one sees a page right now. */
function inPane({ glide, at }: Sheet, view: View, pane: Pane): Rect {
  const [x, y] = onPane(view, pane, at);
  const { w, h } = glide.part;
  return { x, y, wide: (w[0] ?? 0) * view.zoom, high: (h[0] ?? 0) * view.zoom };
}
/** With its name above it. */
const isIn = (rect: Rect, { wide, high }: Pane): boolean =>
  rect.x < wide && rect.y < high && end(rect, 0) > 0 && end(rect, 1) > 0;
