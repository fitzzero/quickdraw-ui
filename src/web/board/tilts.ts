// In which order one sees the boxes that stand turned, among each other and among all that lies flat, and from where one looks
// at each of them. The painter goes by that, and so does a hand.
import { type Eye, type Flat, type Group, placesAmong, type Solid } from "#board/hidden";
import { cornersOf, partIn } from "#board/keep";
import { type Camera, cameraOn, standing, type Tilt } from "#board/turn";
import { type Pane, rectOnPane, type View } from "#board/view";
import { floorOf } from "#web/board/floors";
import { heightsNow } from "#web/board/seen";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import {
  flatOn,
  footOf,
  nowOf,
  rectAt,
  type Spot,
  tiltOf,
  type TurnedBox,
  turnedIn,
  turnedOn,
} from "#web/board/turned";

export { flatOn };

/** A turned box as one sees it right now, with those that stand on it, all in the order in which they're drawn. */
export interface Stand {
  readonly sheet: Sheet;
  /** Its number in `turnedOn`. */
  readonly nth: number;
  readonly own: TurnedBox;
  readonly tilt: Tilt;
  readonly camera: Camera;
  /** It comes before whatever has this number, or a higher one, among all that lies flat around it. */
  readonly key: number;
  readonly inside: readonly Stand[];
}
/** What one looks at, and from where. */
export interface Scene {
  readonly sheets: readonly Sheet[];
  readonly view: View;
  readonly camera: Camera;
}
/** All that stand turned on the board itself, or on pages that lie flat. Mostly there are none, and that costs nothing. */
export function standsIn({ sheets, view, camera }: Scene, spotOf = nowOf): readonly Stand[] {
  const all = sheets.map((sheet) => ({ sheet, spot: spotOf(sheet) }));
  return all.some(({ sheet }) => turnedOn(sheet).length > 0)
    ? inOrder({ all, base: undefined, nth: -1, from: camera }, { sheets, view, camera })
    : [];
}
/** The same for a hand. For that, each box is where it belongs, also while one still sees it on its way. */
export const standsFor = ({
  inPicture,
  view,
  camera,
}: Pick<Surface, "inPicture" | "view" | "camera">): readonly Stand[] =>
  camera ? standsIn({ sheets: inPicture, view, camera }, ({ laid, at }) => [laid.part, at]) : [];
/** This flat window, or a larger one around the same middle, in which there is all that one sees of them. */
export function paneWith(
  stands: readonly Stand[],
  { view, pane }: { readonly view: View; readonly pane: Pane },
  flat: Pane,
): Pane {
  const { wide, high } = pane;
  const room = { x: 0, y: 0, wide, high };
  let [across, along] = [flat.wide / 2, flat.high / 2];
  const look = ({ sheet, own, camera, inside }: Stand): void => {
    const corners = cornersOf(
      rectOnPane(view, pane, rectAt(sheet, own.at, nowOf(sheet), own.copy)),
    );
    const isIn = corners.every(
      ([x, y]) => Math.abs(x - wide / 2) <= across && Math.abs(y - high / 2) <= along,
    );
    const top = own.top * (sheet.picture?.scale ?? 1) * view.zoom * camera.rise || 0;
    for (const height of isIn ? [] : [0, Math.min(top, camera.most)]) {
      for (const [x, y] of partIn(corners, camera, pane, height, room)) {
        across = Math.max(across, Math.abs(x - wide / 2));
        along = Math.max(along, Math.abs(y - high / 2));
      }
    }
    inside.forEach(look);
  };
  stands.forEach(look);
  return { ...flat, wide: Math.ceil(across * 2), high: Math.ceil(along * 2) };
}
/** What lies flat in one space: on the board, or on a box that stands turned. */
interface Space {
  readonly all: readonly { readonly sheet: Sheet; readonly spot: Spot }[];
  /** That box and its number, or -1 for the board. */
  readonly base: TurnedBox | undefined;
  readonly nth: number;
  /** From where one looks at that. */
  readonly from: Camera;
}
function inOrder({ all, base, nth, from }: Space, scene: Scene): readonly Stand[] {
  const { sheets, view, camera } = scene;
  const found = all.flatMap(({ sheet, spot }) =>
    turnedIn(sheet, nth).flatMap((k) => {
      const own = turnedOn(sheet)[k] as TurnedBox;
      return isThere(own, spot)
        ? [{ sheet, spot, own, nth: k, tilt: tiltOf(sheets, sheet, own, spot) }]
        : [];
    }),
  );
  if (found.length === 0) {
    return [];
  }
  const { eye, open, rise } = from;
  const at: Eye = [
    view.x + eye[0] / view.zoom,
    view.y + eye[1] / view.zoom,
    (eye[2] * open) / rise / view.zoom,
  ];
  const turned = found.map(({ sheet, spot, own, tilt }) =>
    solidOf(sheets, sheet, own, spot, tilt, open),
  );
  const others = all.map(({ sheet, spot }) => slabsOn(sheets, sheet, spot, base, open));
  return placesAmong(turned, others, at).map(({ nth: which, key }) => {
    const { spot, ...one } = found[which] as (typeof found)[number];
    const own = cameraOn(camera, view, one.tilt);
    const space = { all: [{ sheet: one.sheet, spot }], base: one.own, nth: one.nth, from: own };
    const inside = own.isBack ? [] : inOrder(space, scene);
    return { ...one, camera: own, key, inside };
  });
}
const isThere = ({ at }: TurnedBox, [part]: Spot): boolean => part.isThere[at] === true;
/** A turned box with all that is on it. */
function solidOf(
  all: readonly Sheet[],
  sheet: Sheet,
  own: TurnedBox,
  spot: Spot,
  tilt: Tilt,
  open: number,
): Solid {
  const { scale = 1 } = sheet.picture ?? {};
  const rect = rectAt(sheet, own.at, spot, own.copy);
  const from = footOf(all, sheet, own);
  const corners = [rect.x, rect.x + rect.wide].flatMap((x) =>
    [0, own.top * scale].flatMap((height) => {
      const [toX, high] = standing(tilt, open, x, height);
      return [rect.y, rect.y + rect.high].map((y) => [toX, y, high] as const);
    }),
  );
  // Where it lies over something else, it's as high as its middle.
  return { rect, corners, low: from, high: from + own.out + own.top };
}
/** All slabs of a page that lie flat on the board, or on this turned box. */
function slabsOn(
  all: readonly Sheet[],
  sheet: Sheet,
  spot: Spot,
  base: TurnedBox | undefined,
  open: number,
): Group {
  const { foot, thick, top } = heightsNow(sheet);
  const [part] = spot;
  const by = open * (sheet.picture?.scale ?? 1);
  const from = base ? -base.foot : floorOf(all, sheet);
  const flat = (at: number, low: number, high: number): Flat => ({
    rect: rectAt(sheet, at, spot, base?.copy),
    ...{ low, high, by },
  });
  return {
    around: base ? flat(base.at, 0, base.top) : flat(0, from, from + top),
    all: () =>
      flatOn(sheet.glide.goal, base?.tag ?? 0).flatMap(({ at, isBare }) => {
        const low = from + (foot[at] ?? 0);
        const high = low + (thick[at] ?? 0);
        return isBare || high === low || !part.isThere[at] ? [] : [flat(at, low, high)];
      }),
  };
}
