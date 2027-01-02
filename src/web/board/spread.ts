// Puts the pages that can be seen into a picture. While somebody only moves the view, no page is drawn anew. It gets
// another row in the table of places.
import { Composer } from "#engine/frame";
import { type Drawn, drawPart, newDrawn } from "#engine/part";
import { Shapes } from "#engine/shape";
import type { Ink } from "#web/board/ink";
import { placeCopies } from "#web/board/many";
import type { Paint } from "#web/board/paint";
import { clipOf, heightsNow, inPane, type Seen } from "#web/board/seen";
import { shade } from "#web/board/shadow";
import { shadeOf, standingOf } from "#web/board/turned";
import type { Layer } from "#web/letters/blocks";

type Sheet = Seen["sheets"][number];
export class Spread {
  /** It only says where things are. Each page keeps its own shapes, and nothing scrolls on a board. */
  readonly composer = new Composer({
    drawnOf: newDrawn,
    rowsOf: () => [],
    scrolledTo: () => 0,
  });
  /** The first has the shadows of all pages that lie on the board. Whatever is lifted has one of its own. */
  private readonly shadows = [new Shapes()];
  /** Whatever was drawn with these letters and in these colors already. */
  private readonly known = new WeakSet<Drawn>();

  /** The pages with their shadows, from back to front. */
  layOut(seen: Seen, paint: Paint, ink: Ink): readonly Layer[] {
    const { view, pane, sheets, isZooming, camera } = seen;
    const { rise = 0, open } = camera ?? {};
    const depth = { aside: rise, zoom: view.zoom };
    const { composer } = this;
    const { places } = composer;
    const { density } = paint;
    const clip = clipOf(pane, density);
    const onBoard = this.shadow(0);
    const layers: Layer[] = [{ shapes: onBoard, place: 0 }];
    let lifted = 0;
    for (const sheet of sheets) {
      const rect = inPane(sheet, seen);
      if (!rect) {
        continue;
      }
      const { scale = 1, much = 1 } = sheet.picture ?? {};
      const [left, top] = [rect.x * density, rect.y * density];
      // From the side, all shadows lie on the board. Whatever is lifted is only drawn after the others.
      const isOver = !camera && isLifted(sheet);
      const shapes = isOver ? this.shadow(++lifted) : onBoard;
      const { floor, ...turned } = standingOf(sheets, sheet, camera);
      if (floor >= 0) {
        // What is below the board throws none on it. A shadow counts in pixels of the window, and nobody sees whether it begins
        // on a whole one of the screen.
        const shadow = shadeOf(sheet, rect, open);
        const place = places.add(shadow.x * density, top, density, clip, true, much);
        shade(shapes, shadow, place, paint, depth);
      }
      if (isOver) {
        layers.push({ shapes, place: 0 });
      }
      // At rest, a page begins on a whole pixel, and so do all lines and letters in it.
      const [x, y] = isZooming ? [left, top] : [Math.round(left), Math.round(top)];
      layers.push({
        shapes: this.drawn(sheet, paint, ink, camera !== undefined),
        ...{ place: places.count, floor, ...turned, isPage: true },
      });
      const views = composer.place(sheet.glide.part, {
        ...{ x, y, scale: view.zoom * density * scale, clip, isMoving: isZooming, much },
      });
      placeCopies(composer, sheet.glide, views);
    }
    return layers;
  }
  private shadow(at: number): Shapes {
    const shapes = this.shadows[at] ?? new Shapes();
    this.shadows[at] = shapes;
    shapes.clear();
    return shapes;
  }
  /**
   * The shapes of a page. They're made anew only when something in it has moved. And from the side, also when another box
   * stands out now, because an arrow begins there. From the front, nobody sees that.
   */
  private drawn(sheet: Sheet, { skin }: Paint, ink: Ink, isAside: boolean): Shapes {
    const { drawn: own, glide, isHeld, picture } = sheet;
    const isOther = isAside && own.heights !== heightsNow(sheet);
    if (isOther || own.moves !== glide.part.moves || !this.known.has(own)) {
      ink.goal = glide.goal.part;
      [ink.isHeld, ink.isQuiet] = [isHeld === true, picture !== undefined];
      drawPart(glide.part, skin.paper, ink, own, -1, 0, heightsNow(sheet));
      this.known.add(own);
    }
    return own.shapes;
  }
}
/** It hangs on a hand or is on its way, and lies over the others meanwhile. */
const isLifted = ({ isHeld, at, place }: Sheet): boolean =>
  isHeld === true || at[0] !== place[0] || at[1] !== place[1];
