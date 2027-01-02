// The way from one skin to another. What one saw and what one is going to see are two lists of shapes, and each
// shape says to which box it belongs. So every box glides from its place to its new one, with all that it looks like.
// Between light and dark, everything meets at gray. There, neither dark nor light words would be gone, but both on
// top of each other would. So words change over at once, in the middle. And what only one of the two has is gone
// before that, or comes after it.
//
// As a wave, each box begins a bit later the further away it is from where somebody has pressed. What a page lies on is one box,
// so its new color comes as a circle that ends softly.
import type { Change, Shot, Spot, Wave } from "#engine/flesh";
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";
import { PLACE, Places } from "#engine/places";
import { BEAM, CHECK, CROSSED, type Point, type Rect, SHAPE, Shapes } from "#engine/shape";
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
  type Numbers,
  put,
  read,
  RICH,
  WET,
} from "#flesh/numbers";
import { faded } from "#skin/mix";

/** So long it takes, in milliseconds. */
export const WAY = 300;
/** As a wave, each box takes so long, and the last one begins so much later than the first. */
export const [EACH, LAG] = [480, 400];
/** Slow at both ends. */
const ease = (at: number): number => {
  const part = Math.min(1, Math.max(0, at));
  return part * part * (3 - 2 * part);
};
/** How much one sees of what only the old picture has, and of what only the new one has. */
const goes = (part: number): number => Math.max(0, 1 - part * 2);
const comes = (part: number): number => goes(1 - part);
/** Two lines that say the same are about as wide for their height. Others aren't pulled into one shape. */
const ALIKE = 1.7;
/** The numbers of a place that glide. Its size stays, and so do the rows of the table that belong to it. */
const GLIDES = [0, 1, 2, 4, 5, 6, 7, 8];

const rectBetween = (from: Rect, to: Rect, part: number): Rect => ({
  x: between(from.x, to.x, part),
  y: between(from.y, to.y, part),
  wide: between(from.wide, to.wide, part),
  high: between(from.high, to.high, part),
});

type Four = readonly [left: number, top: number, round: number, size: number];
/** One box on its way. */
interface Trip {
  readonly before: Own | undefined;
  readonly after: Own;
  readonly place: number;
  /** How far it is by now from where it's going to stand, and from where it stood. All that is in it goes along. */
  readonly by: Point;
  readonly was: Point;
}
const shiftOf = (from: Rect | undefined, to: Rect | undefined): Point => [
  (to?.x ?? 0) - (from?.x ?? 0),
  (to?.y ?? 0) - (from?.y ?? 0),
];
const HERE: Point = [0, 0];
const moved = (one: Rect, [across, down]: Point): Rect => ({
  ...one,
  x: one.x + across,
  y: one.y + down,
});

export class Way implements Change {
  private readonly from: Index;
  private readonly shapes = new Shapes(256);
  private readonly places = new Places();
  /** In a wave: how far each place of the old picture was from where it's going to be, in pixels of the page. */
  private readonly ways: Point[] = [];
  /** The boxes whose light glides, piece by piece, because both pictures have equally much of it. */
  private readonly glides = new Map<Own, boolean>();
  private start: number | undefined;
  /** So many milliseconds have gone by. */
  private passed = 0;
  part = 0;

  readonly wave: Wave | undefined;
  readonly letters: Change["letters"];
  /** It keeps a copy: whoever drew that picture goes on with the same lists. */
  constructor({ shapes, places, parts }: Shot, wave?: Wave) {
    this.wave = wave;
    const kept = { shapes: new Shapes(shapes.count), places: new Places(), parts };
    kept.shapes.copy(shapes, 0, shapes.count, 0);
    kept.places.copy(places);
    this.from = new Index(kept);
    this.letters = [kept.shapes.words, this.from.letters];
  }

  on(shot: Shot, time: number): Shot | undefined {
    this.start ??= time;
    this.passed = time - this.start;
    const all = ease(this.passed / (this.wave ? EACH + LAG : WAY));
    this.part = all;
    if (all === 1) {
      return undefined;
    }
    const to = new Index(shot);
    const { shapes, places } = this;
    shapes.clear();
    places.copy(shot.places);
    this.glides.clear();
    let last: number | undefined;
    for (let shape = 0; shape < shot.shapes.count; shape++) {
      const kind = kindOf(shot.shapes, shape);
      if (!isBeside(kind)) {
        shapes.tag = numberOf(shot.shapes, shape);
        const place = placeOf(shot.shapes, shape);
        if (this.wave) {
          this.enter(to, shape, this.wave);
        }
        // The row of a camera belongs to no shape. So it stays as it is, and a look has no other one.
        if (place !== last) {
          this.move(to, place);
        }
        last = place;
        const trip = this.tripOf(to, shape);
        if (isBox(kind)) {
          this.box(to, shape, trip);
        } else if (kind >= BEAM) {
          this.light(to, shape, trip);
        } else if (this.part >= 0.5 || !trip.before?.words.length) {
          this.word(to, shape, { ...trip, others: trip.before }, this.from, comes(this.part));
        }
        if (to.isFirst(shape)) {
          this.leave(to, trip);
          this.lose(to, trip, shapes.tag);
        }
      }
    }
    this.part = all;
    return { shapes, places, parts: shot.parts };
  }
  /** In a wave, it's the turn of this shape. The further away the middle of its box is, the later that begins. */
  private enter(to: Index, shape: number, [x, y, far]: Wave): void {
    const { part } = to.homeOf(placeOf(to.shapes, shape));
    const at = numberOf(to.shapes, shape);
    const own = to.find(part, at, false);
    const box = this.under(to, part, at) ?? own?.words[0] ?? to.boxOf(own) ?? shape;
    const one = to.rectOf(box);
    const row = placeOf(to.shapes, box) * PLACE;
    const [left, top, , size] = to.places.data.subarray(row) as unknown as Four;
    const across = left - (one.x + one.wide / 2) * size - x;
    const down = top - (one.y + one.high / 2) * size - y;
    this.part = ease((this.passed - LAG * Math.min(1, Math.hypot(across, down) / far)) / EACH);
  }
  /** The box with a color that something lies on, or that it is. One can read all that is on it when both change together. */
  private under(to: Index, part: Part, at: number): number | undefined {
    const { up, look } = part.list.cells[at] as Cell;
    const { home } = to.homeFor(part) as { home?: Spot };
    const own = look.fill & 128 ? to.boxOf(to.find(part, at, false)) : undefined;
    return own ?? (up < 0 ? home && this.under(to, home.part, home.at) : this.under(to, part, up));
  }
  /** A row of the table of places glides as well, such as what is scrolled. A part can have had fewer of them before. */
  private move(to: Index, place: number): void {
    const { from, places, wave } = this;
    const { part, first } = to.homeOf(place);
    const [at, old] = [place * PLACE, (from.homeFor(part)?.first ?? Number.NaN) + place - first];
    const goal = to.places.data.subarray(at);
    const was = from.isIn(part, old) ? from.places.data.subarray(old * PLACE) : goal;
    const { data } = places;
    for (const k of GLIDES) {
      data[at + k] = between(was[k] as number, goal[k] as number, this.part);
    }
    if (wave && from.isIn(part, old)) {
      // Whoever scrolls on the way sees that at once, wherever the wave is. So only what differs between the two looks glides.
      const size = -(goal[3] as number);
      const isScrolled = place > first && !to.isApart(place);
      const way = ((isScrolled ? from.shifts : this.ways)[old] ??= [
        ((was[0] as number) - (goal[0] as number)) / size,
        ((was[1] as number) - (goal[1] as number)) / size,
      ]);
      // Each box in what scrolls has a time of its own. So this is where it's going to be, and the boxes go there by themselves.
      const left = isScrolled ? 0 : (1 - this.part) * size;
      data.set([(goal[0] as number) + way[0] * left, (goal[1] as number) + way[1] * left], at);
    }
  }
  private tripOf(to: Index, shape: number): Trip {
    const place = placeOf(to.shapes, shape);
    const [after, isApart] = [to.ownOf(shape), to.isApart(place)];
    const { part } = to.homeOf(place);
    const before = this.from.find(part, numberOf(to.shapes, shape), isApart);
    const [start, goal] = isApart ? [] : [this.from.anchorOf(before), to.anchorOf(after)];
    const now = start && goal ? rectBetween(start, goal, this.part) : goal;
    return { before, after, place, by: shiftOf(goal, now), was: shiftOf(start, now) };
  }

  private box(to: Index, shape: number, { before, place, by }: Trip): void {
    const { from, shapes, part } = this;
    const [own, numbers] = [to.rectOf(shape), read(to.shapes, shape)];
    const twin = before?.boxes[to.nthOf(shape)];
    if (twin === undefined) {
      if (kindOf(to.shapes, shape) === CHECK) {
        this.check(moved(own, by), place, numbers, comes(part));
      } else {
        put(shapes, moved(own, by), place, fadedBox(numbers, comes(part)));
      }
    } else {
      const rect = rectBetween(from.rectOf(twin), own, part);
      const [wasCheck, isCheck] = [
        kindOf(from.shapes, twin) === CHECK,
        kindOf(to.shapes, shape) === CHECK,
      ];
      if (wasCheck || isCheck) {
        const old = read(from.shapes, twin);
        if (wasCheck && isCheck) {
          this.check(rect, place, mix(old, numbers, part, true), 1);
        } else if (isCheck) {
          put(shapes, rect, place, fadedBox(old, goes(part)));
          this.cross(rect, place, from.shapes, twin, goes(part));
          this.check(rect, place, numbers, comes(part));
        } else {
          put(shapes, rect, place, fadedBox(numbers, comes(part)));
          this.cross(rect, place, to.shapes, shape, comes(part));
          this.check(rect, place, old, goes(part));
        }
        return;
      }
      const isGround = kindOf(to.shapes, shape) === GROUND;
      if (isGround && this.wave) {
        this.flood(numbers, this.wave);
        return;
      }
      const mixed = mix(read(from.shapes, twin), numbers, part, true);
      put(shapes, rect, place, mixed, isGround ? GROUND : RICH);
      this.cross(rect, place, from.shapes, twin, goes(part));
      this.cross(rect, place, to.shapes, shape, comes(part));
    }
  }
  /** What a page lies on takes on its new color where the wave is by now. All that was there before stays below that. */
  private flood(now: Numbers, [x, y, far]: Wave): void {
    const { shapes, from, passed } = this;
    let end = 2;
    while (kindOf(from.shapes, end) === WET) {
      end += 2;
    }
    shapes.copy(from.shapes, 0, end, 0);
    const by = -(this.places.data[3] as number);
    const high = ((far / by) * EACH) / LAG;
    put(shapes, { x: x / by, y: y / by, wide: (high * passed) / EACH, high }, 0, now, WET);
  }
  /** Code draws nothing into this box any more. What it has drawn there goes all the same. */
  private lose(to: Index, { place }: Trip, at: number): void {
    const { part } = to.homeOf(place);
    const before = this.from.find(part, at, true);
    if (before && !to.find(part, at, true)) {
      const after = { boxes: [], words: [], lights: [] };
      this.leave(to, { before, after, place, by: HERE, was: HERE });
    }
  }
  /** Right on top of a box, all that only the old picture has of it. */
  private leave(to: Index, trip: Trip): void {
    const { before, after, was } = trip;
    const { from, shapes, part } = this;
    if (!before) {
      return;
    }
    const lights = this.hasTwins(to, trip) ? [] : before.lights;
    for (const old of [...before.boxes.slice(after.boxes.length), ...lights]) {
      const way = this.wayOf(to, old, trip);
      if (way && kindOf(from.shapes, old) >= BEAM) {
        putLight(shapes, [from.shapes, old], { ...way, seen: this.goes(part), part });
      } else if (way) {
        const rect = moved(from.rectOf(old), way.by);
        if (kindOf(from.shapes, old) === CHECK) {
          this.check(rect, way.place, read(from.shapes, old), goes(part));
        } else {
          put(shapes, rect, way.place, fadedBox(read(from.shapes, old), goes(part)));
        }
      }
    }
    for (const old of part < 0.5 || after.words.length === 0 ? before.words : []) {
      this.word(from, old, { ...trip, by: was, others: after }, to, goes(part));
    }
  }
  /**
   * Where something goes along that only the old picture has. What code has drawn counts from a place of its own, and goes
   * with that. Without one, nobody sees it any more.
   */
  private wayOf(
    to: Index,
    old: number,
    { place, was }: Trip,
  ): Pick<Trip, "place" | "by"> | undefined {
    const { from } = this;
    const before = placeOf(from.shapes, old);
    if (!from.isApart(before)) {
      return { place, by: was };
    }
    const { part, first } = from.homeOf(before);
    const own = (to.homeFor(part)?.first ?? 0) + before - first;
    return to.isIn(part, own) ? { place: own, by: HERE } : undefined;
  }
  private light(to: Index, shape: number, trip: Trip): void {
    const { before, place, by } = trip;
    const { shapes, part, from } = this;
    const twin = this.hasTwins(to, trip) ? before?.lights[to.nthOf(shape)] : undefined;
    const how =
      twin === undefined
        ? { by, seen: this.goes(1 - part) }
        : { twin: [from.shapes, twin] as const };
    putLight(shapes, [to.shapes, shape], { place, part, ...how });
  }
  /** How much one sees of light that only one picture has. In a wave, it changes over at once, as words do. So there's never none. */
  private goes(part: number): number {
    return this.wave ? Number(part <= 0.5) : goes(part);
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
  /** The tick mark inside a checked square. */
  private check(rect: Rect, place: number, all: Numbers, seen: number): void {
    if (seen > 0) {
      const [line = 0] = all.slice(16);
      const edge = faded(all[3] ?? 0, seen);
      this.shapes.box(rect, { place, fill: 0, edge, line, isCheck: true });
    }
  }
  /**
   * A line of words out of one of the pictures. Where the `other` one has it as well, it stands between both. Else it
   * goes along with its box, and one sees only so much of it.
   */
  private word(
    one: Index,
    shape: number,
    { place, by, others }: Pick<Trip, "place" | "by"> & { readonly others: Own | undefined },
    other: Index,
    seen: number,
  ): void {
    const own = one.rectOf(shape);
    const lines = one.ownOf(shape).words;
    const twin =
      others?.words.length === lines.length ? others.words[lines.indexOf(shape)] : undefined;
    const rect =
      twin === undefined ? undefined : this.meet(own, other.rectOf(twin), one === this.from);
    const isAlone = !others?.words.length;
    const { x, y, wide, high } = rect ?? moved(own, by);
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
