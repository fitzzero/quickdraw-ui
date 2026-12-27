// How high the boxes of a page stand above the board, for whoever looks at it from the side. Height means something
// there. A box that holds others is a layer, one step above the one that it's in. Whatever somebody can press or type in
// stands out of its box. And all else lies flat on it: words, pictures and models.
import { isPart, isUsed } from "#bones/tree";
import { type Cell, type Cells, isLifted } from "#engine/page";

/**
 * From the foot of one layer to the foot of the next, in pixels of the page. With four more, a slab covers words that
 * stand right beside it.
 */
export const STEP = 18;
/** How thick a layer is, and also a field, a switch and a link. A button stands out further. */
const [THICK, BUTTON] = [8, 14];
/** Nothing gets higher than that, however thick a drawing says that a box is. */
const MOST = 4095;

/** Both have a number for each box, in whole pixels of the page. */
export interface Heights {
  /** Where a box begins. What lies flat has nothing but this. */
  readonly foot: readonly number[];
  readonly thick: readonly number[];
  /** The highest of all. */
  readonly top: number;
}
/** `pressed` has the numbers of all boxes that somebody can press, whatever kind they are. */
export function heightsOf({ cells }: Cells, pressed: ReadonlySet<number> = NOBODY): Heights {
  const [foot, thick, face]: [number[], number[], number[]] = [[], [], []];
  let top = 0;
  for (const cell of cells) {
    const { at, up } = cell;
    const [above, own] = standsOf(cell, pressed.has(at));
    const from = isLifted(cell) ? overAll(cells, face, up, at) : (face[up] ?? 0) + above;
    const start = Math.min(MOST - BUTTON, from);
    const end = Math.min(MOST, start + own);
    [foot[at], thick[at], face[at]] = [start, end - start, end];
    top = Math.max(top, end);
  }
  return { foot, thick, top };
}
const NOBODY: ReadonlySet<number> = new Set();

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
/** What lies over a box stands clear above everything that is in it: one more step is free between them. */
function overAll(
  cells: readonly Cell[],
  face: readonly number[],
  carrier: number,
  end: number,
): number {
  let top = 0;
  for (let at = carrier; at < end; ) {
    const cell = cells[at] as Cell;
    const isOther = at > carrier && isLifted(cell);
    top = isOther ? top : Math.max(top, face[at] ?? 0);
    at = isOther ? cell.end : at + 1;
  }
  return top + STEP * 2 - THICK;
}
