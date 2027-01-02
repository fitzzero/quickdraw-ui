// The view makes room for the editor, so that one still sees what it's about.
import { cornersOf } from "#board/keep";
import { standsAt } from "#board/turn";
import { onBoard, type View } from "#board/view";
import { faceOf } from "#web/board/lifted";
import { keepInSight } from "#web/board/sight";
import type { Surface } from "#web/board/surface";
import { flatSeen } from "#web/board/where-seen";

/** When something at the left covers a part of these, the view goes to the side. Up and down it stays. */
function keepClear(surface: Surface, names: readonly string[]): void {
  const { pane, view: now, camera } = surface;
  const room = (pane.left ?? 0) + pane.side;
  const corners = names.flatMap((name) => {
    const [rect, high] = [flatSeen(surface, name), faceOf(surface, name)];
    return (rect ? cornersOf(rect) : []).map((corner) => {
      const [flat, top] = onBoard(now, pane, corner);
      // On a box that stands turned, each corner is somewhere else, and has another height.
      const [left, height] = standsAt(flat, high, camera?.open ?? 0);
      const [x, y] = surface.seen([left, top], height);
      // From the side, across in the window isn't across on the board.
      const [toX, toY] = surface.pointAt([room, y], height);
      return { x, step: [left - toX, top - toY] as const };
    });
  });
  const [first, last] = [Math.min, Math.max].map((of) => of(...corners.map(({ x }) => x))) as [
    number,
    number,
  ];
  // Several can be wider than the room beside it. Then the view stays, or one would only lose others of them out of sight.
  const most = pane.wide - (pane.right ?? 0) - pane.side;
  const isRoom = names.length === 1 || last + room - first <= most;
  if (first < room && last > 0 && isRoom) {
    const view = surface.goal ?? now;
    // What is nearer moves further. So it's about the corner with the longest way on the board.
    const { step } = corners.reduce((one, two) => (two.step[0] < one.step[0] ? two : one));
    surface.goTo({ ...view, x: view.x + step[0], y: view.y + step[1] });
  }
}
/** The view makes room for a panel that somebody opens about a box, or about several. */
export class Aside {
  private readonly surface: Surface;
  /** From where the view went for that, and where to. With another one, somebody has moved it themselves. */
  private way: { readonly from: View; readonly to: View } | undefined;

  constructor(surface: Surface) {
    this.surface = surface;
  }
  /** What the panel would cover comes into sight beside it, or above it on a phone. */
  go(names: readonly string[], isNarrow: boolean): void {
    const { surface, way } = this;
    if (!isNarrow) {
      keepClear(surface, names);
      return;
    }
    const from = surface.goal ?? surface.view;
    keepInSight(surface, ...names);
    this.way = { from: way?.to === from ? way.from : from, to: surface.goal ?? from };
  }
  /** Beside a sheet over the half of a phone, a page is small. After that, one goes on where one was. */
  back(): void {
    const { surface, way } = this;
    if (way && way.to === (surface.goal ?? surface.view)) {
      surface.goTo(way.from);
    }
    this.way = undefined;
  }
}
