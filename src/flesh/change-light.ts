// Light and glass on the way from one look to another. What both pictures have glides to its new place and color, with every
// point of it. A piece of a line has some of its numbers in the shape behind it, so the two always go together.
import { LINK, MORE, pair, type Point, SHAPE, type Shapes, SHEET } from "#engine/shape";
import { between, kindOf } from "#flesh/numbers";
import { faded, mixColor } from "#skin/mix";

/** A shape on one of the two lists. */
type Piece = readonly [shapes: Shapes, shape: number];
interface How {
  readonly place: number;
  /** The same piece in the picture before, and how far it is from there. */
  readonly twin?: Piece | undefined;
  readonly part: number;
  /** Without a twin, it goes along with its box, by so much. */
  readonly by?: Point;
  /** How much one sees of it. */
  readonly seen?: number;
}
/** Whether two pictures have equally much light in a box, of the same kinds and in the same order. */
export const areAlike = (
  before: Shapes,
  old: readonly number[],
  after: Shapes,
  own: readonly number[],
): boolean =>
  old.length === own.length &&
  old.every((shape, k) => kindOf(before, shape) === kindOf(after, own[k] ?? 0));

export function putLight(list: Shapes, [shapes, shape]: Piece, how: How): void {
  if (how.seen === 0) {
    return;
  }
  put(list, [shapes, shape], how);
  const hasMore = [LINK, SHEET].includes(kindOf(shapes, shape));
  if (hasMore && shape + 1 < shapes.count && kindOf(shapes, shape + 1) === MORE) {
    const twin = how.twin && ([how.twin[0], how.twin[1] + 1] as const);
    put(list, [shapes, shape + 1], { ...how, twin });
  }
}
const HERE: Point = [0, 0];
function put(list: Shapes, [shapes, shape]: Piece, how: How): void {
  const { place, twin, part, by = HERE, seen = 1 } = how;
  const at = shape * SHAPE;
  const [before, from] = [twin?.[0] ?? shapes, (twin?.[1] ?? shape) * SHAPE];
  const mid = (k: number): number =>
    between(before.floats[from + k] ?? 0, shapes.floats[at + k] ?? 0, part) + (by[k % 2] ?? 0);
  const to = list.next(mid(0), mid(1), mid(2), mid(3), place, kindOf(shapes, shape));
  const wordsAt = (k: number): readonly [old: number, now: number] => [
    before.words[from + k] ?? 0,
    shapes.words[at + k] ?? 0,
  ];
  list.words[to + 4] = wordsAt(4)[1];
  list.words[to + 6] = halfway(wordsAt(6), part);
  for (const k of [7, 8]) {
    const [old, now] = wordsAt(k);
    list.words[to + k] = faded(mixColor(old, now, part), seen);
  }
}
/** Two whole numbers in one. The top bit of each belongs to neither, and says the same in both pictures. */
function halfway([old, now]: readonly [number, number], part: number): number {
  const mid = (by: number): number => {
    const [one, other] = [(old >>> by) & 0x7fff, (now >>> by) & 0x7fff];
    return Math.round(between(one, other, part)) | ((now >>> by) & 0x8000);
  };
  return pair(mid(0), mid(16));
}
