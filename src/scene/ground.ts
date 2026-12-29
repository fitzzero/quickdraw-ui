// Who stands where on a piece of floor. It has cells, and everything on it takes as many as it needs. Whatever is there keeps its
// place, so one learns where to look. What is new goes where there's room, and nobody has to move for it.
import type { Id } from "#engine/list";
import type { Point } from "#engine/shape";
import type { Feet } from "#scene/order";

/** Something that takes so much of the floor. */
export interface Takes {
  readonly id: Id;
  readonly size: number;
}
/** Counted in cells. */
interface Place {
  readonly u: number;
  readonly v: number;
  readonly wide: number;
  readonly deep: number;
}
type Shape = Pick<Place, "wide" | "deep">;
export interface Floor {
  readonly wide: number;
  readonly deep: number;
  /** So much has room on it, in the same unit as what stands there. */
  readonly holds: number;
}

/** How many cells it has: few and large ones, as long as everything fits. */
const CELLS = [64, 144, 324, 900, 2500];
/** When it's too full, everything on it gets smaller by this part, as often as it takes. */
const TIGHTER = 0.88;
/** Once so little of it is taken, everything has its own size again. */
const ROOMY = 0.75;
/**
 * What needs a bit more than its cells, or a lot less, stays where it is. Otherwise the floor would never be at rest. The second
 * number is for what has only one or two of them.
 */
const [MORE, EVEN, LESS] = [1.08, 0.12, 0.5];
/** So long is each side of the size that it really has. That's the alley around it, and the room for that bit more. */
const ALLEY = 0.91;
/** So small can something be, in pixels, and one still sees it. */
const LEAST = 7;
/** So long can a cell be for how wide it is. A floor that becomes another one keeps its cells until then. */
const LONG = 2.2;
const NONE: ReadonlySet<Id> = new Set();

const meets = (one: Place, other: Place): boolean =>
  one.u < other.u + other.wide &&
  other.u < one.u + one.wide &&
  one.v < other.v + other.deep &&
  other.v < one.v + one.deep;

export class Ground {
  private readonly places = new Map<Id, Place>();
  /** Those that aren't there any more. What is new only takes their places when there's no other one. */
  private gone = NONE;
  private readonly ahead: Point;
  private floor: Floor;
  private cells = CELLS[0] ?? 1;
  private across = 1;
  private down = 1;
  /** So much of its own size everything has. */
  private tight = 1;
  /** `ahead` is the way in which one looks over it, along the floor. */
  constructor(floor: Floor, ahead: Point) {
    [this.floor, this.ahead] = [floor, ahead];
    this.cut();
  }

  /**
   * The first ones get the places that are furthest away. `gone` are those that were here a short while ago: when they come back,
   * they have their place again.
   */
  arrange(
    things: readonly Takes[],
    floor: Floor = this.floor,
    gone: ReadonlySet<Id> = NONE,
  ): ReadonlyMap<Id, Feet> {
    this.floor = floor;
    this.gone = gone;
    const here = new Set(things.map(({ id }) => id));
    for (const id of [...this.places.keys()].filter((one) => !here.has(one) && !gone.has(one))) {
      this.places.delete(id);
    }
    const [wide, deep] = this.cell;
    const isOther = Math.max(wide / deep, deep / wide) > LONG;
    const taken = things.reduce((sum, { size }) => sum + size, 0);
    const isRoomy = this.tight < 1 && taken < floor.holds * ROOMY;
    this.tight = isRoomy ? 1 : this.tight;
    if (isOther || isRoomy || !things.every((thing) => this.keep(thing))) {
      this.anew([...things].sort((one, other) => other.size - one.size));
    }
    return new Map(
      things.flatMap(({ id, size }) => {
        const place = this.places.get(id);
        return place ? [[id, this.feetOf(place, size)] as const] : [];
      }),
    );
  }
  /** Whether nobody else has taken the place of this one. */
  has(id: Id): boolean {
    return this.places.has(id);
  }
  /** In the middle of its cells. What is twice as much takes twice as much of the floor, whatever cells they have. */
  private feetOf({ u, v, wide, deep }: Place, size: number): Feet {
    const [cw, cd] = this.cell;
    const part = Math.min(1, ALLEY * Math.sqrt((size * this.tight) / (wide * deep * this.each)));
    const sideOf = (all: number): number => Math.max(Math.min(LEAST, all * ALLEY), all * part);
    const [w, d] = [sideOf(wide * cw), sideOf(deep * cd)];
    const [x, z] = [(u + wide / 2) * cw, (v + deep / 2) * cd];
    return { left: x - w / 2, right: x + w / 2, near: z - d / 2, far: z + d / 2 };
  }
  private get cell(): Point {
    return [this.floor.wide / this.across, this.floor.deep / this.down];
  }
  /** So much one cell holds. */
  private get each(): number {
    return this.floor.holds / (this.across * this.down);
  }
  private cut(): void {
    const { wide, deep } = this.floor;
    this.across = Math.max(1, Math.round(Math.sqrt((this.cells * wide) / deep)));
    this.down = Math.max(1, Math.round(this.cells / this.across));
  }
  /** It has become too full for how they stand. So all of them stand anew: on smaller cells, and if need be a bit smaller. */
  private anew(things: readonly Takes[]): void {
    for (let tight = this.tight; tight > 1e-6; tight *= TIGHTER) {
      for (const cells of CELLS) {
        this.places.clear();
        [this.tight, this.cells] = [tight, cells];
        this.cut();
        if (things.every((thing) => this.keep(thing))) {
          return;
        }
      }
    }
  }

  /** Gives something its place, or leaves it where it is. Says whether there was room. */
  private keep({ id, size }: Takes): boolean {
    const needs = (size / this.each) * this.tight;
    const cells = Math.max(1, Math.ceil(needs - EVEN / 2));
    const last = this.places.get(id);
    if (last) {
      const has = last.wide * last.deep;
      if (needs <= has * MORE + EVEN && cells >= has * LESS) {
        return true;
      }
    }
    const next = (last && this.beside(last, cells, id)) ?? this.furthest(cells, id);
    if (next) {
      this.places.set(id, next);
    } else {
      this.places.delete(id);
    }
    return next !== undefined;
  }
  /** It has become much larger or smaller. So it grows or shrinks where it is, as far as there's room. */
  private beside(last: Place, cells: number, id: Id): Place | undefined {
    const [u, v] = [last.u + last.wide / 2, last.v + last.deep / 2];
    return this.best(this.shapeFor(cells), id, (place) =>
      meets(place, last)
        ? -Math.hypot(place.u + place.wide / 2 - u, place.v + place.deep / 2 - v)
        : undefined,
    );
  }
  private furthest(cells: number, id: Id): Place | undefined {
    const [[cw, cd], [dx, dz]] = [this.cell, this.ahead];
    return this.best(
      this.shapeFor(cells),
      id,
      ({ u, v, wide, deep }) => (u + wide / 2) * cw * dx + (v + deep / 2) * cd * dz,
    );
  }
  /** The free place of this shape that is worth most. */
  private best(
    shape: Shape,
    id: Id,
    worth: (place: Place) => number | undefined,
  ): Place | undefined {
    const others = [...this.places].filter(([other]) => other !== id);
    const here = others.filter(([other]) => !this.gone.has(other));
    const found =
      this.among(shape, others, worth) ??
      (here.length < others.length ? this.among(shape, here, worth) : undefined);
    for (const [other, place] of found ? others : []) {
      if (found && meets(place, found)) {
        // Where something new stands, nobody remembers what was there.
        this.places.delete(other);
      }
    }
    return found;
  }
  private among(
    shape: Shape,
    others: readonly (readonly [Id, Place])[],
    worth: (place: Place) => number | undefined,
  ): Place | undefined {
    let [found, most]: [Place | undefined, number] = [undefined, Number.NEGATIVE_INFINITY];
    for (let u = 0; u + shape.wide <= this.across; u++) {
      for (let v = 0; v + shape.deep <= this.down; v++) {
        const place = { u, v, ...shape };
        const own = worth(place) ?? Number.NEGATIVE_INFINITY;
        if (own > most && !others.some(([, other]) => meets(other, place))) {
          [found, most] = [place, own];
        }
      }
    }
    return found;
  }
  /** As square as it goes, with few cells to spare. */
  private shapeFor(cells: number): Shape {
    const [cw, cd] = this.cell;
    let [best, least]: [Shape, number] = [
      { wide: 1, deep: Math.min(cells, this.down) },
      Number.POSITIVE_INFINITY,
    ];
    for (let wide = 1; wide <= this.across; wide++) {
      const deep = Math.ceil(cells / wide);
      const costs =
        (wide * deep - cells) / cells + Math.abs(Math.log((wide * cw) / (deep * cd))) * 0.7;
      if (deep <= this.down && costs < least) {
        [best, least] = [{ wide, deep }, costs];
      }
    }
    return best;
  }
}
