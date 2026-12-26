// What a hand would take or do at a point of the window. A finger needs more room around everything than a
// mouse.
import type { Lettering } from "#board/labels";
import { numberOf, rectOf } from "#board/lay";
import { center, end, other, type Point, type Rect, size, start, type Way } from "#board/rect";
import { under } from "#board/under";
import type { Letters } from "#skin/skin";
import type { Sheet } from "#web/board/sheets";
import type { Edge } from "#web/board/stretch";
import type { Surface } from "#web/board/surface";
import { isOnTitle, titleOf } from "#web/board/titles";

/** Everything here in pixels of the window. */
interface Reach {
  /** How far off this hand may be when it draws. */
  readonly slack: number;
  /** So near beside something small, it still means that. */
  readonly near: number;
  /** A name is at least so large for it. */
  readonly least: Pick<Rect, "wide" | "high">;
  /** So far outside of an edge, and so far inside, it takes that edge, and so far beside its middle. */
  readonly edge: readonly [out: number, into: number, beside: number];
  /** So far it goes before a press becomes something else. */
  readonly still: number;
  /** After so many milliseconds without moving, it lifts a box. */
  readonly patience: number;
}
export const MOUSE: Reach = {
  ...{ slack: 9, near: 3, least: { wide: 44, high: 24 } },
  ...{ edge: [7, 4, Number.POSITIVE_INFINITY], still: 4, patience: 450 },
};
/** A finger takes an edge only in its middle. Otherwise the next box, right beside this one, would pull it. */
export const FINGER: Reach = {
  ...{ slack: 15, near: 10, least: { wide: 64, high: 44 } },
  ...{ edge: [22, 10, 24], still: 8, patience: 380 },
};
export interface Target {
  readonly sheet: Sheet;
  readonly path: string;
  readonly isThing: boolean;
}
/** How large words are, for whatever a hand could take by them. */
export interface Measure {
  readonly lettering: Lettering;
  readonly titles: Letters;
}

export function targetAt(
  surface: Surface,
  at: Point,
  { near, least }: Reach,
  { lettering, titles }: Measure,
): Target | undefined {
  const { view, pane, sheets } = surface;
  const point = surface.pointAt(at);
  const wideOf = (words: string): number => lettering.wideOf(words, titles);
  for (const sheet of [...sheets.all].reverse()) {
    const { zoom } = view;
    const [x, y] = [point[0] - sheet.at[0], point[1] - sheet.at[1]];
    const reach = {
      ...{ reach: near / zoom, least: { wide: least.wide / zoom, high: least.high / zoom } },
    };
    const found = under(sheet.laid, [x, y], { ...lettering, zoom }, reach);
    if (found) {
      return { sheet, ...found };
    }
    const title = titleOf(sheet, view, pane, wideOf);
    if (title && isOnTitle(title, at, near)) {
      return { sheet, path: sheet.name, isThing: true };
    }
  }
  return undefined;
}
/** So near beside a page, a finger that pulls into it draws there: a thumb doesn't hit an edge. */
const BESIDE = 28;
/** The page that a finger is about to pull into, from right beside it. */
export function pageAhead(surface: Surface, [x, y]: Point, [toX, toY]: Point): Sheet | undefined {
  const near = BESIDE / surface.view.zoom;
  const far = (near * 1.5) / Math.max(1e-6, Math.hypot(toX - x, toY - y));
  const ahead = surface.sheetAt([x + (toX - x) * far, y + (toY - y) * far]);
  return ahead && surface.sheetAt([x, y], near) === ahead ? ahead : undefined;
}

/** Where a box is on the board as one sees it right now. */
export function seenRect(surface: Surface, path: string): Rect | undefined {
  const sheet = surface.sheetNamed(path.split(".")[0]);
  const at = sheet ? numberOf(sheet.glide.goal.page, path) : -1;
  if (!sheet || !sheet.glide.part.isThere[at]) {
    return undefined;
  }
  const rect = rectOf(sheet.glide.part, at);
  return { ...rect, x: rect.x + sheet.at[0], y: rect.y + sheet.at[1] };
}
/**
 * The edges of what is selected at this point: those at its lower and right end. A box at the far end of
 * its room has nothing to pull there, so it's the one at the other side.
 */
export function edgesAt(surface: Surface, at: Point, { edge }: Reach): readonly Edge[] {
  const { picked, view } = surface;
  const rect = picked === undefined ? undefined : seenRect(surface, picked);
  if (!rect) {
    return [];
  }
  const point = surface.pointAt(at);
  const [out, into, beside] = edge.map((far) => far / view.zoom) as [number, number, number];
  const isNear = ([0, 1] as const).every(
    (way) => point[way] > start(rect, way) - out && point[way] < end(rect, way) + out,
  );
  /** How far it is from the middle of an edge, along that edge. */
  const off = (way: Way): number => Math.abs(point[other(way)] - center(rect, other(way)));
  return isNear
    ? ([0, 1] as const)
        // Of something small there has to be enough left to take it by.
        .filter((way) => point[way] > end(rect, way) - Math.min(into, size(rect, way) / 5))
        .filter((way) => off(way) < beside)
        .map((way) => ({ way, isEnd: true }))
    : [];
}
