// From where one looks at the board and at each box on it that stands turned, as the painter wants to know it: in pixels of the
// screen, and with the lists of shapes that it draws.
import { type Camera, paneFrom, type Tilt } from "#board/turn";
import type { Pane, View } from "#board/view";
import { floorOf } from "#web/board/floors";
import { heightsNow, type Seen } from "#web/board/seen";
import { paneWith, type Stand, standsIn } from "#web/board/tilts";
import type { BoardFrame } from "#web/letters/painter";

export { standsIn };
export type Layer = NonNullable<BoardFrame["layers"]>[number];
export type Aside = NonNullable<BoardFrame["aside"]>;
type Eye = NonNullable<Layer["eye"]>;

/** The camera in pixels of the screen. What is twice as many of them away is as far as before. */
export function eyeFrom(
  { right, down, up, from, eye, rise }: Camera,
  density: number,
  around = 0,
): Eye {
  const by = ([across, along, away]: Eye["right"]): Eye["right"] => [across, along, away / density];
  const [x, y, height] = eye;
  return {
    ...{ right: by(right), down: by(down), up: by(up), rise, around: around * density },
    ...{ from: [from[0] * density, from[1] * density, from[2]] },
    ...{ eye: [x * density, y * density, height * density] },
  };
}
/** The same for a box that stands turned. */
export const eyeOn = (camera: Camera, view: View, { middle }: Tilt, density: number): Eye =>
  eyeFrom(camera, density, (middle - view.x) * view.zoom);
/** All turned boxes of the pages that have a layer, in the order in which they're drawn. */
export const standingOn = (
  layers: readonly Layer[],
  stands: readonly Stand[],
  view: View,
  density: number,
): Aside["turned"] =>
  stands.flatMap(({ sheet, nth, camera, tilt, key, inside }) => {
    const layer = layers.findIndex(({ shapes }) => shapes === sheet.drawn.shapes);
    const own = {
      ...{ layer, nth, key, eye: eyeOn(camera, view, tilt, density) },
      ...{ isBack: camera.isBack === true, inside: standingOn(layers, inside, view, density) },
    };
    return layer < 0 ? [] : [own];
  });
/** A flat window with all in it that one sees from there, also of a page that floats or lies below the board. */
export function flatPane(
  { view, pane, sheets }: Pick<Seen, "view" | "pane" | "sheets">,
  camera: Camera,
  stands = standsIn({ sheets, view, camera }),
): Pane {
  const by = view.zoom * camera.rise;
  const floors = sheets.map((sheet) => floorOf(sheets, sheet) * by);
  const tops = sheets.map((sheet, k) => (floors[k] ?? 0) + heightsNow(sheet).top * by);
  const flat = paneFrom(camera, pane, Math.max(0, ...tops), Math.min(0, ...floors));
  // What one sees of a turned box can be further away from the middle than anything that lies flat.
  return paneWith(stands, { view, pane }, flat);
}
