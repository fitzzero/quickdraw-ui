// Who stands where on a piece of floor. Whatever is there keeps its place, so one learns where to look. What is new goes where
// there's room, and nobody has to move for it, as long as there is some.
//
// How large something is there only follows from its number, and never from how well all of them fit. So a floor that is half full
// looks half full, and the same number is as large on every floor. Only where there is more than has room, all of it gets smaller.
import type { Id } from "#engine/list";
import type { Point } from "#engine/shape";
import type { Feet } from "#scene/order";
import { longestOf, type Piece, tilesOf } from "#scene/tiles";

/** Something that takes so much of the floor. */
export interface Takes {
  readonly id: Id;
  readonly size: number;
}
export interface Floor {
  readonly wide: number;
  readonly deep: number;
  /** So much has room on it, in the same unit as what stands there. */
  readonly holds: number;
  /** So much of the floor each one of that unit covers. */
  readonly each: number;
}

/** It has cells, and everything on it takes as many as it needs: few and large ones, as long as everything fits. */
const CELLS = [64, 144, 324, 900, 2500];
/** So much of its cells something covers, and the rest is the alley around it. It has room to grow up to the second part. */
export const [COVERS, MOST] = [0.8, 0.96];
/** However much too full a floor is, that's how much of it is covered at most. So there's always some room between two of them. */
const CLOSE = 0.88;
/**
 * Where nothing is as large as its number says anyway, something can need so much more than has room at its place, and stays there a
 * bit too small. Otherwise all of them would go elsewhere with every second number.
 */
const CRAMPED = 1.1;
/** So much more than its cells hold something can need when it comes, or it would take one more for nearly nothing. */
const ROUND = 1.08;
/** What needs a lot less than it has gets a smaller place. */
const LESS = 0.5;
/** With more than so much of it taken, cells never fit. */
const FULL = 0.95;
/** So small can something be, in pixels, and one still sees it. */
const LEAST = 7;
/** So much longer than wide can a cell be. A floor that becomes another one keeps its cells until then. */
const LONG = 2.2;
/** The same for a piece of a full floor, and for what stands on it. */
const [LONG_PIECE, LONG_THING] = [4, 2];
/** Two that lie beside each other don't meet. */
const LITTLE = 1e-9;
const NONE: ReadonlySet<Id> = new Set();
type Shape = Pick<Piece, "wide" | "deep">;

const meets = (one: Piece, other: Piece): boolean =>
  one.u + LITTLE < other.u + other.wide &&
  other.u + LITTLE < one.u + one.wide &&
  one.v + LITTLE < other.v + other.deep &&
  other.v + LITTLE < one.v + one.deep;

export class Ground {
  private readonly places = new Map<Id, Piece>();
  /** Those that aren't there any more. What is new only takes their places when there's no other one. */
  private gone = NONE;
  private readonly ahead: Point;
  private floor: Floor;
  private cells = CELLS[0] ?? 1;
  private across = 1;
  private down = 1;
  /** So much of its own size everything has. That's all of it, unless there is more than has room. */
  private tight = 1;
  /** In which order the floor was cut into pieces, if it was. */
  private order: readonly Id[] = [];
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
    this.tight = tightFor(floor, things);
    const [wide, deep] = this.cell;
    const isOther = Math.max(wide / deep, deep / wide) > LONG;
    if (isOther || !things.every((thing) => this.keep(thing))) {
      this.anew(things);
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
  /** In the middle of its place. What is twice as much takes twice as much of the floor, whatever place it has. */
  private feetOf({ u, v, wide, deep }: Piece, size: number): Feet {
    const [cw, cd] = this.cell;
    const [across, down] = [wide * cw, deep * cd];
    const all = Math.min(this.covers(size), MOST * across * down);
    // On a long piece, it isn't as long as that, if it has room enough.
    const long = Math.max(across / down, down / across);
    const short = Math.min(across, down) * Math.sqrt(all / (across * down));
    const most = Math.min(across, down) * Math.sqrt(MOST);
    const own =
      long > LONG_THING ? Math.max(short, Math.min(most, Math.sqrt(all / LONG_THING))) : short;
    const sideOf = (side: number, room: number): number =>
      Math.max(side, Math.min(LEAST, room * Math.sqrt(COVERS)));
    const [w, d] = across < down ? [own, all / own] : [all / own, own];
    const [halfWide, halfDeep] = [sideOf(w, across) / 2, sideOf(d, down) / 2];
    const [x, z] = [(u + wide / 2) * cw, (v + deep / 2) * cd];
    return { left: x - halfWide, right: x + halfWide, near: z - halfDeep, far: z + halfDeep };
  }
  /** So much of the floor something covers. */
  private covers(size: number): number {
    return Math.max(LITTLE, size * this.floor.each * this.tight);
  }
  private get cell(): Point {
    return [this.floor.wide / this.across, this.floor.deep / this.down];
  }
  private cut(): void {
    const { wide, deep } = this.floor;
    this.across = Math.max(1, Math.round(Math.sqrt((this.cells * wide) / deep)));
    this.down = Math.max(1, Math.round(this.cells / this.across));
  }
  /** With how they stand, one of them has no room. So all of them stand anew: on smaller cells, or each on a piece of the floor. */
  private anew(things: readonly Takes[]): void {
    const all = [...things].sort((one, other) => other.size - one.size);
    const { wide, deep } = this.floor;
    const taken = all.reduce((sum, { size }) => sum + this.covers(size), 0) / COVERS;
    for (const cells of taken > FULL * wide * deep ? [] : CELLS) {
      this.begin(cells);
      if (all.every((thing) => this.keep(thing))) {
        this.order = [];
        return;
      }
    }
    this.tile(all, taken / (wide * deep));
  }
  private begin(cells: number): void {
    this.places.clear();
    this.cells = cells;
    this.cut();
  }
  /** Each gets a piece of the floor that is as large as it needs. What is left of it is in front. */
  private tile(all: readonly Takes[], taken: number): void {
    this.begin(CELLS.at(-1) ?? 1);
    const { across, down, ahead, floor } = this;
    const part = Math.min(1, taken);
    const isAcross = floor.wide >= floor.deep;
    const [wide, deep] = [across * (isAcross ? part : 1), down * (isAcross ? 1 : part)];
    const whole = {
      ...{ u: ahead[0] >= 0 ? across - wide : 0, v: ahead[1] >= 0 ? down - deep : 0 },
      ...{ wide, deep },
    };
    // On this floor, a cell isn't as wide as it's deep. So it's cut in pixels.
    const [cw, cd] = this.cell;
    const inPixels = {
      ...{ u: whole.u * cw, v: whole.v * cd },
      ...{ wide: wide * cw, deep: deep * cd },
    };
    // What is nearly nothing gets as much as one needs to see it.
    const sizeOf = ({ size }: Takes): number => Math.max(LEAST ** 2, this.covers(size)) / COVERS;
    const piecesIn = (order: readonly Takes[]): readonly Piece[] =>
      tilesOf(order.map(sizeOf), inPixels, ahead);
    // Whoever has seen it before knows it by its order. So that stays, as long as no piece gets too long by it.
    const last = new Map(this.order.map((id, k) => [id, k]));
    const known = [...all].sort((one, other) => nthIn(last, one, all) - nthIn(last, other, all));
    const pieces = piecesIn(known);
    const isGood = last.size > 0 && longestOf(pieces) <= LONG_PIECE;
    const [order, found] = isGood ? [known, pieces] : [all, piecesIn(all)];
    for (const [k, { id }] of order.entries()) {
      const { u, v, wide: w, deep: d } = found[k] as Piece;
      this.places.set(id, { u: u / cw, v: v / cd, wide: w / cw, deep: d / cd });
    }
    this.order = order.map(({ id }) => id);
  }

  /** Gives something its place, or leaves it where it is. Says whether there was room. */
  private keep({ id, size }: Takes): boolean {
    const [[cw, cd], covers] = [this.cell, this.covers(size)];
    const needs = covers / COVERS / (cw * cd);
    const cells = Math.max(1, Math.ceil(needs / ROUND));
    const last = this.places.get(id);
    if (last) {
      const has = last.wide * last.deep;
      const most = has * cw * cd * MOST * (this.tight < 1 ? CRAMPED : 1);
      if (covers <= most && cells >= Math.floor(has * LESS)) {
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
  private beside(last: Piece, cells: number, id: Id): Piece | undefined {
    const [u, v] = [last.u + last.wide / 2, last.v + last.deep / 2];
    return this.best(this.shapeFor(cells), id, (place) =>
      meets(place, last)
        ? -Math.hypot(place.u + place.wide / 2 - u, place.v + place.deep / 2 - v)
        : undefined,
    );
  }
  private furthest(cells: number, id: Id): Piece | undefined {
    const [[cw, cd], [dx, dz]] = [this.cell, this.ahead];
    return this.best(
      this.shapeFor(cells),
      id,
      ({ u, v, wide, deep }) => (u + wide / 2) * cw * dx + (v + deep / 2) * cd * dz,
    );
  }
  /** The free place of this shape that is worth most. */
  private best(
    shape: Shape | undefined,
    id: Id,
    worth: (place: Piece) => number | undefined,
  ): Piece | undefined {
    if (!shape) {
      return undefined;
    }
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
    others: readonly (readonly [Id, Piece])[],
    worth: (place: Piece) => number | undefined,
  ): Piece | undefined {
    let [found, most]: [Piece | undefined, number] = [undefined, Number.NEGATIVE_INFINITY];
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
  /** As square as it goes, with few cells to spare. Nothing, when the floor hasn't that many. */
  private shapeFor(cells: number): Shape | undefined {
    const [cw, cd] = this.cell;
    let [best, least]: [Shape | undefined, number] = [undefined, Number.POSITIVE_INFINITY];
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
/**
 * So much of its size everything has. That's all of it, as long as there's room for it. With more than that, all of it gets smaller,
 * and still covers more and more of the floor.
 */
function tightFor({ wide, deep, holds, each }: Floor, things: readonly Takes[]): number {
  const taken = things.reduce((sum, { size }) => sum + size, 0);
  if (taken <= holds) {
    return 1;
  }
  const own = holds * each;
  const most = Math.max(CLOSE * wide * deep, own * 1.02);
  const covers = most - (most - own) * (holds / taken);
  return Math.min(1, covers / (taken * each));
}
/** Where something was in the last order. What wasn't there comes after whatever is as large as it is. */
function nthIn(last: ReadonlyMap<Id, number>, { id, size }: Takes, all: readonly Takes[]): number {
  const own = last.get(id);
  if (own !== undefined) {
    return own;
  }
  const larger = all.filter((one) => one.size >= size).map((one) => last.get(one.id) ?? -1);
  return Math.max(-1, ...larger) + 0.5;
}
