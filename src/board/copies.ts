// A box that can be there any number of times shows two more, each fainter. So from afar one sees that it's a list. They
// take no room, and nothing on the page moves for them. Where nothing is free, it looks like a pile instead.
import { end, type Point, type Rect, size, start } from "#board/rect";
import { cellAt, rectOf } from "#board/shown";
import type { Part } from "#engine/given";
import { type Cell, isLifted, isScroller, type Page, scrollWay } from "#engine/page";

/** How much one sees of them, the nearest one first. */
export const FADES = [0.55, 0.25] as const;
/** Of a box that scrolls, one also sees the beginning of what goes on below its end. But not less than that. */
const LEAST = 12;

/** One of them. */
export interface Copy {
  /** The box that it's a copy of. */
  readonly at: number;
  /** It's the first one behind that, or the second. */
  readonly nth: 1 | 2;
  /** The place of the box, and how many there are from that one on for all that is in it. */
  readonly place: number;
  readonly places: number;
  /** Where its own places begin, behind those of the page. */
  readonly own: number;
}
const known = new WeakMap<Part, readonly Copy[]>();
/** All of them on a page, as it's going to be. It's worked out once. */
export function copiesOn(part: Part): readonly Copy[] {
  const before = known.get(part);
  if (before) {
    return before;
  }
  const { cells, scrollers } = part.list as Page;
  const found: Copy[] = [];
  let own = 1 + scrollers.length;
  for (const { at, up, end: last, box, place } of cells) {
    const count = box.many === true && up >= 0 && part.isThere[at] ? roomFor(part, at) : 0;
    // Whatever scrolls in there has a place of its own for what is in it.
    const inner = scrollers.filter((one) => one >= at && one < last).at(-1);
    const places = inner === undefined ? 1 : scrollers.indexOf(inner) + 2 - place;
    for (const nth of [1, 2] as const) {
      if (nth <= count) {
        found.push({ at, nth, place, places, own });
        own += places;
      }
    }
  }
  known.set(part, found);
  return found;
}
/** How far it is from such a box to the next one: as far as from any box there to the one that follows it. */
export function stepOf(part: Part, at: number): Point {
  const { up } = cellAt(part.list as Page, at);
  const { along, look } = cellAt(part.list as Page, up);
  const by = size(rectOf(part, at), along) + look.gap;
  return along === 0 ? [by, 0] : [0, by];
}
/** Where the first or second ghost copy stands from the box itself, wrapping onto the next line when needed. */
export function offsetOf(part: Part, at: number, nth: 1 | 2): Point {
  const page = part.list as Page;
  const parent = cellAt(page, cellAt(page, at).up);
  if (!parent.wraps) {
    const [across, down] = stepOf(part, at);
    return [across * nth, down * nth];
  }
  const { x, y, wide, high } = rectOf(part, at);
  const parentRect = rectOf(part, parent.at);
  const { padX, gap } = parent.look;
  const innerLeft = parentRect.x + padX;
  const innerRight = end(parentRect, 0) - padX;
  let lineBottom = y + high;
  for (let i = parent.at + 1; i < parent.end; ) {
    const one = cellAt(page, i);
    if (part.isThere[i] && !isLifted(one)) {
      const sibling = rectOf(part, i);
      if (sibling.y < y + high - 0.5 && end(sibling, 1) > y + 0.5) {
        lineBottom = Math.max(lineBottom, end(sibling, 1));
      }
    }
    i = one.end;
  }
  let [curX, curY] = [x, y];
  for (let k = 1; k <= nth; k++) {
    if (curX + wide + gap + wide <= innerRight + 0.5) {
      curX += wide + gap;
    } else {
      curX = innerLeft;
      curY = lineBottom + gap;
      lineBottom = curY + high;
    }
  }
  return [curX - x, curY - y];
}

/** How many of the two have free room in the box around it. A row that nobody drew shows no edge, so it's no end. */
function roomFor(part: Part, at: number): number {
  const page = part.list as Page;
  const cell = cellAt(page, at);
  if (isLifted(cell)) {
    return 0;
  }
  let home = cellAt(page, cell.up);
  while (home.isBare && home.up >= 0) {
    home = cellAt(page, home.up);
  }
  const { gap } = cellAt(page, cell.up).look;
  const others = othersIn(part, home, cell).map((one) => around(rectOf(part, one), gap - 0.5));
  const { x, y, wide, high } = rectOf(part, at);
  const isFree = (k: 1 | 2): boolean => {
    const [dx, dy] = offsetOf(part, at, k);
    const next = { x: x + dx, y: y + dy, wide, high };
    return isInside(part, home, cell, next) && !others.some((one) => meets(one, next));
  };
  return isFree(1) ? (isFree(2) ? 2 : 1) : 0;
}
/** Whatever one sees in there, but not that box itself, those around it, or what lies on top. */
function othersIn(part: Part, home: Cell, cell: Cell): readonly number[] {
  const page = part.list as Page;
  const found: number[] = [];
  for (let at = home.at + 1; at < home.end; ) {
    const one = cellAt(page, at);
    const isSkipped = !part.isThere[at] || isLifted(one) || at === cell.at;
    const isAround = at < cell.at && one.end > cell.at;
    if (!isSkipped && !isAround && !one.isBare) {
      found.push(at);
    }
    at = isSkipped ? one.end : at + 1;
  }
  return found;
}
/** Across, it's as large as the first one, and that has its place already. */
function isInside(part: Part, home: Cell, { up }: Cell, next: Rect): boolean {
  const parent = cellAt(part.list as Page, up);
  const homeRect = rectOf(part, home.at);
  if (parent.wraps) {
    const fitsX = end(next, 0) < end(homeRect, 0) - home.look.padX + 0.5;
    const fitsY =
      isScroller(home) && scrollWay(home) === 1
        ? start(next, 1) < end(homeRect, 1) - LEAST
        : end(next, 1) < end(homeRect, 1) - home.look.padY + 0.5;
    return fitsX && fitsY;
  }
  const { along } = parent;
  const pad = along === 0 ? home.look.padX : home.look.padY;
  const last = end(homeRect, along);
  return isScroller(home) ? start(next, along) < last - LEAST : end(next, along) < last - pad + 0.5;
}
const around = ({ x, y, wide, high }: Rect, by: number): Rect => ({
  ...{ x: x - by, y: y - by, wide: wide + by * 2, high: high + by * 2 },
});
const meets = (one: Rect, other: Rect): boolean =>
  ([0, 1] as const).every(
    (way) => start(one, way) < end(other, way) && start(other, way) < end(one, way),
  );
