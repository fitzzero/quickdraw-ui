// The rows of a list. A row belongs to its item, by the item's id, for as long as that is in the list.
// So it keeps its elements, its focus and its shapes when it moves. And it runs again only when its
// item is another one, or what all rows share.
//
// A long list has only the rows around those that one sees. There, all are equally high. So a row stands
// at its number times that, and nobody needs the others for it.
import type { Item, Rows } from "#draw/needs";
import { Around, FIRST, isLong } from "#engine/around";
import { newPart, type Part } from "#engine/given";
import type { Cells } from "#engine/page";

type Id = string | number;
const idOf = (item: Item): Id => (typeof item === "object" ? item.id : item);
const NOTHING: Rows<unknown> = { items: undefined, row: () => undefined, shared: undefined };
const NOBODY: ReadonlySet<Part> = new Set();

export class List {
  /** The boxes of one row. */
  readonly cells: Cells;
  /** From the top of one row to the top of the next, or 0 when nobody knows that before they're there. */
  readonly pitch: number;
  /** The rows that exist, in their order. It stays the same array for as long as nothing in that changes. */
  rows: readonly Part[] = [];
  /** How many rows there would be with all that don't exist. */
  count = 0;
  /** Rows that went elsewhere in the list with the last items. All others still follow each other as before. */
  went = NOBODY;
  /** Some are still missing around what one sees. They come a few at a time, while nothing else happens. */
  isWaiting = false;
  /** The rows that one sees, as `see` was told. */
  seen: readonly Part[] = [];
  private given = NOTHING;
  private there = new Map<number, Part>();
  private readonly items = new WeakMap<Part, Item>();
  constructor(cells: Cells, pitch = 0) {
    this.cells = cells;
    this.pitch = pitch;
  }
  get isLong(): boolean {
    return isLong(this, this.count);
  }

  /** Takes what `each` gave. Says which rows have to run: new ones, and those that show something else. */
  give(given = NOTHING): readonly Part[] {
    const { given: before, rows, count } = this;
    const { items = [], shared } = given;
    const isShared = shared === before.shared;
    this.given = given;
    if (isShared && given.items === before.items) {
      return [];
    }
    const numbers = rows.map(({ number }) => number);
    const old = this.match(items, isShared);
    const { there } = this;
    for (const row of rows) {
      row.number = there.get(row.number) === row ? row.number : -1;
    }
    this.went = elsewhere(rows.filter(({ number }) => number >= 0));
    const isSame = count === items.length && there.size === rows.length;
    if (!isSame || rows.some(({ number }, at) => number !== numbers[at])) {
      this.rows = [...there.values()];
    }
    return old;
  }
  /** Gives each item its row from before, or a new one where one has to be. Says which have to run. */
  private match(items: readonly Item[], isShared: boolean): readonly Part[] {
    const known = new Map<Id, Part>();
    for (const row of this.rows) {
      known.set(idOf(this.items.get(row) as Item), row);
    }
    [this.count, this.there] = [items.length, new Map()];
    // A long list begins with its first rows. The others come once somebody knows what one sees.
    const least = this.isLong ? FIRST * Number(known.size === 0) : items.length;
    const old: Part[] = [];
    for (const [number, item] of items.entries()) {
      const id = idOf(item);
      const row = known.get(id) ?? (number < least ? newPart(this.cells) : undefined);
      // Of two items with the same id, only one can have the row from before.
      known.delete(id);
      if (row && (this.put(row, number, item) || !isShared)) {
        old.push(row);
      }
    }
    return old;
  }
  /**
   * In a long list: makes sure that all rows between two heights exist, and up to `more` others near them.
   * Those that are the farthest away go, unless `isHeld` says that somebody holds on to them. Gives back
   * the new ones, which have to run.
   */
  see(
    from: number,
    to: number,
    more = 0,
    isHeld = (_row: Part): boolean => false,
  ): readonly Part[] {
    const { count, pitch, there, rows, given } = this;
    const first = Math.min(count, Math.max(0, Math.floor(from / pitch)));
    const last = Math.min(count, Math.max(first, Math.ceil(to / pitch)));
    const around = new Around({ first, last, count }, there, rows, isHeld);
    const fresh: Part[] = [];
    const come = (number: number): Part => {
      const row = newPart(this.cells);
      this.put(row, number, given.items?.[number] as Item);
      fresh.push(row);
      return row;
    };
    const seen: Part[] = [];
    for (let number = first; number < last; number++) {
      seen.push(there.get(number) ?? come(number));
    }
    around.trim();
    let next = around.nearest();
    for (let left = more; left > 0 && next !== undefined; left--) {
      come(next);
      around.trim();
      next = around.nearest();
    }
    [this.seen, this.went, this.isWaiting] = [seen, NOBODY, next !== undefined];
    if (fresh.length > 0 || there.size !== rows.length) {
      this.rows = [...there.values()].sort((one, other) => one.number - other.number);
    }
    return fresh;
  }
  /** Says whether the row had another item before. */
  private put(row: Part, number: number, item: Item): boolean {
    row.number = number;
    if (this.isLong) {
      row.top = number * this.pitch;
    }
    this.there.set(number, row);
    const isOther = this.items.get(row) !== item;
    this.items.set(row, item);
    return isOther;
  }
  /**
   * What a row shows right now. A press takes its function from here, so it never gets an old one: the
   * row itself may have run long ago. `given` is what `each` would give by now.
   */
  valuesOf(row: Part, { row: show, shared } = this.given): unknown {
    return show(this.items.get(row) as never, shared as never);
  }
}

/**
 * Which of these rows went elsewhere. They stand here in their order from before, with their new numbers.
 * As many as possible stayed: those that still follow each other.
 */
function elsewhere(rows: readonly Part[]): ReadonlySet<Part> {
  const numberAt = (at = -1): number => rows[at]?.number ?? -1;
  if (rows.every(({ number }, at) => number > numberAt(at - 1))) {
    return NOBODY;
  }
  // For each length the best run so far, by where it ends. And for each row the one before it in its run.
  const ends: number[] = [];
  const links: (number | undefined)[] = [];
  for (const [at, { number }] of rows.entries()) {
    let length = ends.length;
    while (length > 0 && numberAt(ends[length - 1]) > number) {
      length--;
    }
    links.push(ends[length - 1]);
    ends[length] = at;
  }
  const went = new Set(rows);
  for (let at = ends.at(-1); at !== undefined; at = links[at]) {
    went.delete(rows[at] as Part);
  }
  return went;
}
