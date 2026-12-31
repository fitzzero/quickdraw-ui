// Which box is at a point of the window for whoever looks from the side. A box is a slab there, so one sees its upper face
// and its sides. Whatever stands on the edge of that face is there as well: its name, the words for its states, and its sign.
import { labelOf, type Lettering, ROOM, signOf, statesOf } from "#board/labels";
import { cellAt, isOnlyWords, type Laid, pathOf } from "#board/lay";
import { center, end, holds, type Point, type Rect, start } from "#board/rect";
import { heightsOn, slabOf } from "#board/stands-out";
import { type Aim, takenAs, type Turned, turnAt } from "#board/under";
import { aimFor, isFarFor, type Measure, type Reach, type Target } from "#web/board/aim";
import { drawnAt, type Points, pointsOn } from "#web/board/aim-points";
import type { Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { flatOn, type Stand, standsFor } from "#web/board/tilts";

export { drawnAt };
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
/** On a table, what stands on edges fades away. With less of it than this, nobody means it. */
const SEEN = 0.5;

/** What a hand has to know of a page to find its boxes there, or of a turned box to find what is on that. */
interface OnPage extends Points {
  readonly laid: Laid;
  /** Only the boxes on this one count, by its tag, or with 0 those that lie flat on the page. */
  readonly tag: number;
  /** From where to where all of a page goes, when it's about one. */
  readonly whole?: readonly [low: number, high: number];
  readonly aim: Aim;
  /** How large the words on edges are, when one sees them. */
  readonly lettering: Lettering | undefined;
}
/** The same for each page, whatever stands on it. */
type Looks = (sheet: Sheet) => Pick<OnPage, "laid" | "aim" | "lettering">;
/** It looks across all pages, and the looks beside the parts. */
export function slabAt(
  surface: Surface,
  at: Point,
  reach: Reach,
  { lettering }: Pick<Measure, "lettering">,
): Slab | undefined {
  const { view, angle, camera, inPicture } = surface;
  // From the side, everything is smaller only because more has to fit in. The names of boxes are as large as from the front.
  const letters = { ...lettering, zoom: view.zoom / angle.share };
  const hasEdges = (camera?.labels ?? 1) > SEEN;
  const aim = aimFor(surface, reach);
  const looksOf: Looks = (sheet) => {
    // A picture of a part says neither names nor states.
    const isPlain =
      !hasEdges || sheet.picture !== undefined || isFarFor(surface, reach.least, sheet);
    return { laid: sheet.laid, aim, lettering: isPlain ? undefined : letters };
  };
  let [found, last]: [Sheet | undefined, Hit] = [undefined, NOTHING];
  for (const sheet of inPicture) {
    const [looks, whole] = [looksOf(sheet), [0, heightsOn(sheet.laid).top] as const];
    const hit = lastOf(hitsOn({ ...looks, tag: 0, whole, ...pointsOn(surface, at, sheet) }));
    // Of two that are as high, it's the one that comes later.
    [found, last] = hit.when >= last.when ? [sheet, hit] : [found, last];
  }
  for (const stand of standsFor(surface)) {
    const hit = hitOn(surface, at, stand, looksOf);
    [found, last] = hit && hit.when >= last.when ? [stand.sheet, hit] : [found, last];
  }
  return found && last.at >= 0 ? slabOn(surface, found, last, reach) : undefined;
}
const NOTHING: Hit = { at: -1, when: -Infinity };
const lastOf = (hits: readonly Hit[]): Hit =>
  hits.reduce((last, hit) => (hit.when >= last.when ? hit : last), NOTHING);
/** What a hand finds on a box that stands turned. As the painter draws it, all of that has one turn among all others. */
function hitOn(surface: Surface, at: Point, stand: Stand, looksOf: Looks): Hit | undefined {
  const { sheet, own, camera, key, inside } = stand;
  if (own.copy) {
    // Those are only faint pictures of it.
    return undefined;
  }
  const hand = {
    ...{ ...looksOf(sheet), tag: own.tag, ...pointsOn(surface, at, sheet, stand) },
    ...(own.at === 0 && { whole: [own.foot, own.foot + own.top] as const }),
  };
  // From behind, one sees nothing but the box itself.
  const all = camera.isBack
    ? hitsOn({ ...hand, lettering: undefined }).filter((hit) => hit.at === own.at)
    : [...hitsOn(hand), ...inside.flatMap((one) => hitOn(surface, at, one, looksOf) ?? [])];
  const last = lastOf(all);
  return last.at < 0 ? undefined : { ...last, when: key };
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
  const { laid, tag, whole, floor, most, pointAt, aim } = hand;
  const { part } = laid;
  const { foot, thick } = heightsOn(laid);
  if (whole) {
    const [from, to] = whole.map(pointAt) as [Point, Point];
    // Most pages are somewhere else, whatever stands on them.
    if (!isOnWay(slabOf(laid, 0), from, to, aim.least.high)) {
      return [];
    }
  }
  return flatOn(laid, tag).flatMap((cell): readonly Hit[] => {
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
