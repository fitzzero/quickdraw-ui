// Which box is at a point of the window for whoever looks from the side. A box is a slab there, so one sees its upper face
// and its sides. Whatever stands on the edge of that face is there as well: its name, the words for its states, and its sign.
import { labelOf, type Lettering, ROOM, signOf, statesOf } from "#board/labels";
import { cellAt, isOnlyWords, type Laid, pathOf } from "#board/lay";
import { center, end, holds, type Point, type Rect, start } from "#board/rect";
import { heightsOn, slabOf } from "#board/stands-out";
import { type Aim, takenAs, type Turned, turnAt } from "#board/under";
import { aimFor, isFarFor, type Measure, type Reach, type Target } from "#web/board/aim";
import { floorOf } from "#web/board/floors";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { below } from "#web/letters/stack";

/** What stands on an edge: a word for a state, with what a press on that shows, or the sign that leads to a part. */
interface OnEdge {
  readonly turn?: Omit<Turned, "path">;
  readonly isSign?: true;
}
/** A box, by its number, and when the painter draws what of it is at this point. */
interface Hit extends OnEdge {
  readonly at: number;
  readonly when: number;
}
/** The last one that is drawn there, so that one sees it. */
export interface Slab extends OnEdge {
  readonly sheet: Sheet;
  /** Its own address, also in a part that is used again. */
  readonly path: string;
  readonly when: number;
  /** What a hand takes by it. */
  readonly target: Target;
  /** It's the free room of a page: no box there, and not the sign on its own edge. */
  readonly isFree: boolean;
}
/**
 * When the painter draws what lies at this height: from the board up, and later is more. What stands on an edge comes right
 * after all faces that are as high, and then come the sides of the slabs that stand on those.
 */
export const drawnAt = (height: number, is: "face" | "edge" | "sides" = "face"): number =>
  below(height) + { face: 0, edge: 0.5, sides: 1 }[is];
/** On a table, what stands on edges fades away. With less of it than this, nobody means it. */
const SEEN = 0.5;

/** What a hand has to know of a page to find its boxes there. */
interface OnPage {
  readonly laid: Laid;
  /** So far above the board it begins. And so high above that is the eye: nobody sees anything that has gone past it. */
  readonly floor: number;
  readonly most: number;
  /** Which point of the page a layer at this height has here. */
  readonly pointAt: (height: number) => Point;
  readonly aim: Aim;
  /** How large the words on edges are, when one sees them. */
  readonly lettering: Lettering | undefined;
}
/** It looks across all pages, and the looks beside the parts. */
export function slabAt(
  surface: Surface,
  at: Point,
  reach: Reach,
  { lettering }: Pick<Measure, "lettering">,
): Slab | undefined {
  const { view, angle, camera } = surface;
  const points = new Map<number, Point>();
  const onBoard = (height: number): Point => {
    const point = points.get(height) ?? surface.pointAt(at, height);
    points.set(height, point);
    return point;
  };
  // From the side, everything is smaller only because more has to fit in. The names of boxes are as large as from the front.
  const letters = { ...lettering, zoom: view.zoom / angle.share };
  const hasEdges = (camera?.labels ?? 1) > SEEN;
  const most = camera ? camera.most / camera.rise / view.zoom : Infinity;
  const aim = aimFor(surface, reach);
  let [found, last]: [Sheet | undefined, Hit] = [undefined, { at: -1, when: -Infinity }];
  for (const sheet of surface.inPicture) {
    const { laid, picture, at: corner } = sheet;
    const scale = picture?.scale ?? 1;
    const floor = floorOf(surface.sheets.all, sheet);
    const pointAt = (height: number): Point => {
      const [x, y] = onBoard((floor + height) * scale);
      return [(x - corner[0]) / scale, (y - corner[1]) / scale];
    };
    // A picture of a part says neither names nor states.
    const isPlain = !hasEdges || picture !== undefined || isFarFor(surface, reach.least, sheet);
    const lettered = isPlain ? undefined : letters;
    const hand = { laid, floor, most: most / scale, pointAt, aim, lettering: lettered };
    for (const hit of hitsOn(hand)) {
      // Of two that are as high, it's the one that comes later.
      [found, last] = hit.when >= last.when ? [sheet, hit] : [found, last];
    }
  }
  return found && slabOn(surface, found, last, reach);
}
function slabOn(surface: Surface, sheet: Sheet, hit: Hit, { least }: Reach): Slab {
  const { laid, name } = sheet;
  const isFar = isFarFor(surface, least, sheet);
  const target = isFar ? name : takenAs(laid, cellAt(laid.page, hit.at));
  return {
    ...{ ...hit, sheet, path: pathOf(laid.page, hit.at) },
    ...{ target: { sheet, path: target, isThing: true, isFar } },
    isFree: hit.at === 0 && !isFar && !hit.isSign,
  };
}
function hitsOn(hand: OnPage): readonly Hit[] {
  const { laid, floor, most, pointAt, aim } = hand;
  const { page, part } = laid;
  const { foot, thick, top } = heightsOn(laid);
  // Most pages are somewhere else, whatever stands on them.
  if (!isOnWay(slabOf(laid, 0), pointAt(0), pointAt(top), aim.least.high)) {
    return [];
  }
  return page.cells.flatMap((cell): readonly Hit[] => {
    const { at, isBare } = cell;
    if (isBare || !part.isThere[at]) {
      return [];
    }
    const from = foot[at] ?? 0;
    const to = from + (thick[at] ?? 0);
    if (floor + to > most) {
      return [];
    }
    const [rect, onFace] = [slabOf(laid, at), pointAt(to)];
    const onEdge = edgeAt(hand, at, onFace);
    if (onEdge) {
      return [{ at, when: drawnAt(floor + to, "edge"), ...onEdge }];
    }
    // Words are small, so a hand may be a bit beside them.
    if (holds(rect, onFace, to === from && isOnlyWords(cell) ? aim.reach : 0)) {
      return [{ at, when: drawnAt(floor + to) }];
    }
    return to > from && isOnWay(rect, pointAt(from), onFace)
      ? [{ at, when: drawnAt(floor + from, "sides") }]
      : [];
  });
}
/** What stands on the edge of a box at this point. For its name, there is nothing more to say: that means the box itself. */
function edgeAt({ laid, aim, lettering }: OnPage, at: number, hand: Point): OnEdge | undefined {
  if (!lettering) {
    return undefined;
  }
  const { page, part } = laid;
  const cell = cellAt(page, at);
  const turn = turnAt(statesOf(part, cell, lettering), hand, aim);
  if (turn) {
    return { turn };
  }
  const sign = signOf(part, cell, lettering);
  if (sign && isNear(sign, hand, aim)) {
    return { isSign: true };
  }
  const name = labelOf(part, cell, lettering);
  return name && holds(name.rect, hand) ? {} : undefined;
}
/** A sign is small, so it counts from as far away as from the front. */
function isNear(sign: Rect, [x, y]: Point, { reach, least }: Aim): boolean {
  const far = Math.max(sign.x - x, 0, x - end(sign, 0));
  const isLevel = Math.abs(y - center(sign, 1)) <= Math.max(sign.high, least.high) / 2;
  return isLevel && far <= Math.max(reach, ROOM);
}
/** Whether the way from here to there goes through a rectangle. That's what one sees of the sides of a slab. */
function isOnWay(rect: Rect, from: Point, to: Point, by = 0): boolean {
  let [first, last] = [0, 1];
  for (const way of [0, 1] as const) {
    const long = to[way] - from[way] || 1e-9;
    const one = (start(rect, way) - by - from[way]) / long;
    const two = (end(rect, way) + by - from[way]) / long;
    [first, last] = [Math.max(first, Math.min(one, two)), Math.min(last, Math.max(one, two))];
  }
  return first <= last;
}
