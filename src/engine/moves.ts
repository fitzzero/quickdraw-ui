// One of many goes to its new place, instead of standing there all of a sudden. When a list changes, each row that one
// sees begins where one saw it, and glides from there. One that comes fades in at its place, and one that goes fades out
// at its own, below all others.
//
// Each change gives a row one more leg to go, and all of them add up. So a list can change again while its rows are still
// on their way, and none of them jumps or stops for that. What counts is the screen: a row that is still where one saw it
// goes nowhere, however many have come above it. And what counts of a row is what one reads there.
//
// All lists that stand in one box belong together. A message that one sends stands in a list of its own until a server has
// it, and then it goes over to all others. It has the same id there, so it's still the same row.
//
// This file has no clock and no elements. The player says what time it is, and takes the elements along.
import type { View } from "#engine/frame";
import { HERE, type Part } from "#engine/given";
import type { List } from "#engine/list";
import {
  type Before,
  hasStayed,
  isGone,
  type Left,
  NEW,
  NOTHING,
  numberIn,
  recognize,
  type Stands,
  type Stood,
  whoWent,
} from "#engine/same";
import { isIn, type Lists, listsBeside, type Place, type Sight, sightsIn } from "#engine/sights";
import { slipOf, type Thing, thingsIn } from "#engine/slip";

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
interface Trip extends Pick<Sight, "list" | "way" | "isInRow"> {
  legs: readonly Leg[];
  /** Where all of that ends, counted from its place. It's only somewhere else when nobody sees that place. */
  readonly end: number;
  /** A row lies over all that have a lower one. */
  readonly level: number;
  /** Which row it was in its box before that. */
  readonly number: number;
}
/** It's gone. It comes, or hasn't moved. It still comes, and makes room already. It only makes room. It went elsewhere. */
const [GONE, STILL, PALE, MOVES, WENT] = [-1, 0, 1, 2, 3];
/** Closer than this, in pixels of the page, a row is still where it was. Safari only scrolls by whole ones. */
const CLOSE = 1.5;
/** How far a row went along at once with something that isn't one, before it glides. When its list has jumped, it doesn't. */
interface Pushed extends Pick<Stood, "isSeen">, Pick<Sight, "way"> {
  readonly by: number;
  readonly hasJumped: boolean;
}
/** What all lists of a page share while they change. */
interface Shared {
  readonly stood: Stands;
  readonly pushed: Map<Part, Pushed>;
  /** Whether what is new in a list fades in there. */
  readonly isOpen: (list: List) => boolean;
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

export class Moves {
  private readonly lists: Lists;
  /** So many pixels of the screen one of the page has. */
  private readonly scale: number;
  private readonly trips = new Map<Part, Trip>();
  /** The time of the last picture. */
  private time = 0;
  constructor(lists: Lists, scale: number) {
    [this.lists, this.scale] = [lists, scale];
  }

  // --- a change

  /**
   * Keeps where one sees all rows right now. What comes back belongs after the change: it has the page laid out, and then
   * the rows glide from there. It gets nothing to call when nothing on the page can have moved.
   */
  remember(page: Part, view: View): (layOut?: () => void) => void {
    const before = [...sightsIn(this.lists, page, view)].flat().map((sight): Before => {
      const { list, way } = sight;
      const { rows, all: items } = list;
      const places = rows.map(({ left, top }) => (way === 1 ? top : left));
      return { ...sight, items, rows, places, numbers: rows.map(({ number }) => number) };
    });
    const things = this.thingsOf(before);
    // A long list lets go of a row that goes far away, unless somebody holds on to it.
    const seen = before.flatMap(({ list }) => (list.isLong ? list.seen : []));
    const held = seen.filter(({ glide }) => !glide);
    for (const row of held) {
      row.glide = HERE;
    }
    return (layOut) => {
      if (layOut) {
        // Whoever lays out the page writes the new places over these. The rows in others come first.
        const holders = new Set<Part>();
        const stood: Stands = new Map(
          [...before].reverse().map((was) => [was.list, this.stoodIn(was, holders, things)]),
        );
        const known = new Map(before.map((was) => [was.list, was]));
        const [pushed, done] = [new Map<Part, Pushed>(), new Set<List>()];
        layOut();
        for (const box of sightsIn(this.lists, page, view)) {
          const lists = listsBeside(this.lists, box[0] as Sight);
          const had = lists.flatMap((list) => known.get(list) ?? []);
          const isOpen = recognize(lists, had, stood, this.goOn);
          // When no row has stayed, it's another list altogether, such as the first real rows in the place of gray ones.
          const same = box.filter(({ list }) => isOpen(list) || hasStayed(list, stood));
          same.forEach(({ list }) => done.add(list));
          this.compare(same, had, { stood, pushed, isOpen });
        }
        // A row that fades out takes everything along that is still on its way in it.
        const goes = new Set([...this.trips.keys()].filter(isGone));
        for (const { list, part } of before) {
          if (goes.has(part)) {
            done.add(list);
            list.rows.forEach((row) => goes.add(row));
          }
        }
        this.drop(({ list }) => stood.has(list) && !done.has(list));
      }
      for (const row of held.filter((one) => !this.trips.has(one))) {
        row.glide = undefined;
      }
    };
  }
  /** What stands in all rows that one sees or that are on their way, and in the next ones. The change writes over that. */
  private thingsOf(before: readonly Before[]): ReadonlyMap<Part, readonly Thing[]> {
    const things = new Map(
      [...this.trips].map(([row, { way }]) => [row, thingsIn(row, way)] as const),
    );
    for (const was of before) {
      if (was.cell.wraps) {
        continue;
      }
      // They stand in their order. So nobody has to ask a thousand of them for the few that one sees.
      const { rows, way, from, to } = was;
      const [first, last] = [firstBeyond(was, from), firstBeyond(was, to)];
      for (const row of rows.slice(Math.max(0, first - 1), last + 2)) {
        things.set(row, thingsIn(row, way));
      }
    }
    return things;
  }
  /**
   * Where one saw the rows of a list, also those that are gone and can still be seen. `holders` are all that hold a row that
   * one saw, and `things` says what stood in them.
   */
  private stoodIn(
    was: Before,
    holders: Set<Part>,
    things: ReadonlyMap<Part, readonly Thing[]>,
  ): Map<Part, Stood> {
    const { list, placeOf, rows, numbers, places } = was;
    const gone = [...this.trips].filter(([, trip]) => trip.list === list && trip.level === GONE);
    const all = [...rows, ...gone.map(([row]) => row)];
    return new Map(
      all.map((row, k) => {
        const trip = this.trips.get(row);
        const nth = numbers[k];
        // One that is gone stood right before the one that has its number now.
        const number = nth === undefined ? (trip?.number ?? 0) - 0.5 : numberIn(was, nth);
        // A long list may have given it its new place already.
        const { at, long } = placeOf(row, places[k]);
        const left = trip ? this.leftOf(trip) : NOTHING;
        const much = (trip?.level === GONE ? 0 : 1) + left[1];
        const place = { at: at + (trip?.end ?? 0) + left[0], long };
        const isSeen = isIn(was, place) || holders.has(row);
        if (isSeen) {
          holders.add(was.part);
        }
        return [row, { ...place, number, much, left, isSeen, things: things.get(row) }];
      }),
    );
  }
  /** Another row has the place of this one from now on, and goes the rest of its way. */
  private readonly goOn = (row: Part, as: Part, list: List): void => {
    const trip = this.trips.get(row);
    if (trip) {
      this.trips.delete(row);
      this.trips.set(as, { ...trip, list });
    }
  };
  /**
   * Lets the rows of all these lists in a box glide from where one saw them to where they are now. `had` are the lists that had
   * rows there before. What has pushed them, and whether they have jumped, is the same for all of them.
   */
  private compare(
    box: readonly Sight[],
    had: readonly Before[],
    { stood, pushed, isOpen }: Shared,
  ): void {
    const [[first], [was]] = [box, had];
    if (!first || !was) {
      return;
    }
    const known = box.map((now) => knownIn(was, now, stood, this.scale));
    const [all, outside] = [known.flat(), pushed.get(first.part)];
    const by = pushIn(was, all, first, outside);
    const hasJumped = outside?.hasJumped === true || jumps(was, all, first, by);
    const went = whoWent(all);
    for (const [k, now] of box.entries()) {
      const own = { stood: stood.get(now.list) ?? new Map(), known: known[k] ?? [] };
      this.glide({ was, now, ...own, went, by, hasJumped, isOpen: isOpen(now.list) }, pushed);
    }
  }
  /**
   * The same for one of these lists. `pushed` gets an entry for each of its rows. A row without one is there at once, and so
   * is all that is in it.
   */
  private glide(change: Change, pushed: Map<Part, Pushed>): void {
    const { was, now, stood, by, hasJumped } = change;
    const { list, cell, way } = now;
    // Where code puts them, they're at once. And so are the columns of a table, or its rows wouldn't line up on the way. When these get
    // other widths, that goes for all that stands beside each other in them.
    const isAtOnce =
      cell.wraps === true ||
      cell.box.placed === true ||
      cell.column !== undefined ||
      (way === 0 && was.columns !== now.columns);
    const takes = isAtOnce ? 0 : (list.cells.cells[0]?.look.moves ?? 0);
    const trips = new Map<Part, Trip>();
    if (takes > 0) {
      for (const [row, { isSeen }] of stood) {
        pushed.set(row, { way, by, isSeen, hasJumped });
      }
      for (const goes of goings(change, this.scale)) {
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
  private tripOf(goes: Goes, now: Sight, takes: number): Trip | undefined {
    const { list, way, isInRow, placeOf } = now;
    const { row, before, to, level } = goes;
    const trip = this.trips.get(row);
    const legs = legsOf(goes, trip, takes, CLOSE * this.scale);
    const { level: last = level, number = 0 } = trip ?? {};
    return legs.length === 0
      ? undefined
      : {
          ...{ list, way, isInRow, legs, end: to - placeOf(row).at },
          level: level === GONE ? GONE : Math.max(level, last),
          number: last === GONE && trip ? number : before.number,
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
  /**
   * Somebody has scrolled. A row that was about to end just beyond the edge of what they saw can belong right there where
   * they look now, such as at the top. So it's at its place at once.
   */
  scroll(): void {
    this.drop(({ level, end }) => level !== GONE && end !== 0);
  }
  /** All of them are where they belong, right now. */
  end(): void {
    this.drop(() => true);
  }
  /** Whether any row is still on its way. */
  get isAny(): boolean {
    return this.trips.size > 0;
  }
  /** Whether any of them is in another row. It can reach out of that one, and also be in sight when that one isn't. */
  get isInRows(): boolean {
    return [...this.trips.values()].some(({ isInRow }) => isInRow);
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
    const own = new Map([...this.trips].filter(([, trip]) => trip.list === list));
    if (own.size === 0) {
      return rows;
    }
    // There can be a thousand of them, and they are in their order already. Only the few others have to find theirs.
    const others = [...own].sort(
      ([one, { level }], [other, { level: than }]) => level - than || one.number - other.number,
    );
    const at = (isOn: (level: number) => boolean): readonly Part[] =>
      others.filter(([, { level }]) => isOn(level)).map(([row]) => row);
    const still = rows.filter((row) => !own.has(row));
    return [
      ...at((level) => level < STILL),
      ...inPlace(
        still,
        at((level) => level === STILL),
      ),
      ...at((level) => level > STILL),
    ];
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
    row.glide = { x: way === 0 ? off : 0, y: way === 1 ? off : 0, much: seen, level };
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
/** Both of them by their numbers. They are in that order already. */
function inPlace(rows: readonly Part[], others: readonly Part[]): readonly Part[] {
  const all = [...rows];
  for (const row of others) {
    const next = all.findIndex(({ number }) => number > row.number);
    all.splice(next < 0 ? all.length : next, 0, row);
  }
  return all;
}
/** All that a row still has to go after a change. Closer than `close`, one that stood still is there already. */
function legsOf(
  { before, from, to, level }: Goes,
  trip: Trip | undefined,
  takes: number,
  close: number,
): readonly Leg[] {
  const [left, less] = before.left;
  const isLast = level === GONE;
  // One that comes back while it still goes, or the other way round. How much one sees of it turns at once, and only its
  // way there swings on.
  const isTurning = trip !== undefined && isLast !== (trip.level === GONE);
  const legs = trip?.legs ?? [];
  const kept = isTurning ? legs.map((one) => ({ ...one, much: 0 })) : legs;
  const much = before.much - (isLast ? 0 : 1) - (isTurning ? 0 : less);
  const by = from - to - left;
  // Nobody sees that a row was a pixel further. But one that is on its way doesn't even jump that far.
  const isNew = Math.abs(by) >= (trip ? 0.5 : close) || Math.abs(much) > 0.001;
  // It begins with the next picture.
  const all = isNew ? added(kept, { by, much, takes, start: undefined }) : kept;
  // There and back again is no way at all.
  return all.filter((leg) => Math.abs(leg.by) > 0.001 || Math.abs(leg.much) > 0.001);
}
/** Two changes between the same two pictures are one. */
function added(legs: readonly Leg[], leg: Leg): readonly Leg[] {
  const last = legs.at(-1);
  return last && last.start === leg.start && last.takes === leg.takes
    ? [...legs.slice(0, -1), { ...leg, by: last.by + leg.by, much: last.much + leg.much }]
    : [...legs, leg];
}

/** The number of the first row that ends beyond this place, or of the one after all of them. */
function firstBeyond({ rows, placeOf }: Before, edge: number): number {
  let [low, high] = [0, rows.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    const { at, long } = placeOf(rows[middle] as Part);
    [low, high] = at + long > edge ? [low, middle] : [middle + 1, high];
  }
  return low;
}
/** A row that was there before, and that one sees now or saw then. */
interface Known {
  readonly row: Part;
  readonly before: Stood;
  readonly place: Place;
  /** Which one it is in its box now. */
  readonly number: number;
  /** How much further into the row stands now what one saw in there, if anything of that is left. */
  readonly slip: number | undefined;
}
/** All of them in a list, in the order that they had before. */
function knownIn(was: Sight, now: Sight, stood: Stands, scale: number): readonly Known[] {
  const { list, way, placeOf } = now;
  const all = stood.get(list);
  return list.rows
    .flatMap((row): readonly Known[] => {
      const [before, place] = [all?.get(row), placeOf(row)];
      if (!before || !(before.isSeen || isIn(now, place))) {
        return [];
      }
      const { things = [], at } = before;
      const isSeen = (one: Thing): boolean =>
        isIn(was, { at: at + one.at * scale, long: one.long * scale });
      const slip = slipOf(things, row, way, isSeen);
      const number = numberIn(now, row.number);
      return [{ row, before, place, number, slip: slip && slip * scale }];
    })
    .sort((one, other) => one.before.number - other.before.number);
}
/**
 * Something that isn't a row can push the box around a list. Then its rows go along with that at once, and this is how far.
 * `outside` says that for the row that the list is in. That one can also have slipped, because its beginning was out of
 * sight. But when one saw anything of it, what is in it doesn't slip as well. A list that goes the other way than that row
 * has nothing to do with how far it went.
 */
function pushIn(was: Before, known: readonly Known[], now: Sight, outside?: Pushed): number {
  const farBy = (by: number): number =>
    known.reduce((all, one) => all + Math.abs(farOf(was, one, by)), 0);
  const isAlong = outside?.isSeen && outside.way === now.way;
  const slip = isAlong ? now.start - was.start - outside.by : 0;
  const push = now.home - was.home - slip;
  return farBy(push) < farBy(0) ? push : 0;
}

/**
 * Whether the list was scrolled further with the change than one sees at once, and its rows went along with that. After one's
 * own message, it goes to its end like that, and it can come from thousands of pixels away. Nobody can follow that, so
 * nothing flies by: all rows are there at once, and so is all that is in them.
 */
function jumps(was: Before, known: readonly Known[], now: Sight, by: number): boolean {
  const most = now.to - now.from;
  // Whoever was only just coming into sight can be anywhere.
  const seen = known.filter(({ before }) => before.isSeen);
  const all = seen.length > 0 ? seen : known;
  const far = all.filter((one) => Math.abs(farOf(was, one, by)) >= most);
  // When the page only holds its place, its rows are where they were. And one that was on its way can be anywhere.
  return Math.abs(now.scrolled - was.scrolled) >= most && far.length * 2 > all.length;
}

/** A list before a change and after it. */
interface Change {
  readonly was: Before;
  readonly stood: ReadonlyMap<Part, Stood>;
  readonly now: Sight;
  readonly known: readonly Known[];
  /** Those in its box that went elsewhere. All others only make room. */
  readonly went: ReadonlySet<Part>;
  /** So far, all of its rows went along at once with something else. */
  readonly by: number;
  /** All of them are there at once. Only what is new comes in. */
  readonly hasJumped: boolean;
  /** Whether that fades in, or it's there at once as well. */
  readonly isOpen: boolean;
}
/** Which way each row of a list has to go that one sees or saw. */
function* goings(change: Change, scale: number): Generator<Goes> {
  const { was, stood, now, went, by, hasJumped, isOpen } = change;
  const known = hasJumped ? [] : change.known;
  const { list, placeOf } = now;
  for (const row of isOpen ? list.rows.filter((one) => !stood.has(one)) : []) {
    const place = placeOf(row);
    if (isIn(now, place)) {
      const { at } = place;
      const before = { ...NEW, ...place };
      yield { row, before, from: at, to: at, level: STILL };
    }
  }
  const reach = list.cells.reach * scale;
  for (const one of known) {
    const { row, before, place, slip = 0 } = one;
    const isAway = went.has(row);
    // One can be longer now than it was, or shorter.
    const long = Math.max(before.long, place.long);
    const edges = [now.from - long - reach, now.to + reach] as const;
    const from = place.at + farOf(was, one, by);
    const way = leaves(was, before, now, place)
      ? { from: before.at - slip, to: goalOf(before) - slip }
      : isAway
        ? toEdges(from, place.at, edges)
        : inStep(from, place.at, edges, isIn(now, place));
    yield { row, before, ...way, level: isAway ? WENT : before.much < 1 ? PALE : MOVES };
  }
  for (const [row, before] of stood) {
    if (isGone(row) && before.much > 0 && before.isSeen) {
      // It goes on to where it was on its way to.
      const from = before.at + by;
      yield { row, before, from, to: from - before.left[0], level: GONE };
    }
  }
}
/**
 * How far a row was from its place, when everything around it went so far. What one reads there says so. When one saw nothing
 * in it that is still there, it's the beginning of the row. One that is cut off there and has another size now, such as a
 * group of others, may only have grown there. Then it goes as far as both of its ends do, as long as nobody sees its
 * beginning by that.
 */
function farOf({ from }: Sight, { before: { at, long }, place, slip }: Known, by: number): number {
  const start = at + by - place.at;
  if (slip !== undefined) {
    return start - slip;
  }
  const end = start + long - place.long;
  const both = start * end > 0 ? Math.sign(start) * Math.min(Math.abs(start), Math.abs(end)) : 0;
  const isOut = (one: number): boolean => one < from - 1;
  return isOut(at) && isOut(place.at + both) ? both : start;
}
/** Where a row was on its way to. */
const goalOf = ({ at, left }: Stood): number => at - left[0];
/** Whether it was leaving on this side already. Then it keeps its way, however much further its place is now. */
function leaves(was: Sight, before: Stood, now: Sight, place: Place): boolean {
  const goal = goalOf(before);
  const isOut = !isIn(was, { at: goal, long: before.long }) && !isIn(now, place);
  return isOut && goal < was.from === place.at < now.from;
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
