// Puts the pages that can be seen into a picture. While somebody only moves the view, no page is drawn anew. It gets
// another row in the table of places.
import { heightsOn } from "#board/stands-out";
import { Composer } from "#engine/frame";
import { drawPart, newDrawn } from "#engine/part";
import { Shapes } from "#engine/shape";
import type { Ink } from "#web/board/ink";
import { placeCopies } from "#web/board/many";
import type { Paint } from "#web/board/paint";
import { clipOf, inPane, type Seen } from "#web/board/seen";
import { shade } from "#web/board/shadow";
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

  /** The pages with their shadows, from back to front. */
  layOut(seen: Seen, paint: Paint, ink: Ink): readonly Layer[] {
    const { view, pane, sheets, isZooming, camera } = seen;
    const depth = { aside: camera?.rise ?? 0, zoom: view.zoom };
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
      const [left, top] = [rect.x * density, rect.y * density];
      // From the side, all shadows lie on the board. Whatever is lifted is only drawn after the others.
      const isOver = !camera && isLifted(sheet);
      const shapes = isOver ? this.shadow(++lifted) : onBoard;
      // A shadow counts in pixels of the window, and nobody sees whether it begins on a whole one of the screen.
      shade(shapes, rect, places.add(left, top, density, clip, true), paint, depth);
      if (isOver) {
        layers.push({ shapes, place: 0 });
      }
      // At rest, a page begins on a whole pixel, and so do all lines and letters in it.
      const [x, y] = isZooming ? [left, top] : [Math.round(left), Math.round(top)];
      layers.push({
        shapes: drawn(sheet, paint, ink, camera !== undefined),
        place: places.count,
        isPage: true,
      });
      const views = composer.place(sheet.glide.part, {
        ...{ x, y, scale: view.zoom * density, clip, isMoving: isZooming },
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
}
/**
 * The shapes of a page. They're made anew only when something in it has moved. And from the side, also when another box
 * stands out now, because an arrow begins there. From the front, nobody sees that.
 */
function drawn(sheet: Sheet, { skin }: Paint, ink: Ink, isAside: boolean): Shapes {
  const { drawn: own, glide, isHeld } = sheet;
  if (own.moves !== glide.part.moves || (isAside && own.heights !== heightsNow(sheet))) {
    [ink.goal, ink.isHeld] = [glide.goal.part, isHeld === true];
    drawPart(glide.part, skin.paper, ink, own, -1, 0, heightsNow(sheet));
  }
  return own.shapes;
}
const heightsNow = ({ laid: { tree }, glide }: Sheet): ReturnType<typeof heightsOn> =>
  heightsOn({ tree, page: glide.goal.page });
/** It hangs on a hand or is on its way, and lies over the others meanwhile. */
const isLifted = ({ isHeld, at, place }: Sheet): boolean =>
  isHeld === true || at[0] !== place[0] || at[1] !== place[1];
