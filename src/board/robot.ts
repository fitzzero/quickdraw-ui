// For tests only: what a robot needs that draws on pages and carries boxes around. Its hand is a bit
// off, as every hand is.
import type { Box, Tree } from "#bones/tree";
import type { Pull } from "#board/reading";
import type { Point, Rect } from "#board/rect";

export interface Hand {
  /** About how many pixels it is off. */
  readonly off: number;
  readonly slack: number;
}
export const HANDS = {
  exact: { off: 0, slack: 10 },
  mouse: { off: 5, slack: 10 },
  finger: { off: 11, slack: 16 },
} as const satisfies Readonly<Record<string, Hand>>;

/** The same numbers for the same seed (mulberry32). */
export class Dice {
  private seed: number;
  constructor(seed: number) {
    this.seed = seed;
  }
  next(): number {
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    let mixed = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  }
  from(least: number, most: number): number {
    return least + (most - least) * this.next();
  }
  /** A whole number below this one. */
  below(most: number): number {
    return Math.floor(this.next() * most);
  }
  pick<T>(list: readonly T[]): T {
    return list[this.below(list.length)] as T;
  }
  shuffle<T>(list: readonly T[]): readonly T[] {
    const drawn = list.map((one) => [this.next(), one] as const);
    return drawn.sort(([a], [b]) => a - b).map(([, one]) => one);
  }
  /** Mostly less than this hand is off, and seldom more than twice as much. */
  miss({ off }: Hand): number {
    return (this.next() + this.next() + this.next() + this.next() - 2) * 1.73 * off;
  }
}

/** Pulls a box open here, as well as this hand can. */
export function pullOver({ x, y, wide, high }: Rect, hand: Hand, dice: Dice): Pull {
  const from: Point = [x + dice.miss(hand), y + dice.miss(hand)];
  const [across, down] = [wide + dice.miss(hand), high + dice.miss(hand)];
  const to: Point = [from[0] + Math.max(10, across), from[1] + Math.max(10, down)];
  return { from, to, slack: hand.slack };
}

export const treeOf = (page: Box): Tree => ({ boxes: [page], arrows: [] });
/** Which boxes are in which, and how they follow each other. For one alone, that doesn't matter. */
export function shapeOf({ name, row, inside = [] }: Box): string {
  const way = inside.length < 2 ? "" : row ? "-" : "|";
  return `${name}${way}(${inside.map(shapeOf).join()})`;
}

/** What came out instead, or nothing when it was right. */
export type Miss = string | undefined;
/** How many of a hundred were right. */
export const right = (all: readonly Miss[]): number =>
  (all.filter((one) => one === undefined).length / all.length) * 100;
