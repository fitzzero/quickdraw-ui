// One of many goes to its new place, instead of standing there all of a sudden. When a list changes, each row that one
// sees begins where one saw it, and glides from there. One that comes fades in at its place, and one that goes fades out
// at its own, below all others.
//
// Each change gives a row one more leg to go, and all of them add up. So a list can change again while its rows are still
// on their way, and none of them jumps or stops for that. What counts is the screen: a row that is still where one saw it
// goes nowhere, however many have come above it.
//
// This file has no clock and no elements. The player says what time it is, and takes the elements along.
import type { Way } from "#bones/place";
import type { Item } from "#draw/needs";
import type { View } from "#engine/frame";
import { HERE, type Part } from "#engine/given";
import { elsewhere, type Id, idOf, type List } from "#engine/list";
import { isIn, type Lists, type Place, type Sight, sightsIn } from "#engine/sights";

/** How far a row was from its end as this began, and how much more one saw of it than one will there. */
interface Leg {
  readonly by: number;
  readonly much: number;
  /** In milliseconds. */
  readonly takes: number;
  /** When it began. It's not known before the first picture of it. */
  start: number | undefined;
}
/** A row that is on its way. */
interface Trip {
  readonly list: List;
  readonly way: Way;
  legs: readonly Leg[];
  /** Where all of that ends, counted from its place. It's only somewhere else when nobody sees that place. */
  readonly end: number;
  /** A row lies over all that have a lower one. */
  readonly level: number;
}
/** It's gone. It comes, or hasn't moved. It makes room for others. It went elsewhere. */
const [GONE, STILL, MOVES, WENT] = [-1, 0, 1, 2];

/** A list before a change, with all that it had then. */
interface Before extends Sight {
  readonly items: readonly Item[];
  readonly rows: readonly Part[];
  readonly numbers: readonly number[];
}
/** What is left of all legs of a row. */
type Left = readonly [by: number, much: number];
const NOTHING: Left = [0, 0];
/** A row as one saw it: where, which one, and how much of it. */
interface Stood extends Place {
  readonly number: number;
  readonly much: number;
  readonly left: Left;
}
/** What a row has to do after a change. */
interface Goes {
  readonly row: Part;
  readonly before: Stood;
  readonly from: number;
  readonly to: number;
  readonly level: number;
}

/** Slow at both ends. */
const ease = (part: number): number => part * part * (3 - 2 * part);
const isGone = ({ number }: Part): boolean => number < 0;

export class Moves {
  private readonly lists: Lists;
  /** So many pixels of the screen one of the page has. */
  private readonly scale: number;
  private readonly trips = new Map<Part, Trip>();
  /** The time of the last picture. */
  private time = 0;
  /** When the rows begin that a change sends on their way. */
  private start: number | undefined;
  constructor(lists: Lists, scale: number) {
    [this.lists, this.scale] = [lists, scale];
  }

  // --- a change

  /**
   * Keeps where one sees all rows right now. What comes back belongs after the change: it has the page laid out, and then
   * the rows glide from there. It gets nothing to call when nothing on the page can have moved.
   */
  remember(page: Part, view: View): (layOut?: () => void) => void {
    const before = [...sightsIn(this.lists, page, view)].map((sight): Before => {
      const { rows, all: items } = sight.list;
      return { ...sight, items, rows, numbers: rows.map(({ number }) => number) };
    });
    // A long list lets go of a row that goes far away, unless somebody holds on to it.
    const seen = before.flatMap(({ list }) => (list.isLong ? list.seen : []));
    const held = seen.filter(({ glide }) => !glide);
    for (const row of held) {
      row.glide = HERE;
    }
    return (layOut) => {
      if (layOut) {
        // Whoever lays out the page writes the new places over these.
        const stood = new Map(before.map((was) => [was.list, this.stoodIn(was)]));
        // When others are on their way, one saw the last picture a moment ago. Or it can be long ago, and the next one counts.
        const legs = [...this.trips.values()].flatMap((trip) => trip.legs);
        this.start = legs.some(({ start }) => start !== undefined) ? this.time : undefined;
        layOut();
        for (const now of sightsIn(this.lists, page, view)) {
          const was = before.find(({ list }) => list === now.list);
          if (was) {
            this.compare(was, stood.get(now.list) ?? new Map(), now);
            stood.delete(now.list);
          }
        }
        this.drop(({ list }) => stood.has(list));
      }
      for (const row of held.filter((one) => !this.trips.has(one))) {
        row.glide = undefined;
      }
    };
  }
  /** Where one saw the rows of a list, also those that are gone and can still be seen. */
  private stoodIn({ list, placeOf, rows, numbers }: Before): Map<Part, Stood> {
    const gone = [...this.trips].filter(([, trip]) => trip.list === list && trip.level === GONE);
    const all = [...rows, ...gone.map(([row]) => row)];
    return new Map(
      all.map((row, k) => {
        const number = numbers[k] ?? -1;
        // Where all rows are equally high, the list may have given this one its new place already.
        const isKnown = number >= 0 && list.pitch > 0;
        const { at, long } = placeOf(row, isKnown ? number * list.pitch : undefined);
        const trip = this.trips.get(row);
        const left = trip ? this.leftOf(trip) : NOTHING;
        const much = (trip?.level === GONE ? 0 : 1) + left[1];
        return [row, { at: at + (trip?.end ?? 0) + left[0], long, number, much, left }];
      }),
    );
  }
  /** Adds the rows that are new here, but that one saw while they went, or whose items the list had already. */
  private complete(stood: Map<Part, Stood>, { items, placeOf }: Before, list: List): void {
    const { pitch } = list;
    const fresh = new Map<Id, Part>();
    for (const row of list.rows.filter((one) => !stood.has(one))) {
      fresh.set(list.idOf(row) as Id, row);
    }
    if (fresh.size === 0) {
      return;
    }
    for (const [row, before] of [...stood]) {
      const [again, trip] = [fresh.get(list.idOf(row) as Id), this.trips.get(row)];
      if (isGone(row) && again && trip) {
        stood.delete(row);
        stood.set(again, before);
        this.trips.delete(row);
        this.trips.set(again, trip);
      }
    }
    // In a long list, most items have no row. But everybody knows where each of them would be.
    for (const [number, item] of pitch > 0 ? items.entries() : []) {
      const row = fresh.get(idOf(item));
      if (row && !stood.has(row)) {
        stood.set(row, { ...placeOf(row, number * pitch), number, much: 1, left: NOTHING });
      }
    }
  }
  /** Lets the rows of a list glide from where one saw them to where they are now. */
  private compare(was: Before, stood: Map<Part, Stood>, now: Sight): void {
    const { list } = now;
    const takes = list.cells.cells[0]?.look.moves ?? 0;
    const trips = new Map<Part, Trip>();
    // When no row has stayed, it's another list altogether, such as the first real rows in the place of gray ones.
    if (takes > 0 && list.rows.some((row) => stood.has(row))) {
      this.complete(stood, was, list);
      for (const goes of goings(was, stood, now, this.scale)) {
        const trip = this.tripOf(goes, now, takes);
        if (trip) {
          trips.set(goes.row, trip);
        }
      }
    }
    this.drop((trip) => trip.list === list);
    for (const [row, trip] of trips) {
      this.put(row, trip);
    }
  }
  /** The way of a row from now on, if there is any. */
  private tripOf(goes: Goes, { list, way, placeOf }: Sight, takes: number): Trip | undefined {
    const { row, before, from, to, level } = goes;
    const [left, less] = before.left;
    const { legs, level: last = level } = this.trips.get(row) ?? {};
    const isLast = level === GONE;
    const much = before.much - (isLast ? 0 : 1) - less;
    const leg = { by: from - to - left, much, takes, start: this.start };
    // Nobody sees that a row was a pixel further. But one that is on its way doesn't even jump that far.
    const isNew = Math.abs(leg.by) > (legs ? 0.5 : this.scale) || Math.abs(leg.much) > 0.001;
    if (!legs && !isNew) {
      return undefined;
    }
    return {
      ...{ list, way, end: to - placeOf(row).at },
      legs: isNew ? added(legs ?? [], leg) : (legs ?? []),
      level: isLast ? GONE : Math.max(level, last),
    };
  }

  // --- on the way

  /** Another picture, a moment later. */
  step(time: number): void {
    // One between two frames of the screen can say that it's later than the next one is.
    this.time = Math.max(this.time, time);
    for (const [row, trip] of this.trips) {
      trip.legs = trip.legs.filter((leg) => (leg.start ??= this.time) + leg.takes > this.time);
      this.put(row, trip);
    }
    this.drop(({ legs }) => legs.length === 0);
  }
  /** All of them are where they belong, right now. */
  end(): void {
    this.drop(() => true);
  }
  /** Whether any row is still on its way. */
  get isAny(): boolean {
    return this.trips.size > 0;
  }
  /** Those of them that are still in their lists, and over which others they lie. */
  *all(): Generator<readonly [row: Part, level: number]> {
    for (const [row, { level }] of this.trips) {
      if (level !== GONE) {
        yield [row, level];
      }
    }
  }
  /**
   * The rows of a list as they lie over each other: those that are gone come first, and those that went elsewhere last.
   * `rows` are those that one sees at their places. Whatever is on its way comes along.
   */
  inOrder(list: List, rows: readonly Part[]): readonly Part[] {
    const own = [...this.trips].filter(([, trip]) => trip.list === list).map(([row]) => row);
    const levelOf = (row: Part): number => this.trips.get(row)?.level ?? STILL;
    return own.length === 0
      ? rows
      : [...new Set([...rows, ...own])].sort(
          (one, other) => levelOf(one) - levelOf(other) || one.number - other.number,
        );
  }

  private leftOf({ legs }: Trip): Left {
    let [by, much] = NOTHING;
    for (const leg of legs) {
      const { start = this.time, takes } = leg;
      const left = 1 - ease(Math.min(1, (this.time - start) / takes));
      [by, much] = [by + leg.by * left, much + leg.much * left];
    }
    return [by, much];
  }
  /** Says where one sees a row right now. */
  private put(row: Part, trip: Trip): void {
    const { way, end, level } = trip;
    const [by, much] = this.leftOf(trip);
    // A whole number of pixels of the screen. So its letters stay sharp, and nothing in it trembles.
    const off = Math.round(end + by) / this.scale;
    const seen = Math.min(1, Math.max(0, (level === GONE ? 0 : 1) + much));
    this.trips.set(row, trip);
    row.glide = { x: way === 0 ? off : 0, y: way === 1 ? off : 0, much: seen };
  }
  private drop(isOver: (trip: Trip) => boolean): void {
    for (const [row, trip] of this.trips) {
      if (isOver(trip)) {
        this.trips.delete(row);
        row.glide = undefined;
      }
    }
  }
}
/** Two changes between the same two pictures are one. */
function added(legs: readonly Leg[], leg: Leg): readonly Leg[] {
  const last = legs.at(-1);
  return last && last.start === leg.start && last.takes === leg.takes
    ? [...legs.slice(0, -1), { ...leg, by: last.by + leg.by, much: last.much + leg.much }]
    : [...legs, leg];
}

/** Which way each row of a list has to go that one sees or saw. */
function* goings(
  was: Before,
  stood: ReadonlyMap<Part, Stood>,
  now: Sight,
  scale: number,
): Generator<Goes> {
  const { list, placeOf } = now;
  const known: { readonly row: Part; readonly before: Stood; readonly place: Place }[] = [];
  for (const row of list.rows) {
    const [before, place] = [stood.get(row), placeOf(row)];
    const isSeen = isIn(now, place);
    if (before && (isSeen || isIn(was, before))) {
      known.push({ row, before, place });
    } else if (isSeen) {
      const { at } = place;
      yield {
        row,
        before: { ...place, number: 0, much: 0, left: NOTHING },
        from: at,
        to: at,
        level: STILL,
      };
    }
  }
  // Something else can push the box around a list. Then its rows go along with that at once.
  const farBy = (by: number): number =>
    known.reduce((all, { before, place }) => all + Math.abs(farOf(was, before, place, by)), 0);
  const jump = now.home - was.home;
  const by = farBy(jump) < farBy(0) ? jump : 0;

  known.sort((one, other) => one.before.number - other.before.number);
  const went = elsewhere(known.map(({ row }) => row));
  const reach = list.cells.reach * scale;
  for (const { row, before, place } of known) {
    const isAway = went.has(row);
    const edges = [now.from - before.long - reach, now.to + reach] as const;
    const from = place.at + farOf(was, before, place, by);
    const way = isAway
      ? toEdges(from, place.at, edges)
      : inStep(from, place.at, edges, isIn(now, place));
    yield { row, before, ...way, level: isAway ? WENT : MOVES };
  }
  for (const [row, before] of stood) {
    if (isGone(row) && before.much > 0 && isIn(was, before)) {
      // It goes on to where it was on its way to.
      const from = before.at + by;
      yield { row, before, from, to: from - before.left[0], level: GONE };
    }
  }
}
/**
 * How far a row was from its place, when everything around it went so far. One that is cut off at its beginning and has
 * another size now, such as a group of others, may only have grown there. Then it goes as far as both of its ends do.
 */
function farOf({ from }: Sight, { at, long }: Stood, place: Place, by: number): number {
  const start = at + by - place.at;
  const end = start + long - place.long;
  if (at >= from) {
    return start;
  }
  return start * end > 0 ? Math.sign(start) * Math.min(Math.abs(start), Math.abs(end)) : 0;
}
type Edges = readonly [low: number, high: number];
/** One that comes from far away, or goes there, begins or ends just beyond the edge of what one sees. */
const toEdges = (from: number, to: number, [low, high]: Edges): Pick<Goes, "from" | "to"> => {
  const [start, end] = [from, to].map((one) => Math.min(high, Math.max(low, one)));
  return { from: start ?? from, to: end ?? to };
};
/**
 * The others keep their distance from each other. So all of them go equally far, but no further than until nothing is left
 * of them, or before one saw anything.
 */
function inStep(
  from: number,
  to: number,
  [low, high]: Edges,
  endsInSight: boolean,
): Pick<Goes, "from" | "to"> {
  const far = Math.sign(from - to) * Math.min(high - low, Math.abs(from - to));
  return endsInSight ? { from: to + far, to } : { from, to: from - far };
}
