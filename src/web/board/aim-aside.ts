// What a hand would take from the side. It hits the highest layer that one sees there, across all pages, and that's the
// one that the painter draws last. A slab has sides as well, and whoever presses one of those means the slab.
import { cornersOf } from "#board/keep";
import { cellAt, isOnlyWords, numberOf } from "#board/lay";
import { end, holds, type Point, type Rect, spanOf, start } from "#board/rect";
import { heightsOn, slabOf } from "#board/stands-out";
import { takenAs } from "#board/under";
import { isFarFor, type Measure, MOUSE, type Target } from "#web/board/aim";
import { heightsNow } from "#web/board/seen";
import { rectOn, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { titleAt, titlesOn } from "#web/board/titles";

/** A box that was hit, and when the painter draws that part of it. */
interface Hit {
  readonly sheet: Sheet;
  readonly at: number;
  readonly when: number;
}
export function targetAside(surface: Surface, at: Point, measure: Measure): Target | undefined {
  const { zoom } = surface.view;
  const { near } = MOUSE;
  const points = new Map<number, Point>();
  /** Which point of the board a layer at this height has here. */
  const pointAt = (height: number): Point => {
    const point = points.get(height) ?? surface.pointAt(at, height);
    points.set(height, point);
    return point;
  };
  const hits = surface.sheets.all.flatMap((sheet) => hitsOn(sheet, pointAt, near / zoom));
  // Of two at the same height, it's the one that comes later.
  const hit = hits.reduce<Hit | undefined>(
    (best, one) => (best && best.when > one.when ? best : one),
    undefined,
  );
  if (hit) {
    const { sheet } = hit;
    const isAll = isFarFor(surface, MOUSE.least, sheet);
    const { laid } = sheet;
    const path = isAll ? sheet.name : takenAs(laid, cellAt(laid.page, hit.at));
    return { sheet, path, isThing: true, isFar: isAll };
  }
  return titleHit(surface, surface.flat(at), measure);
}
function hitsOn(sheet: Sheet, pointAt: (height: number) => Point, near: number): readonly Hit[] {
  const { laid } = sheet;
  const { foot, thick, top: highest } = heightsOn(laid);
  const [left, top] = sheet.at;
  // Most pages are somewhere else, whatever stands on them.
  if (!isOnWay({ ...rectOn(sheet), x: left, y: top }, pointAt(0), pointAt(highest))) {
    return [];
  }
  return laid.page.cells.flatMap((cell) => {
    const { at } = cell;
    if (cell.isBare || !laid.part.isThere[at]) {
      return [];
    }
    const from = foot[at] ?? 0;
    const to = from + (thick[at] ?? 0);
    const inside = slabOf(laid, at);
    const rect = { ...inside, x: inside.x + left, y: inside.y + top };
    // Words are small, so a hand may be a bit beside them.
    if (holds(rect, pointAt(to), to === from && isOnlyWords(cell) ? near : 0)) {
      return [{ sheet, at, when: to * 2 }];
    }
    return to > from && isOnWay(rect, pointAt(from), pointAt(to))
      ? [{ sheet, at, when: from * 2 + 1 }]
      : [];
  });
}
/** Whether the way from here to there goes through a rectangle. That's what one sees of the sides of a slab. */
function isOnWay(rect: Rect, from: Point, to: Point): boolean {
  let [first, last] = [0, 1];
  for (const way of [0, 1] as const) {
    const long = to[way] - from[way] || 1e-9;
    const [one, two] = [(start(rect, way) - from[way]) / long, (end(rect, way) - from[way]) / long];
    [first, last] = [Math.max(first, Math.min(one, two)), Math.min(last, Math.max(one, two))];
  }
  return first <= last;
}
/** The names of the pages lie flat on the board. */
function titleHit(surface: Surface, at: Point, { titles }: Measure): Target | undefined {
  const names = titlesOn(surface, titles);
  for (const [k, sheet] of surface.sheets.all.entries()) {
    const title = titleAt(names[k] ?? [], at, MOUSE.near);
    if (title) {
      return { sheet, path: title.path, isThing: true, isName: true };
    }
  }
  return undefined;
}
/**
 * Where one sees the corners of this from here, the upper right one second. It's a rectangle from the front, so high above
 * the board.
 */
export const cornersAside = (
  { angle, pane, view }: Pick<Surface, "angle" | "pane" | "view">,
  rect: Rect,
  height: number,
): readonly Point[] => cornersOf(rect).map((at) => angle.seenIn(pane, at, height * view.zoom));
/** The part of the window in which one sees it. */
export const spanAside = (surface: Surface, rect: Rect, height: number): Rect =>
  spanOf(cornersAside(surface, rect, height).map(([x, y]) => ({ x, y, wide: 0, high: 0 })));
/** How high above the board one sees the upper face of a box. */
export function faceOf(surface: Surface, path = ""): number {
  const sheet = surface.sheetNamed(path.split(".")[0]);
  if (!sheet) {
    return 0;
  }
  const { foot, thick } = heightsNow(sheet);
  const at = numberOf(sheet.glide.goal.page, path);
  return (foot[at] ?? 0) + (thick[at] ?? 0);
}
