// Puts the pages that can be seen into a picture. While somebody only moves the view, no page is drawn anew.
// It gets another row in the table of places.
import { end, type Rect } from "#board/rect";
import { onPane, type Pane, type View } from "#board/view";
import { Composer, type Scene } from "#engine/frame";
import type { Part } from "#engine/given";
import { type Drawn, drawPart } from "#engine/part";
import type { Clip } from "#engine/places";
import type { Sheet } from "#web/board/sheets";
import type { Paint } from "#web/board/paint";
import type { Writing } from "#web/board/writing";

export interface Seen {
  readonly view: View;
  readonly pane: Pane;
  readonly sheets: readonly Sheet[];
  /** Somebody zooms right now. Then nothing stands on whole pixels, or it would tremble. */
  readonly isZooming: boolean;
  /** Letters keep the pictures that they have, although those are for another zoom. */
  readonly keepsLetters: boolean;
}
export class Spread implements Scene {
  readonly composer = new Composer(this);
  /** The number of the oldest picture of letters in it. */
  oldest = 0;
  private writing: Writing | undefined;
  private paint: Paint | undefined;
  private readonly sheetOf = new Map<Part, Sheet>();

  add(seen: Seen, paint: Paint, writing: Writing): void {
    const { view, pane, sheets, isZooming } = seen;
    const { composer, sheetOf } = this;
    [this.paint, this.writing] = [paint, writing];
    this.oldest = Number.POSITIVE_INFINITY;
    sheetOf.clear();
    const { density } = paint;
    const clip = clipOf(pane, density);
    const [shadows, scale] = [composer.places.add(0, 0, density, clip, true), view.zoom * density];
    for (const sheet of sheets) {
      const { part } = sheet.glide;
      const rect = inPane(sheet, view, pane);
      if (isIn(rect, pane)) {
        sheetOf.set(part, sheet);
        this.shade(rect, shadows, paint);
        // At rest, a page begins on a whole pixel, and so do all lines and letters in it.
        const [x, y] = [rect.x, rect.y].map((size) =>
          isZooming ? size * density : Math.round(size * density),
        ) as [number, number];
        composer.add(part, { x, y, scale, clip, isMoving: isZooming });
      }
    }
  }
  /** A page lies on the board, so it has a shadow. */
  private shade({ x, y, wide, high }: Rect, place: number, { tint }: Paint): void {
    for (const by of [2, 5, 9]) {
      const rect = { x: x - by, y: y - by + 4, wide: wide + by * 2, high: high + by * 2 };
      this.composer.shapes.box(rect, { place, fill: tint.shadow, round: 8 + by });
    }
  }

  // --- what the composer asks

  drawnOf(part: Part): Drawn {
    const { sheetOf, paint, writing } = this;
    const { drawn, glide, isHeld = false } = sheetOf.get(part) as Sheet;
    if (paint && writing && (drawn.moves !== part.moves || drawn.since < writing.ink.gone())) {
      const { ink } = writing;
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
