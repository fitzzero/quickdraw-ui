// The boxes of a page that stand turned, for whoever looks from the side: where each of them is on the board, and how high
// everything else is on them.
import { type Copy, copiesOn, stepOf } from "#board/copies";
import { type Laid, pathOf, rectOf } from "#board/lay";
import type { Point, Rect } from "#board/rect";
import { heightsOn } from "#board/stands-out";
import type { Camera, High, Tilt } from "#board/turn";
import type { Part } from "#engine/given";
import type { Heights, Tilted } from "#engine/heights";
import { floorOf } from "#web/board/floors";
import type { Sheet } from "#web/board/sheets";
import type { Layer, OnTurned } from "#web/letters/blocks";

/** Where the boxes of a page are: where one sees them right now, or where they belong. */
export type Spot = readonly [part: Part, corner: Point];
export const nowOf = ({ glide, at }: Sheet): Spot => [glide.part, at];

/** One of these boxes, or a fainter copy behind it. */
export interface TurnedBox extends OnTurned {
  readonly at: number;
  readonly degrees: number;
  readonly out: number;
  readonly copy?: Copy | undefined;
  /** So high goes whatever is on it, above its lower side. */
  readonly top: number;
}
type Cell = Laid["page"]["cells"][number];
/** All that is turned on a page. It can have thousands of boxes, so nobody looks through all of them in each picture. */
interface Known {
  readonly all: readonly TurnedBox[];
  /** The numbers of those that stand on each of them, and with -1 of those that stand on none. */
  readonly inside: ReadonlyMap<number, readonly number[]>;
  /** Each of them by its tag, but no copy. */
  readonly byTag: ReadonlyMap<number, TurnedBox>;
  /** All boxes that lie flat on the one with this tag, or with 0 on the page. */
  readonly flat: ReadonlyMap<number, readonly Cell[]>;
}
const known = new WeakMap<Heights, Known>();
const NONE: readonly never[] = [];
function knownOn(laid: Laid): Known | undefined {
  const heights = heightsOn(laid);
  const { tilted, on = [] } = heights;
  const before = known.get(heights);
  if (before || !tilted) {
    return before;
  }
  const all = listOn(laid, heights, tilted);
  const found = {
    all,
    inside: groupedBy([...all.keys()], (nth) => all[nth]?.on ?? -1),
    byTag: new Map(all.filter(({ copy }) => !copy).map((one) => [one.tag, one])),
    flat: groupedBy(laid.page.cells, ({ at }) => on[at] ?? 0),
  };
  known.set(heights, found);
  return found;
}
function groupedBy<One>(all: readonly One[], keyOf: (one: One) => number): Map<number, One[]> {
  const found = new Map<number, One[]>();
  for (const one of all) {
    const others = found.get(keyOf(one)) ?? [];
    others.push(one);
    found.set(keyOf(one), others);
  }
  return found;
}
/** All of them on this page. As long as nothing on it stands in another way, it's the same list. */
export const turnedOn = ({ glide }: Pick<Sheet, "glide">): readonly TurnedBox[] =>
  knownOn(glide.goal)?.all ?? NONE;
/** The numbers of those that stand on the one with this number, or with -1 on none. */
export const turnedIn = ({ glide }: Pick<Sheet, "glide">, nth: number): readonly number[] =>
  knownOn(glide.goal)?.inside.get(nth) ?? NONE;
/** All boxes that lie flat on the turned one with this tag, or with 0 on the page itself. */
export const flatOn = (laid: Laid, tag: number): readonly Cell[] => {
  const found = knownOn(laid);
  return found ? (found.flat.get(tag) ?? NONE) : laid.page.cells;
};
function listOn(
  { page, part }: Laid,
  heights: Heights,
  tilted: readonly Tilted[],
): readonly TurnedBox[] {
  const copies = groupedBy(copiesOn(part), ({ at }) => at);
  const tops = topsOn(page.cells.length, heights, tilted);
  const all: TurnedBox[] = [];
  /** The number of each of them, by its tag, for the page itself and for each copy. */
  const numbers = new Map<Copy | undefined, number[]>();
  for (const [k, { at, on, ...one }] of tilted.entries()) {
    for (const copy of [undefined, ...copiesAround(page, copies, at)]) {
      // What it stands on can be in the copy as well, or around that.
      const base = numbers.get(copy)?.[on] ?? numbers.get(undefined)?.[on] ?? -1;
      const found = numbers.get(copy) ?? [];
      numbers.set(copy, found);
      found[k + 1] = all.length;
      all.push({
        ...{ ...one, at, copy, tag: k + 1, top: tops[k] ?? 0, foot: heights.foot[at] ?? 0 },
        ...{ places: copy && [copy.own, copy.own + copy.places], on: base },
      });
    }
  }
  return all;
}
/** Those that a box is in: its own copies, and those of any box around it. */
function copiesAround(
  { cells }: Laid["page"],
  copies: ReadonlyMap<number, readonly Copy[]>,
  from: number,
): readonly Copy[] {
  const found: Copy[] = [];
  for (let at = copies.size > 0 ? from : -1; at >= 0; at = cells[at]?.up ?? -1) {
    found.push(...(copies.get(at) ?? []));
  }
  return found;
}
/** How high each of them goes with all that is on it. */
function topsOn(
  count: number,
  { foot, thick, on = [] }: Heights,
  tilted: readonly Tilted[],
): readonly number[] {
  const tops = tilted.map(() => 0);
  for (let at = 0; at < count; at++) {
    let high = (foot[at] ?? 0) + (thick[at] ?? 0);
    for (let tag = on[at] ?? 0; tag > 0; ) {
      const { at: base, out, on: next } = tilted[tag - 1] as Tilted;
      tops[tag - 1] = Math.max(tops[tag - 1] ?? 0, high - (foot[base] ?? 0));
      [high, tag] = [high + out, next];
    }
  }
  return tops;
}
/** Where one of them stands on the board. `all` has every page. */
export function tiltOf(
  all: readonly Sheet[],
  sheet: Sheet,
  own: TurnedBox,
  spot = nowOf(sheet),
): Tilt {
  const [part, [left]] = spot;
  const { scale = 1 } = sheet.picture ?? {};
  const outer = turnedOn(sheet)[own.on];
  const { x, wide } = rectOf(part, own.at);
  const [across] = own.copy ? stepOf(part, own.copy.at) : [0];
  return {
    middle: left + (x + wide / 2 + across * (own.copy?.nth ?? 0)) * scale,
    foot: footOf(all, sheet, own) * scale,
    thick: (heightsOn(sheet.glide.goal).thick[own.at] ?? 0) * scale,
    degrees: own.degrees,
    on: outer && tiltOf(all, sheet, outer, spot),
  };
}
/** How high the middle of its lower side is above whatever it stands on, in pixels of its page. */
export function footOf(all: readonly Sheet[], sheet: Sheet, { foot, on }: TurnedBox): number {
  const outer = turnedOn(sheet)[on];
  return foot + (outer ? -outer.foot : floorOf(all, sheet));
}
/** How high something is that lies on this box of a page. `height` counts there as if nothing was turned. */
export function highOn(
  all: readonly Sheet[],
  sheet: Sheet,
  at: number,
  height: number,
  spot = nowOf(sheet),
): High {
  const { goal } = sheet.glide;
  const own = knownOn(goal)?.byTag.get(heightsOn(goal).on?.[at] ?? 0);
  const { scale = 1 } = sheet.picture ?? {};
  return own
    ? { on: tiltOf(all, sheet, own, spot), height: (height - own.foot) * scale }
    : (floorOf(all, sheet) + height) * scale;
}
/**
 * For whoever draws the page: how far above the board it begins, and which of its boxes stand turned. From the front, there
 * is no camera, and nothing of that counts.
 */
export function standingOf(
  all: readonly Sheet[],
  sheet: Sheet,
  camera: Camera | undefined,
): Pick<Layer, "turned"> & { readonly floor: number } {
  const turned = camera ? turnedOn(sheet) : NONE;
  return { floor: camera ? floorOf(all, sheet) : 0, ...(turned.length > 0 && { turned }) };
}
/** Where a box of a page is on the board from the front, or a copy of it. */
export function rectAt(
  { picture }: Pick<Sheet, "picture">,
  at: number,
  [part, [left, top]]: Spot,
  copy?: Copy,
): Rect {
  const { scale = 1 } = picture ?? {};
  const { x, y, wide, high } = rectOf(part, at);
  const [across, down] = copy ? stepOf(part, copy.at) : [0, 0];
  const by = copy?.nth ?? 0;
  return {
    ...{ x: left + (x + across * by) * scale, y: top + (y + down * by) * scale },
    ...{ wide: wide * scale, high: high * scale },
  };
}
/** What of this rectangle the page on it covers. One that stands turned throws a narrower shadow. */
export function shadeOf(sheet: Sheet, rect: Rect, open = 0): Rect {
  // Every other box comes after the page itself.
  const [{ at, degrees } = { at: -1, degrees: 0 }] = turnedOn(sheet);
  const by = at === 0 ? Math.abs(Math.cos((degrees * open * Math.PI) / 180)) : 1;
  const wide = rect.wide * by;
  return { ...rect, x: rect.x + (rect.wide - wide) / 2, wide };
}
/** The address of the turned box on which this one stands, or which it is. Two with the same one are parallel. */
export function standsOn(sheet: Sheet, at: number): string {
  const { tilted = [], on = [] } = heightsOn(sheet.glide.goal);
  const own = tilted[(on[at] ?? 0) - 1];
  return own ? pathOf(sheet.glide.goal.page, own.at) : "";
}
