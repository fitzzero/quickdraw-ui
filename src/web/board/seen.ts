// What one sees of the board in one picture, and where in the window that is.
import { end, type Rect } from "#board/rect";
import { heightsOn } from "#board/stands-out";
import type { Camera } from "#board/turn";
import { onPane, type Pane, type View } from "#board/view";
import type { Heights } from "#engine/heights";
import type { Clip } from "#engine/places";
import type { Sheet } from "#web/board/sheets";

export interface Seen {
  readonly view: View;
  readonly pane: Pane;
  readonly sheets: readonly Sheet[];
  /** Somebody zooms right now. Then nothing stands on whole pixels, or it would tremble. */
  readonly isZooming: boolean;
  /** The zoom that this is going to end with, when the view goes somewhere by itself. */
  readonly goal?: number | undefined;
  /** How much smaller all of it is because somebody looks from the side. The names of boxes get smaller along with it. */
  readonly share?: number | undefined;
  /** Somebody looks from the side. Then the window here is a flat one, and all is in it that one sees from there. */
  readonly camera?: Camera | undefined;
  /** Somebody walks through the drawing. The names at the edges of boxes are for whoever draws, so they rest. */
  readonly isWalk?: boolean;
}
export const clipOf = ({ wide, high }: Pane, density: number): Clip => ({
  ...{ left: 0, top: 0, right: wide * density, bottom: high * density, round: 0 },
});
/** Where a page is in the window. Nothing comes back for one that is out of sight, or only opens in a moment. */
export function inPane(
  { glide, at, picture }: Sheet,
  { view, pane }: Pick<Seen, "view" | "pane">,
): Rect | undefined {
  const [x, y] = onPane(view, pane, at);
  const { w, h, isThere } = glide.part;
  const zoom = view.zoom * (picture?.scale ?? 1);
  const rect = { x, y, wide: (w[0] ?? 0) * zoom, high: (h[0] ?? 0) * zoom };
  const isIn = x < pane.wide && y < pane.high && end(rect, 0) > 0 && end(rect, 1) > 0;
  return isThere[0] && isIn ? rect : undefined;
}
/**
 * How high the boxes of a page stand as one sees it right now. It can also be a page that somebody only thinks about, such
 * as one that the editor shows.
 */
export const heightsNow = ({ glide }: Pick<Sheet, "glide">): Heights => heightsOn(glide.goal);
