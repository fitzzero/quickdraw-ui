// The view makes room for the editor, so that one still sees what it's about.
import type { Point } from "#board/rect";
import type { View } from "#board/view";
import { cornersAside, faceOf } from "#web/board/aim-aside";
import { where } from "#web/board/commands";
import { keepInSight } from "#web/board/sight";
import type { Surface } from "#web/board/surface";

/** When something at the left covers a part of this box, the view goes to the side. Up and down it stays. */
function keepClear(surface: Surface, path: string | undefined): void {
  const { pane } = surface;
  const rect = path === undefined ? undefined : where(surface, path);
  if (!rect) {
    return;
  }
  const height = faceOf(surface, path);
  const corners = [...cornersAside(surface, rect, height)].sort(([one], [two]) => one - two);
  const [[x, y], [last]] = [corners[0], corners.at(-1)] as [Point, Point];
  const by = (pane.left ?? 0) + pane.side - x;
  if (by > 0 && last > 0) {
    const view = surface.goal ?? surface.view;
    // From the side, across in the window isn't across on the board.
    const [from, to] = [surface.pointAt([x, y], height), surface.pointAt([x + by, y], height)];
    surface.goTo({ ...view, x: view.x + from[0] - to[0], y: view.y + from[1] - to[1] });
  }
}
/** The view makes room for a panel that somebody opens about a box. */
export class Aside {
  private readonly surface: Surface;
  /** From where the view went for that, and where to. With another one, somebody has moved it themselves. */
  private way: { readonly from: View; readonly to: View } | undefined;

  constructor(surface: Surface) {
    this.surface = surface;
  }
  /** What the panel would cover comes into sight beside it, or above it on a phone. */
  go(path: string | undefined, isNarrow: boolean): void {
    const { surface, way } = this;
    if (!isNarrow) {
      keepClear(surface, path);
      return;
    }
    const from = surface.goal ?? surface.view;
    keepInSight(surface, path);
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
