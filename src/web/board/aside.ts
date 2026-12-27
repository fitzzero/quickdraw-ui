// The view makes room for the editor, so that one still sees what it's about.
import type { View } from "#board/view";
import { cornersAside, faceOf } from "#web/board/aim-aside";
import { keepInSight } from "#web/board/sight";
import type { Surface } from "#web/board/surface";
import { flatSeen } from "#web/board/where-seen";

/** When something at the left covers a part of these, the view goes to the side. Up and down it stays. */
function keepClear(surface: Surface, names: readonly string[]): void {
  const { pane } = surface;
  const corners = names
    .flatMap((name) => {
      const [rect, height] = [flatSeen(surface, name), faceOf(surface, name)];
      return rect ? cornersAside(surface, rect, height).map(([x, y]) => ({ x, y, height })) : [];
    })
    .sort((one, two) => one.x - two.x);
  const [first, last] = [corners[0], corners.at(-1)];
  if (!first || !last) {
    return;
  }
  const { x, y, height } = first;
  const by = (pane.left ?? 0) + pane.side - x;
  // Several can be wider than the room beside it. Then the view stays, or one would only lose others of them out of sight.
  const isRoom = names.length === 1 || last.x + by <= pane.wide - (pane.right ?? 0) - pane.side;
  if (by > 0 && last.x > 0 && isRoom) {
    const view = surface.goal ?? surface.view;
    // From the side, across in the window isn't across on the board.
    const [from, to] = [surface.pointAt([x, y], height), surface.pointAt([x + by, y], height)];
    surface.goTo({ ...view, x: view.x + from[0] - to[0], y: view.y + from[1] - to[1] });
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
