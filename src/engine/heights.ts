// How high the boxes of a page stand above the board, for whoever looks at it from the side. Height means something
// there. A box that holds others is a layer, one step above the one that it's in. Whatever somebody can press or type in
// stands out of its box. And all else lies flat on it: words, pictures and models. What the drawing says to be in front of
// something rises until it's clear above that. And a box can stand turned, with all that is in it. Its middle rises then, until
// its lower edge is where the box would lie flat.
import { isPart, isUsed } from "#bones/tree";
import { type Before, oneByOne } from "#engine/one-by-one";
import { type Cell, type Cells, isLifted } from "#engine/page";
import { type Askew, type Tilted, Tilts } from "#engine/tilted";

export type { Askew, Tilted };

/**
 * From the foot of one layer to the foot of the next, in pixels of the page. With four more, a slab covers words that
 * stand right beside it.
 */
export const STEP = 18;
/** How thick a layer is, and also a field, a switch and a link. A button stands out further. */
const [THICK, BUTTON] = [8, 14];
/** What lies over something, or in front of it, stands clear above everything that is in that: one more step is free between them. */
export const APART = STEP * 2 - THICK;
/** Nothing gets higher than that, however thick a drawing says that a box is. */
const MOST = 4095;

/** All of them have a number for each box, in whole pixels of the page. */
export interface Heights {
  /**
   * Where a box begins. What lies flat has nothing but this. On a box that is turned, all of these count as if that one lay
   * flat where its middle is.
   */
  readonly foot: readonly number[];
  readonly thick: readonly number[];
  /** The highest of all. */
  readonly top: number;
  /** The boxes that stand turned, and which of them each box is or stands on. Hardly any page has some. */
  readonly tilted?: readonly Tilted[];
  readonly on?: Tilts["on"];
}
/** One box stands so far in front of another one on the same page. Both are known by their numbers, and none is in the other. */
export interface Front {
  readonly front: number;
  readonly back: number;
  readonly by: number;
}
/** `pressed` has the numbers of all boxes that somebody can press, whatever kind they are. */
export function heightsOf(
  { cells }: Cells,
  pressed: ReadonlySet<number> = NOBODY,
  fronts: readonly Front[] = [],
  askew: readonly Askew[] = [],
): Heights {
  const [foot, thick, face]: [number[], number[], number[]] = [[], [], []];
  const tilts = new Tilts(cells, askew, (cell) => standsOf(cell, pressed.has(cell.at))[1]);
  /** How high everything in a box is by now, but for what lies over something in there. */
  const inside: number[] = [];
  const behind: Front[][] = [];
  for (const one of fronts) {
    (behind[one.front] ??= []).push(one);
  }
  const clearOf = (at: number): number =>
    (behind[at] ?? []).reduce((most, { back, by }) => {
      const high = inside[back];
      return high === undefined ? most : Math.max(most, high + by + tilts.between(back, at));
    }, 0);
  for (const at of fronts.length > 0 ? turnsOf(cells, fronts) : cells.keys()) {
    const cell = cells[at] as Cell;
    const { up } = cell;
    const [above, own] = standsOf(cell, pressed.has(at));
    const from = isLifted(cell)
      ? (inside[up] ?? 0) + APART + tilts.between(up, at)
      : (face[up] ?? 0) + above;
    const lift = tilts.get(at)?.lift ?? 0;
    const start = Math.min(MOST - BUTTON, Math.max(from, clearOf(at)) + lift);
    const end = Math.min(MOST, start + own);
    [foot[at], thick[at], face[at]] = [start, end - start, end];
    raise(cells, inside, at, end, tilts);
  }
  const top = face.reduce((most, one, at) => Math.max(most, one + tilts.between(at, -1)), 0);
  const { all: tilted, on } = tilts;
  return { foot, thick, top, ...(tilted.length > 0 && { tilted, on }) };
}
const NOBODY: ReadonlySet<number> = new Set();
/**
 * A box and all those around it hold something this high. As soon as one of them is that already, so are the others. Around
 * one that is turned, that's its higher edge.
 */
function raise(
  cells: readonly Cell[],
  inside: number[],
  from: number,
  end: number,
  tilts: Tilts,
): void {
  let high = end;
  for (let at = from; at >= 0 && (inside[at] ?? -1) < high; ) {
    inside[at] = high;
    high += tilts.get(at)?.out ?? 0;
    const cell = cells[at] as Cell;
    at = isLifted(cell) ? -1 : cell.up;
  }
}
/**
 * In which order the boxes get their heights: each after the one that it's in, and after everything in those that it's in front
 * of. What lies over a box comes after all that is in that. But something in there can be in front of it, and the drawing
 * says that itself. So then it only comes after all others.
 */
function turnsOf(cells: readonly Cell[], fronts: readonly Front[]): readonly number[] {
  const { length } = cells;
  /** Whatever has something in front of it, or in front of what is in it. */
  const awaited = new Set<number>();
  // From `length` on, a number means that everything in a box has its height.
  const all: Before[] = [];
  for (const { front, back } of fronts) {
    all.push({ first: length + back, then: front });
    for (let at = back; at >= 0 && !awaited.has(at); at = (cells[at] as Cell).up) {
      awaited.add(at);
    }
  }
  for (const cell of cells) {
    const { at, up } = cell;
    all.push({ first: at, then: length + at });
    if (up >= 0) {
      const isOver = isLifted(cell);
      all.push(
        { first: up, then: at },
        isOver
          ? { first: length + up, then: at, isWish: awaited.has(at) }
          : { first: length + at, then: length + up },
      );
    }
  }
  return oneByOne(length * 2, all).filter((one) => one < length);
}

/** How far above the face around it a box begins, and how thick it is. What the drawing says counts more. */
function standsOf(
  { box: { kind, thick }, up, holds, isBare }: Cell,
  isPressed: boolean,
): readonly [above: number, thick: number] {
  if (isBare) {
    return [0, 0];
  }
  const own = thick === undefined ? undefined : Math.round(thick);
  if (isPressed || isUsed(kind)) {
    return [0, own ?? (isPressed || kind === "button" ? BUTTON : THICK)];
  }
  // A plain box is empty only until somebody draws in it.
  const isLayer = holds || kind === undefined || isPart(kind);
  return [isLayer && up >= 0 ? STEP - THICK : 0, own ?? (isLayer || up < 0 ? THICK : 0)];
}
