// The rows of a list. A row belongs to its item, by the item's id, for as long as that is in the list.
// So it keeps its elements, its focus and its shapes when it moves. And it runs again only when its
// item is another one, or what all rows share.
//
// A long list has only the rows around those that one sees. There, all are equally high. So a row stands
// at its number times that, and nobody needs the others for it.
import type { Each, Item } from "#draw/needs";
import { newPart, type Part, take } from "#engine/given";
import { type Cell, type Cells, isLifted } from "#engine/page";

/**
 * So many rows a long list has at a time. A list with no more than that has all of them, and a browser
 * finds every word in it.
 */
export const MOST = 200;
/**
 * Where somebody has larger letters, each row gets as high as its words, and nobody knows that before it's there. So a list has
 * more of them then. In a longer one, all rows are equally high again, or it would take seconds to open.
 */
const MANY = 1000;
const grow = (rows?: Cells): boolean => rows?.cells[0]?.grows === true;
/** Whether a list has only some of its rows. For that, it has to know where each would stand. */
export const isLong = ({ pitch = 0, rows }: Pick<Cell, "pitch" | "rows">, count: number): boolean =>
  pitch > 0 && count > (grow(rows) ? MANY : MOST);
/**
 * Whether the rows of a list that is even longer cut off what has no room in them, or it would lie on the next one. Where
 * something can open on top of a row, that would be cut off as well.
 */
export const cutsOff = (rows: Cells): boolean => grow(rows) && !rows.cells.some(isLifted);
/** A row goes for a nearer one only when it's so much farther away. Or two of them would take turns. */
const SLACK = 16;

export type Id = string | number;
/** In data from a server, an item can be `null`. That one has no id, and may cost its own row, but not the page. */
export const idOf = (item: Item | null): Id => (typeof item === "object" ? (item?.id as Id) : item);
/**
 * By this, a row and its boxes have other names than all other rows, also when it stands in a row itself. It goes by its item, so a
 * build and a page that runs have the same.
 */
export const keyIn = ({ key }: Pick<Part, "key">, id: Id | undefined): string =>
  `${key === "" ? "" : `${key}.`}${String(id).replaceAll(/[^\w-]|_/g, (mark) => `_${mark.charCodeAt(0)}_`)}`;
const NOTHING: Each<unknown> = { items: undefined, row: () => undefined, shared: undefined };

export class List {
  /** The boxes of one row. */
  cells: Cells;
  /** From the top of one row to the top of the next, as far as the drawing says it. */
  private step: number;
  /** The rows that exist, in their order. It stays the same array for as long as nothing in that changes. */
  rows: readonly Part[] = [];
  /** The same rows by their numbers. */
  there = new Map<number, Part>();
  /** How many rows there would be with all that don't exist. */
  count = 0;
  /** Rows that went elsewhere with the last items. All others still follow each other as before. */
  went: ReadonlySet<Part> = new Set();
  /** The last of the last items is a new one. */
  hasNewEnd = false;
  /** Some are still missing around what one sees. They come a few at a time, while nothing else happens. */
  isWaiting = false;
  /** The rows that one sees, as `see` was told. */
  seen: readonly Part[] = [];
  /** How many items stand beside each other in one line of a wrapping list. */
  across = 1;
  private given = NOTHING;
  /** The items that these have replaced. */
  private old: readonly Item[] = [];
  /** They came with the last change of the page, and with no earlier one. */
  private isFresh = false;
  private readonly items = new WeakMap<Part, Item>();
  constructor(cells: Cells, pitch = 0) {
    this.cells = cells;
    this.step = pitch;
  }
  get isLong(): boolean {
    return isLong({ pitch: this.step, rows: this.cells }, this.count);
  }
  /** The same, or 0 when nobody knows it before the rows are there. */
  get pitch(): number {
    return grow(this.cells) && !this.isLong ? 0 : this.step;
  }

  /** The same rows in another skin, where each may stand elsewhere. */
  wear(cells: Cells, pitch = 0): void {
    [this.cells, this.step] = [cells, pitch];
    for (const row of this.isLong ? this.rows : []) {
      row.top = Math.floor(row.number / this.across) * pitch;
    }
  }
  /** Tells a wrapping list how many items stand in one line now. */
  fit(across: number): boolean {
    const next = Math.max(1, across);
    if (next === this.across) {
      return false;
    }
    this.across = next;
    const { pitch } = this;
    for (const row of this.isLong ? this.rows : []) {
      row.top = Math.floor(row.number / next) * pitch;
    }
    return true;
  }

  /** All its items, also those whose rows don't exist. */
  get all(): readonly Item[] {
    return this.given.items ?? [];
  }
  /** The id of the item that a row shows. */
  idOf(row: Part): Id | undefined {
    const item = this.items.get(row);
    return item === undefined ? undefined : idOf(item);
  }
  /** The number of the item with this id, or -1. Its row needn't exist for that. */
  numberOf(id: Id): number {
    return this.all.findIndex((item) => idOf(item) === id);
  }
  /** Whether a row shows an item that came with the last ones. In a long list, a row also comes because one sees it now. */
  isNew(row: Part): boolean {
    const id = this.idOf(row);
    return !this.old.some((item) => idOf(item) === id);
  }
  /** Whether the last change of the page has taken the item with this id out of here. It can stand in another list now. */
  hasLost(id: Id): boolean {
    return this.isFresh && this.numberOf(id) < 0 && this.old.some((item) => idOf(item) === id);
  }

  /** The row with this number, or where that doesn't exist, another one that nobody ever sees. It only says the same. */
  rowAt(number: number): Part | undefined {
    const row = this.there.get(number);
    if (row || !(number in this.all)) {
      return row;
    }
    const { row: show, shared } = this.given;
    const unseen = newPart(this.cells);
    take(unseen, show(this.all[number] as never, shared as never));
    return unseen;
  }

  /** Takes what `each` gave. Says which rows have to run: new ones, and those that show something else. */
  give(given = NOTHING): readonly Part[] {
    const { given: before, rows, count } = this;
    const { items = [], shared } = given;
    const isShared = shared === before.shared;
    const last = items === before.items ? undefined : items.at(-1);
    this.hasNewEnd = last !== undefined && this.numberOf(idOf(last)) < 0;
    this.isFresh = given.items !== before.items;
    this.old = this.isFresh ? this.all : this.old;
    this.given = given;
    if (isShared && given.items === before.items) {
      return [];
    }
    const numbers = rows.map(({ number }) => number);
    const old = this.match(items, isShared);
    const { there } = this;
    for (const row of rows) {
      if (there.get(row.number) !== row) {
        row.number = -1;
      }
    }
    const isMoved = ({ number }: Part, at: number): boolean => number !== numbers[at];
    if (count !== items.length || there.size !== rows.length || rows.some(isMoved)) {
      this.rows = [...there.values()];
      this.went = elsewhere(rows.filter(({ number }) => number >= 0));
    }
    return old;
  }
  /** Gives each item its row from before, or a new one. Says which have to run. */
  private match(items: readonly Item[], isShared: boolean): readonly Part[] {
    const known = new Map<Id, Part>();
    for (const row of this.rows) {
      known.set(idOf(this.items.get(row) as Item), row);
    }
    [this.count, this.there] = [items.length, new Map()];
    const old: Part[] = [];
    for (const [number, item] of items.entries()) {
      const id = idOf(item);
      // In a long list, others come once somebody knows what one sees.
      const row = known.get(id) ?? (this.isLong ? undefined : newPart(this.cells));
      // Of two items with the same id, only one can have the row from before.
      known.delete(id);
      if (row && (this.put(row, number, item) || !isShared)) {
        old.push(row);
      }
    }
    return old;
  }
  /** Says whether the row had another item before. */
  private put(row: Part, number: number, item: Item): boolean {
    row.number = number;
    if (this.isLong) {
      row.top = Math.floor(number / this.across) * this.pitch;
    }
    this.there.set(number, row);
    const isOther = this.items.get(row) !== item;
    this.items.set(row, item);
    return isOther;
  }

  // --- a long list

  /** Makes sure that the rows with these numbers exist. Gives back the new ones, which have to run. */
  come(...numbers: readonly number[]): readonly Part[] {
    const { there, given } = this;
    const { items = [] } = given;
    const fresh: Part[] = [];
    for (const number of numbers) {
      if (number in items && !there.has(number)) {
        const row = newPart(this.cells);
        this.put(row, number, items[number] as Item);
        fresh.push(row);
      }
    }
    if (fresh.length > 0 || there.size !== this.rows.length) {
      this.rows = [...there.values()].sort((one, other) => one.number - other.number);
    }
    return fresh;
  }
  /**
   * The same for all rows between two heights, and for up to `more` others around them, the nearest first. For
   * that, those go that are the farthest away, unless `isHeld` says that somebody holds on to them.
   */
  see(from: number, to: number, more: number, isHeld: (row: Part) => boolean): readonly Part[] {
    const { count, pitch, across, there } = this;
    const first = Math.min(count, Math.max(0, Math.floor(from / pitch)) * across);
    const last = Math.min(count, Math.max(first, Math.ceil(to / pitch) * across));
    const farOf = ({ number }: Part): number => Math.max(first - number, number - last + 1);
    const spare = farthest(this.rows, farOf, isHeld);
    /** The one that goes next. */
    let goes: Part | undefined;
    const sight = Array.from({ length: last - first }, (_, at) => first + at);
    const news = sight.filter((number) => !there.has(number));
    /** Whether there aren't too many, and wouldn't be with so many others. */
    const hasRoom = (others = 0): boolean => there.size + news.length + others <= MOST;
    const trim = (): void => {
      while (!hasRoom() && (goes ??= spare.next().value)) {
        there.delete(goes.number);
        [goes.number, goes] = [-1, undefined];
      }
    };
    trim();
    let left = more;
    this.isWaiting = false;
    // Outwards from there, once below and once above.
    for (let step = 2; step < MOST * 2; step++) {
      const by = step >> 1;
      const number = step % 2 === 0 ? last - 1 + by : first - by;
      if (number < 0 || number >= count || there.has(number)) {
        continue;
      }
      if (!hasRoom(1) && !((goes ??= spare.next().value) && farOf(goes) > by + SLACK)) {
        break;
      }
      if (left-- <= 0) {
        this.isWaiting = true;
        break;
      }
      news.push(number);
      trim();
    }
    const fresh = this.come(...news);
    this.seen = sight.map((number) => there.get(number) as Part);
    return fresh;
  }

  /** The rows that one sees, and up to so many above and below them, as far as they exist. */
  around(more: number): readonly Part[] {
    const { seen, there } = this;
    const [first, last] = [seen[0]?.number ?? 0, seen.at(-1)?.number ?? -1];
    const find = (from: number): readonly Part[] =>
      Array.from({ length: more }, (_, at) => there.get(from + at)).filter(
        (row) => row !== undefined,
      );
    return more === 0 ? seen : [...find(first - more), ...seen, ...find(last + 1)];
  }

  /**
   * What a row shows right now. A press takes its function from here, so it never gets an old one: the
   * row itself may have run long ago. `given` is what `each` would give by now.
   */
  valuesOf(row: Part, { row: show, shared } = this.given): unknown {
    return show(this.items.get(row) as never, shared as never);
  }
}

/** The rows outside of what one sees, the farthest first. Those that somebody holds on to aren't among them. */
function* farthest(
  rows: readonly Part[],
  farOf: (row: Part) => number,
  isHeld: (row: Part) => boolean,
): Generator<Part, undefined> {
  let [low, high] = [0, rows.length - 1];
  while (low <= high) {
    const [above, below] = [rows[low] as Part, rows[high] as Part];
    const isAbove = farOf(above) > farOf(below);
    const row = isAbove ? above : below;
    [low, high] = isAbove ? [low + 1, high] : [low, high - 1];
    if (farOf(row) > 0 && !isHeld(row)) {
      yield row;
    }
  }
  return undefined;
}

/** Rows that follow each other, by the last of them. */
interface Run {
  readonly row: Part;
  readonly before: Run | undefined;
}
/**
 * Which of these rows went elsewhere. They stand here in their order from before, with their new numbers.
 * As many as possible stayed: those that still follow each other. When two change places, either could have. Then it's the
 * second one that stayed. For whoever asks from the end, with all numbers below zero, it's the first.
 */
export function elsewhere(
  rows: readonly Part[],
  numberOf = ({ number }: Part): number => number,
): ReadonlySet<Part> {
  // For each length the best run so far: the one that ends with the lowest number.
  const runs: Run[] = [];
  for (const row of rows) {
    let length = runs.length;
    while (length > 0 && numberOf((runs[length - 1] as Run).row) > numberOf(row)) {
      length--;
    }
    runs[length] = { row, before: runs[length - 1] };
  }
  const went = new Set(rows);
  for (let run = runs.at(-1); run; run = run.before) {
    went.delete(run.row);
  }
  return went;
}
