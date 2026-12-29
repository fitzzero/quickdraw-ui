// Where code wants boxes of the drawing, such as the name of a line at its end. The drawing says that they are `placed`, and
// a sketch gives each of them a point, by its name there and the `id` of its item.
import { sitsAt } from "#bones/place";
import type { Part } from "#engine/given";
import type { Id } from "#engine/list";
import type { Cell, Cells } from "#engine/page";
import type { Point } from "#engine/shape";
import { calledIn, type Placing, type Seat } from "#engine/sketch";

/** All that one sketch says about that. */
export class Seats {
  private readonly all = new Map<string, Omit<Seat, "by">>();
  /** What the boxes are called that it brings somewhere, or that it has only asked how large they are. */
  readonly names = new Set<string>();
  clear(): void {
    this.all.clear();
    this.names.clear();
  }
  take(name: string, at: Point, { id, from, much = 1, ink }: Placing = {}): void {
    this.names.add(name);
    const part = (way: 0 | 1): number => PART[sitsAt(from, way)];
    this.all.set(keyOf(name, id), { at, from: [part(0), part(1)], much, ink });
  }
  of(name: string, id: Id | undefined): Omit<Seat, "by"> | undefined {
    return this.all.get(keyOf(name, id));
  }
}
/** So far to the right or down a point is in a box. */
const PART = { start: 0, middle: 0.5, end: 1, fill: 0.5 } as const;
export const keyOf = (name: string, id: Id | undefined): string =>
  id === undefined ? name : `${typeof id} ${id} ${name}`;

/** Whether an object of `fill` stands in another one, or is that. */
export function isWithin({ scopes }: Cells, own: number, outer: number): boolean {
  let at = own;
  while (at > outer) {
    at = scopes[at]?.up ?? -1;
  }
  return at === outer;
}
/**
 * In which object of `fill` the boxes stand that somebody knows who draws in the box with the number `by`. What lies on top has one
 * for itself, and so has a part that is only a picture. Both stand beside the boxes of the one around that.
 */
export function homeOf({ cells, scopes }: Cells, by: number): number {
  const { scope } = cells[by] as Cell;
  const { cell, up = -1 } = scopes[scope] ?? {};
  return cell === by && up >= 0 ? up : scope;
}
/**
 * Where a box belongs, by those that draw in the same part: `by` are the numbers of their boxes. Each only knows the names in
 * its own object of `fill`, and in those inside of that. So two tiles with the same names never mix them up.
 */
export function seatAmong(
  { list }: Part,
  [at, id]: readonly [at: number, id: Id | undefined],
  drawers: readonly (readonly [by: number, seats: Seats])[],
): Seat | null {
  const cell = list.cells[at] as Cell;
  for (const [by, seats] of drawers) {
    const isKnown = isWithin(list, cell.scope, homeOf(list, by));
    const seat = isKnown ? seats.of(calledIn(cell), id) : undefined;
    if (seat) {
      return { by, ...seat };
    }
  }
  return null;
}
