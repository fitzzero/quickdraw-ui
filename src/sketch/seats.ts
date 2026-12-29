// Where code wants boxes of the drawing, such as the name of a line at its end. The drawing says that they are `placed`, and
// a sketch gives each of them a point, by its name there and the `id` of its item.
import { sitsAt } from "#bones/place";
import type { Part } from "#engine/given";
import type { Id } from "#engine/list";
import type { Cell, Cells } from "#engine/page";
import type { Point, Rect } from "#engine/shape";
import type { Host, Placing, Room, Seat } from "#engine/sketch";

/** All that one sketch says about that. */
export class Seats {
  private readonly all = new Map<string, Omit<Seat, "by">>();
  /** What the boxes are called that it brings somewhere, or that it has only asked how large they are. */
  readonly names = new Set<string>();
  clear(): void {
    this.all.clear();
    this.names.clear();
  }
  take(name: string, at: Point, { id, from, much = 1 }: Placing = {}): void {
    this.names.add(name);
    const part = (way: 0 | 1): number => PART[sitsAt(from, way)];
    this.all.set(keyOf(name, id), { at, from: [part(0), part(1)], much });
  }
  of(name: string, id: Id | undefined): Omit<Seat, "by"> | undefined {
    return this.all.get(keyOf(name, id));
  }
}
/** So far to the right or down a point is in a box. */
const PART = { start: 0, middle: 0.5, end: 1, fill: 0.5 } as const;
const keyOf = (name: string, id: Id | undefined): string =>
  id === undefined ? name : `${typeof id} ${id} ${name}`;

/** What a box is called in the object of `fill` that it stands in. */
const nameOf = ({ needed, box }: Cell): string => needed?.key ?? box.name;
/** Whether one of these names belongs to a box of the page that code gives a place. */
export const placesAny = ({ list, isThere }: Part, names: ReadonlySet<string>): boolean =>
  list.cells.some(
    (cell) => cell.box.placed && isThere[cell.at] === true && names.has(nameOf(cell)),
  );
/** Whether an object of `fill` stands in another one, or is that. */
function isWithin({ scopes }: Cells, own: number, outer: number): boolean {
  let at = own;
  while (at > outer) {
    at = scopes[at]?.up ?? -1;
  }
  return at === outer;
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
    const { scope } = list.cells[by] as Cell;
    const seat = isWithin(list, cell.scope, scope) ? seats.of(nameOf(cell), id) : undefined;
    if (seat) {
      return { by, ...seat };
    }
  }
  return null;
}
/** The box with this name, for whoever draws in the box with the number `by`. */
function cellNamed(
  { cells, ...list }: Cells,
  by: number,
  name: string,
  isPlaced: boolean,
): Cell | undefined {
  const { scope } = cells[by] as Cell;
  return cells.find(
    (one) =>
      (!isPlaced || one.box.placed) &&
      nameOf(one) === name &&
      isWithin({ cells, ...list }, one.scope, scope),
  );
}
/** Where a box lies, for whoever draws behind it, in the box with the number `by`. `rectIn` says where each of them is. */
export function rectAmong(
  { list, isThere }: Part,
  by: number,
  rectIn: (at: number) => Rect,
): Room["rectOf"] {
  return (name) => {
    const cell = cellNamed(list, by, name, false);
    if (!cell || !isThere[cell.at]) {
      return undefined;
    }
    const [{ x, y, ...size }, own] = [rectIn(cell.at), rectIn(by)];
    return { ...size, x: x - own.x, y: y - own.y };
  };
}
/** How large a box with this name is, for whoever draws in the box with the number `by`. */
export function sizeAmong(
  host: Host,
  part: Part,
  by: number,
  rectIn: NonNullable<Host["rectIn"]>,
): Room["sizeOf"] {
  const { list, isThere } = part;
  return (name, id) => {
    const cell = cellNamed(list, by, name, true);
    const own = cell?.rows ? id !== undefined && host.rowWith(part, cell.at, id) : cell && part;
    if (!cell || !own || !isThere[cell.at]) {
      return undefined;
    }
    const { wide, high } = rectIn(own, cell.rows ? 0 : cell.at);
    return { wide, high };
  };
}
