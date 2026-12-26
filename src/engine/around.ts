// Which rows of a long list have to exist. All those that one sees do. The others stand around them, the
// nearest first, and the farthest one goes when there are too many.
import type { Part } from "#engine/given";
import type { Cell } from "#engine/page";

/**
 * So many rows a long list has at a time. A list with no more than that has all of them, and a browser
 * finds every word in it.
 */
export const MOST = 200;
/** So many rows it has before anybody knows what one sees: more than any screen shows at once. */
export const FIRST = 24;
/** Whether a list has only some of its rows. For that, it has to know where each would stand. */
export const isLong = ({ pitch = 0 }: Pick<Cell, "pitch">, count: number): boolean =>
  pitch > 0 && count > MOST;
/** A row goes for a nearer one only when it's so much farther away. Or two of them would take turns. */
const SLACK = 16;

/** The rows that one sees: from the first number up to the last, which isn't one of them anymore. */
export interface Sight {
  readonly first: number;
  readonly last: number;
  /** How many rows there would be with all that don't exist. */
  readonly count: number;
}
export class Around {
  private readonly sight: Sight;
  /** The rows that exist, by their number. */
  private readonly there: Map<number, Part>;
  private readonly most: number;
  /** Somebody holds on to it, so it stays. */
  private readonly isHeld: (row: Part) => boolean;
  /** The same rows in their order. Those outside of these two stay, or they're gone already. */
  private readonly rows: readonly Part[];
  private low = 0;
  private high: number;
  /** Goes outwards from what one sees, once below and once above. */
  private step = 2;
  constructor(
    sight: Sight,
    there: Map<number, Part>,
    rows: readonly Part[],
    isHeld: (row: Part) => boolean,
  ) {
    this.sight = sight;
    this.there = there;
    this.rows = rows;
    this.isHeld = isHeld;
    this.high = rows.length - 1;
    this.most = Math.max(MOST, sight.last - sight.first);
  }

  private distanceOf({ number }: Part): number {
    const { first, last } = this.sight;
    return Math.max(first - number, number - last + 1);
  }
  /** The row that is the farthest away, of those that can go. */
  private farthest(): Part | undefined {
    const { rows } = this;
    while (this.low <= this.high) {
      const [above, below] = [rows[this.low] as Part, rows[this.high] as Part];
      const row = this.distanceOf(above) > this.distanceOf(below) ? above : below;
      if (row.number >= 0 && !this.isHeld(row)) {
        return this.distanceOf(row) > 0 ? row : undefined;
      }
      if (row === above) {
        this.low++;
      } else {
        this.high--;
      }
    }
    return undefined;
  }
  /** Lets go of those that are too many. */
  trim(): void {
    while (this.there.size > this.most) {
      const row = this.farthest();
      if (!row) {
        return;
      }
      this.there.delete(row.number);
      row.number = -1;
    }
  }
  /** The nearest row that is missing, if there's room for it. */
  nearest(): number | undefined {
    const { there, most } = this;
    const { first, last, count } = this.sight;
    for (; this.step < MOST * 2; this.step++) {
      const by = this.step >> 1;
      const number = this.step % 2 === 0 ? last - 1 + by : first - by;
      if (number >= 0 && number < count && !there.has(number)) {
        const row = there.size < most ? undefined : this.farthest();
        const isNearer = row !== undefined && this.distanceOf(row) > by + SLACK;
        return there.size < most || isNearer ? number : undefined;
      }
    }
    return undefined;
  }
}
