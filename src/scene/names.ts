// Where the names in a scene stand. Each has a thin line up from its tower, and stands beside its end: to the right of it, or else
// to the left, or else a bit higher. When there's no room for it, it isn't there. So no two of them ever lie over each other.
import type { Id } from "#engine/list";
import type { Point, Rect } from "#engine/shape";

export interface Asked {
  readonly id: Id;
  /** How large it is. */
  readonly wide: number;
  readonly high: number;
  /** Where its line begins on the page. */
  readonly from: Point;
  /** Where its line ends on the page when it goes up by so many steps. */
  readonly upTo: (step: number) => Point;
}
/** Where a name stands. */
export interface Placed {
  readonly id: Id;
  readonly step: number;
  /** To the left of its line, and not to the right of it. */
  readonly isLeft: boolean;
  /** The middle of the edge that is beside the line. */
  readonly at: Point;
  readonly area: Rect;
}
/** So far a name is from its line, and so much room is between two names. */
const [BESIDE, ROOM] = [6, 3];
/** How far up a name can go. When there's no room above, its line is a bit shorter than usual. */
const STEPS = [...Array.from({ length: 20 }, (_, step) => step), -1, -2];

function placeFor({ id, wide, high, upTo }: Asked, step: number, isLeft: boolean): Placed {
  const [x, y] = upTo(step);
  const at: Point = [isLeft ? x - BESIDE : x + BESIDE, y];
  return {
    id,
    step,
    isLeft,
    at,
    area: { x: isLeft ? at[0] - wide : at[0], y: y - high / 2, wide, high },
  };
}
const touches = (one: Rect, other: Rect, room: number): boolean =>
  one.x < other.x + other.wide + room &&
  other.x < one.x + one.wide + room &&
  one.y < other.y + other.high + room &&
  other.y < one.y + one.high + room;
/** Whether a line that goes up from one point to another goes through this. */
function crosses([ax, ay]: Point, [bx, by]: Point, { x, y, wide, high }: Rect): boolean {
  const [top, bottom] = [
    Math.max(Math.min(ay, by), y - ROOM),
    Math.min(Math.max(ay, by), y + high + ROOM),
  ];
  if (top > bottom) {
    return false;
  }
  const xAt = (at: number): number => (ay === by ? ax : ax + ((bx - ax) * (at - ay)) / (by - ay));
  const [one, other] = [xAt(top), xAt(bottom)];
  return Math.min(one, other) < x + wide + ROOM && Math.max(one, other) > x - ROOM;
}
interface Known extends Placed {
  readonly asked: Asked;
}
const endOf = ({ asked, step }: Known): Point => asked.upTo(step);

/**
 * Finds a place for each of them, and the first ones choose first. `last` is where they stood in the last picture. A name stays
 * there for as long as it can, so while the scene leans or turns, hardly any goes elsewhere. `taken` is what nobody may lie on.
 */
export function placesFor(
  all: readonly Asked[],
  room: Rect,
  last: ReadonlyMap<Id, Pick<Placed, "step" | "isLeft">>,
  taken: readonly Rect[] = [],
): ReadonlyMap<Id, Placed> {
  const found: Known[] = [];
  for (const asked of all) {
    const isFree = ({ area }: Placed): boolean =>
      area.x >= room.x &&
      area.x + area.wide <= room.x + room.wide &&
      area.y >= room.y &&
      area.y + area.high <= room.y + room.high &&
      !taken.some((one) => touches(area, one, ROOM)) &&
      !found.some((one) => touches(area, one.area, ROOM));
    /** Whether no line goes through a name. That's nicer, and not always possible. */
    const isClear = ({ area, step }: Placed): boolean =>
      !found.some(
        (one) =>
          crosses(one.asked.from, endOf(one), area) ||
          crosses(asked.from, asked.upTo(step), one.area),
      );
    const known = last.get(asked.id);
    const own = known && placeFor(asked, known.step, known.isLeft);
    const next = own && isFree(own) && isClear(own) ? own : searched(asked, isFree, isClear);
    if (next) {
      found.push({ ...next, asked });
    }
  }
  return new Map(found.map(({ asked: _, ...placed }) => [placed.id, placed]));
}
function searched(
  asked: Asked,
  isFree: (place: Placed) => boolean,
  isClear: (place: Placed) => boolean,
): Placed | undefined {
  let first: Placed | undefined;
  for (const step of STEPS) {
    for (const isLeft of [false, true]) {
      const place = placeFor(asked, step, isLeft);
      if (isFree(place)) {
        if (isClear(place)) {
          return place;
        }
        first ??= place;
      }
    }
  }
  return first;
}
