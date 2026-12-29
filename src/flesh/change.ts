// The way from one skin to another. What one saw and what one is going to see are two lists of shapes, and each
// shape says to which box it belongs. So every box glides from its place to its new one, with all that it looks like.
// Between light and dark, everything meets at gray. There, neither dark nor light words would be gone, but both on
// top of each other would. So words change over at once, in the middle. And what only one of the two has is gone
// before that, or comes after it.
import type { Change, Shot } from "#engine/flesh";
import { PLACE, Places } from "#engine/places";
import { BEAM, CROSSED, type Point, type Rect, SHAPE, Shapes } from "#engine/shape";
import { areAlike, putLight } from "#flesh/change-light";
import { Index, numberOf, type Own, placeOf } from "#flesh/index-of";
import {
  between,
  FADED,
  fadedBox,
  GROUND,
  isBeside,
  isBox,
  kindOf,
  mix,
  put,
  read,
  RICH,
} from "#flesh/numbers";
import { faded } from "#skin/mix";

/** So long it takes, in milliseconds. */
export const WAY = 300;
/** Slow at both ends. */
const ease = (part: number): number => part * part * (3 - 2 * part);
/** How much one sees of what only the old picture has, and of what only the new one has. */
const goes = (part: number): number => Math.max(0, 1 - part * 2);
const comes = (part: number): number => goes(1 - part);
/** Two lines that say the same are about as wide for their height. Others aren't pulled into one shape. */
const ALIKE = 1.7;

const rectBetween = (from: Rect, to: Rect, part: number): Rect => ({
  x: between(from.x, to.x, part),
  y: between(from.y, to.y, part),
  wide: between(from.wide, to.wide, part),
  high: between(from.high, to.high, part),
});

/** One box on its way. */
interface Trip {
  readonly before: Own | undefined;
  readonly after: Own;
  readonly place: number;
  /** Where it stood, where it's going to stand, and where it stands now. */
  readonly start: Rect | undefined;
  readonly goal: Rect | undefined;
  readonly now: Rect | undefined;
}
const shiftOf = (from: Rect | undefined, to: Rect | undefined): Point => [
  (to?.x ?? 0) - (from?.x ?? 0),
  (to?.y ?? 0) - (from?.y ?? 0),
];
/** Something that only goes along with its box. */
function along(one: Rect, from: Rect | undefined, to: Rect | undefined): Rect {
  const [across, down] = shiftOf(from, to);
  return { ...one, x: one.x + across, y: one.y + down };
}

export class Way implements Change {
  private readonly from: Index;
  private readonly shapes = new Shapes(256);
  private readonly places = new Places();
  /** The boxes whose light glides, piece by piece, because both pictures have equally much of it. */
  private readonly glides = new Map<Own, boolean>();
  private start: number | undefined;
  part = 0;
  /** It keeps a copy: whoever drew that picture goes on with the same lists. */
  constructor({ shapes, places, parts }: Shot) {
    const kept = { shapes: new Shapes(shapes.count), places: new Places(), parts: [...parts] };
    kept.shapes.copy(shapes, 0, shapes.count, 0);
    kept.places.data = places.data.slice();
    kept.places.count = places.count;
    this.from = new Index(kept);
  }

  on(shot: Shot, time: number): Shot | undefined {
    this.start ??= time;
    this.part = ease(Math.min(1, Math.max(0, (time - this.start) / WAY)));
    if (this.part === 1) {
      return undefined;
    }
    const to = new Index(shot);
    const { shapes, places } = this;
    shapes.clear();
    places.clear();
    this.glides.clear();
    for (let place = 0; place < shot.places.count; place++) {
      this.move(to, place);
    }
    for (let shape = 0; shape < shot.shapes.count; shape++) {
      const kind = kindOf(shot.shapes, shape);
      if (!isBeside(kind)) {
        const trip = this.tripOf(to, shape);
        shapes.tag = numberOf(shot.shapes, shape);
        if (isBox(kind)) {
          this.box(to, shape, trip);
        } else if (kind >= BEAM) {
          this.light(to, shape, trip);
        } else if (this.part >= 0.5 || !trip.before?.words.length) {
          this.word(to, shape, { ...trip, others: trip.before }, this.from, comes(this.part));
        }
      }
    }
    return { shapes, places, parts: shot.parts };
  }
  /** A row of the table of places glides as well, such as what is scrolled. */
  private move(to: Index, place: number): void {
    const { part, first } = to.homeOf(place);
    const before = this.from.firstOf(part);
    const rowIn = ({ data }: Places, at: number): Float32Array =>
      data.subarray(at * PLACE, (at + 1) * PLACE);
    const goal = rowIn(to.places, place);
    const from = before === undefined ? goal : rowIn(this.from.places, before + place - first);
    const all = [...goal].map((one, k) => between(from[k] ?? one, one, this.part));
    const [x = 0, y = 0, round = 0, , left = 0, top = 0, right = 0, bottom = 0, much] = all;
    const clip = { left, top, right, bottom, round };
    this.places.add(x, y, Math.abs(goal[3] ?? 1), clip, true, much);
  }
  private tripOf(to: Index, shape: number): Trip {
    const place = placeOf(to.shapes, shape);
    const after = to.ownOf(shape);
    const before = this.from.find(to.homeOf(place).part, numberOf(to.shapes, shape));
    const [start, goal] = [before && this.from.anchorOf(before), to.anchorOf(after)];
    const now = start && goal ? rectBetween(start, goal, this.part) : goal;
    return { before, after, place, start, goal, now };
  }

  private box(to: Index, shape: number, trip: Trip): void {
    const { before, place, goal, now } = trip;
    const { from, shapes, part } = this;
    const [k, own, numbers] = [to.nthOf(shape), to.rectOf(shape), read(to.shapes, shape)];
    const twin = before?.boxes[k];
    if (twin === undefined) {
      put(shapes, along(own, goal, now), place, fadedBox(numbers, comes(part)));
    } else {
      const rect = rectBetween(from.rectOf(twin), own, part);
      const isGround = kindOf(to.shapes, shape) === GROUND;
      const mixed = mix(read(from.shapes, twin), numbers, part, true);
      put(shapes, rect, place, mixed, isGround ? GROUND : RICH);
      this.cross(rect, place, from.shapes, twin, goes(part));
      this.cross(rect, place, to.shapes, shape, comes(part));
    }
    if (before && k === 0) {
      this.leave(to, before, trip);
    }
  }
  /** Right on top of a box, all that only the old picture has of it. */
  private leave(to: Index, before: Own, trip: Trip): void {
    const { after, place, start, now } = trip;
    const { from, shapes, part } = this;
    for (const old of before.boxes.slice(after.boxes.length)) {
      const rect = along(from.rectOf(old), start, now);
      put(shapes, rect, place, fadedBox(read(from.shapes, old), goes(part)));
    }
    for (const old of this.hasTwins(to, trip) ? [] : before.lights) {
      const by = shiftOf(start, now);
      putLight(shapes, [from.shapes, old], { place, by, seen: goes(part), part });
    }
    for (const old of part < 0.5 || after.words.length === 0 ? before.words : []) {
      this.word(from, old, { ...trip, goal: start, others: after }, to, goes(part));
    }
  }
  private light(to: Index, shape: number, trip: Trip): void {
    const { before, place, goal, now } = trip;
    const { shapes, part, from } = this;
    const twin = this.hasTwins(to, trip) ? before?.lights[to.nthOf(shape)] : undefined;
    const how =
      twin === undefined
        ? { by: shiftOf(goal, now), seen: comes(part) }
        : { twin: [from.shapes, twin] as const };
    putLight(shapes, [to.shapes, shape], { place, part, ...how });
  }
  /** Whether each piece of light in this box is in the other picture as well. */
  private hasTwins(to: Index, { before, after }: Trip): boolean {
    const known = this.glides.get(after);
    if (known !== undefined) {
      return known;
    }
    const isIt = areAlike(this.from.shapes, before?.lights ?? [], to.shapes, after.lights);
    this.glides.set(after, isIt);
    return isIt;
  }
  /** The cross of a box that is a picture in the bones. */
  private cross(rect: Rect, place: number, shapes: Shapes, shape: number, seen: number): void {
    if (kindOf(shapes, shape) === CROSSED && seen > 0) {
      const all = read(shapes, shape);
      const [line = 0, round = 0] = all.slice(16);
      const edge = faded(all[3] ?? 0, seen);
      this.shapes.box(rect, { place, fill: 0, edge, line, round, isCrossed: true });
    }
  }
  /**
   * A line of words out of one of the pictures. Where the `other` one has it as well, it stands between both. Else it
   * goes along with its box, and one sees only so much of it.
   */
  private word(
    one: Index,
    shape: number,
    trip: Pick<Trip, "place" | "goal" | "now"> & { readonly others: Own | undefined },
    other: Index,
    seen: number,
  ): void {
    const { place, goal, now, others } = trip;
    const own = one.rectOf(shape);
    const lines = one.ownOf(shape).words;
    const twin =
      others?.words.length === lines.length ? others.words[lines.indexOf(shape)] : undefined;
    const rect =
      twin === undefined ? undefined : this.meet(own, other.rectOf(twin), one === this.from);
    const isAlone = !others?.words.length;
    const { x, y, wide, high } = rect ?? along(own, goal, now);
    const at = shape * SHAPE;
    const [piece = 0, , size = 0, ink = 0, mask = 0] = one.shapes.words.subarray(
      at + 4,
      at + SHAPE,
    );
    const to = this.shapes.next(x, y, wide, high, place, FADED);
    // A picture with colors of its own has none to say, only how much one sees of it.
    const color = mask === 0 && kindOf(one.shapes, shape) !== FADED ? 255 : ink;
    this.shapes.words.set([piece], to + 4);
    this.shapes.words.set([size, isAlone ? faded(color, seen) : color, mask], to + 6);
  }
  /** Between two lines that say the same, as far as one can tell from outside. */
  private meet(own: Rect, twin: Rect, isOld: boolean): Rect | undefined {
    const slim = ({ wide, high }: Rect): number => wide / Math.max(1, high);
    const by = slim(own) / Math.max(0.01, slim(twin));
    const isAlike = by < ALIKE && by > 1 / ALIKE;
    return isAlike ? rectBetween(own, twin, isOld ? this.part : 1 - this.part) : undefined;
  }
}
