// Which words of arrows a page hides. They lie over all layers, or some letters would be missing. But a page that floats above
// them hides them, and so does one that stands turned, because one of its edges is above them.
import { clipped, cornersOf, outerOf } from "#board/keep";
import type { Point, Rect } from "#board/rect";
import { standsAt } from "#board/turn";
import { onPane, type Pane } from "#board/view";
import { STEP } from "#engine/heights";
import { floorOf } from "#web/board/floors";
import { heightsNow } from "#web/board/seen";
import { rectOn } from "#web/board/sheets";
import { type Scene, type Stand, standsFor, standsIn } from "#web/board/tilts";
import { nowOf, rectAt } from "#web/board/turned";

export { standsFor };
export interface Covers {
  /** Whether a page covers any of this part of the flat window, where the arrows lie. */
  readonly hides: (rect: Rect) => boolean;
  /** Whatever is hidden is drawn before all pages that are at this height or above it. */
  readonly from: number;
}
export function coversIn(scene: Scene, pane: Pane, stands = standsIn(scene)): Covers {
  const { sheets, camera } = scene;
  const pages = stands.filter(({ own }) => own.at === 0 && !own.copy);
  const all = sheets.flatMap(
    (sheet): readonly { readonly from: number; readonly outline?: readonly Point[] }[] => {
      const page = pages.find((one) => one.sheet === sheet);
      const floor = floorOf(sheets, sheet);
      if (page) {
        const from = Math.floor(page.key / 2);
        return from > STEP
          ? [{ from, outline: outlineOf(scene, pane, turnedCorners(page, camera.open)) }]
          : [];
      }
      if (floor <= 0) {
        return [];
      }
      const by = scene.view.zoom * camera.rise;
      const highest = floor + heightsNow(sheet).top;
      const corners = [floor, highest].flatMap((height) =>
        cornersOf(rectOn(sheet)).map(([x, y]) => [x, y, height] as const),
      );
      // Nobody sees one that has gone past the eye.
      return [
        {
          from: floor,
          ...(floor * by <= camera.most && { outline: outlineOf(scene, pane, corners) }),
        },
      ];
    },
  );
  return {
    hides: (rect) => all.some(({ outline }) => outline && clipped(rect, outline).length > 0),
    from: Math.min(...all.map(({ from }) => from)),
  };
}
type Corner = readonly [x: number, y: number, height: number];
/** Where they really are on the board. Heights count as in the drawing, before a table takes something away from them. */
const turnedCorners = ({ sheet, own, tilt }: Stand, open: number): readonly Corner[] =>
  [0, own.top * (sheet.picture?.scale ?? 1)].flatMap((above) =>
    cornersOf(rectAt(sheet, own.at, nowOf(sheet))).map(([x, y]): Corner => {
      const [toX, height] = standsAt(x, { on: tilt, height: above }, open);
      return [toX, y, height];
    }),
  );
/** What these corners hide of the layer on which the arrows lie: they go further away from the point below the eye. */
function outlineOf(
  { view, camera }: Scene,
  pane: Pane,
  corners: readonly Corner[],
): readonly Point[] {
  const by = view.zoom * camera.rise;
  const [across, down, above] = camera.eye;
  const [eyeX, eyeY] = [pane.wide / 2 + across, pane.high / 2 + down];
  return outerOf(
    corners.map(([x, y, height]) => {
      const larger = (above - STEP * by) / (above - Math.min(height * by, camera.most));
      const [toX, toY] = onPane(view, pane, [x, y]);
      return [eyeX + (toX - eyeX) * larger, eyeY + (toY - eyeY) * larger];
    }),
  );
}
