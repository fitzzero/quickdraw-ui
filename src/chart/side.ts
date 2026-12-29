// One chart, as it's drawn: its lines for what one sees of the time, a color for each lane, and how high everything stands.
import type { ChartOptions } from "#chart/given";
import { inksOf } from "#chart/inks";
import { type Lines, linesOf, sumAt, type Usual, usualOf } from "#chart/lines";
import type { Pose } from "#chart/pose";
import type { Series, Window } from "#chart/series";
import type { Color, Paper } from "#skin/skin";

export interface Side {
  readonly given: ChartOptions;
  /** Its lanes add up to something. Days don't. */
  readonly isSum: boolean;
  readonly lines: Lines;
  readonly inks: readonly Color[];
  /** From the lowest to the highest of the same hours on other days, for each moment. */
  readonly usual: Usual | undefined;
}
/** `points` is how many of them a line has at most. */
export function sideOf(given: ChartOptions, paper: Paper, window: Window, points: number): Side {
  const { lanes, usual = [], depth = "each", most } = given;
  const size = { points, most };
  const lines = linesOf(
    lanes.map(({ of }) => of),
    window,
    size,
  );
  return {
    ...{ given, lines, isSum: depth === "each", inks: inksOf(given, paper) },
    usual: usual.length > 0 ? usualOf(usual, lines, size) : undefined,
  };
}

/** What a lane stands on, and its line, for each moment. Both are in pixels. */
export interface Heights {
  readonly foot: readonly number[];
  readonly top: readonly (number | undefined)[];
}
export interface Laid {
  readonly lanes: readonly Heights[];
  /** Up to where all of them reach together. Without a sum, there's none. */
  readonly sum: readonly (number | undefined)[];
}
/** A line goes on so far above the most that there can be. */
const ABOVE = 1.1;
/** What is still on its way onto the others doesn't need to know yet what those are. */
const HALF = 0.5;
/** Its parts were one lane before. As long as they stand on each other, they reach exactly as high as that. */
export interface Like {
  readonly row: Series;
  readonly much: number;
}
/** How high everything stands, when the most that there can be is `high` pixels. */
export function layOf(
  { given: { most, lanes }, lines: { rows, moments }, isSum }: Side,
  { stacked }: Pick<Pose, "stacked">,
  high: number,
  like?: Like,
): Laid {
  const upTo = (value: number): number => (Math.min(ABOVE * most, value) / (most || 1)) * high;
  const all = lanes.map(() => ({ foot: [] as number[], top: [] as (number | undefined)[] }));
  const sum = moments.map((_, k) => {
    let under = 0;
    // Where a lane has a gap, nobody knows how high those above it stand.
    let isKnown = true;
    const parts = like ? partsLike(rows, k, like) : undefined;
    for (const [n, { foot, top }] of all.entries()) {
      const value = parts?.[n] ?? rows[n]?.[k] ?? null;
      const below = stacked > 0 ? under * stacked : 0;
      const isThere = value !== null && (isKnown || stacked < HALF);
      foot.push(upTo(below));
      top.push(isThere ? upTo(below + value) : undefined);
      under += value ?? 0;
      isKnown &&= value !== null;
    }
    const whole = isSum ? sumAt(rows, k) : null;
    return whole === null ? undefined : upTo(whole);
  });
  return { lanes: all, sum };
}
/** What each part has at a moment, so that all of them together are as much as the lane was. */
function partsLike(
  rows: readonly Series[],
  k: number,
  { row, much }: Like,
): readonly (number | null)[] | undefined {
  const [whole, own] = [row[k] ?? null, sumAt(rows, k)];
  if (whole === null || own === null || much === 0) {
    return undefined;
  }
  const by = own > 0 ? 1 + (whole / own - 1) * much : 1;
  const parts = rows.map((of) => (of[k] ?? 0) * by);
  // When they are nothing at all together, the last one has what is missing.
  return own > 0 ? parts : parts.map((part, n) => (n === rows.length - 1 ? whole * much : part));
}

/** The lines of a chart only change with its numbers, and with what one sees of the time. So the last few are kept. */
export class Sides {
  private all: readonly { readonly key: readonly unknown[]; readonly side: Side }[] = [];
  sideFor(given: ChartOptions, paper: Paper, window: Window, points: number): Side {
    const { from, step, lanes, usual, depth } = given;
    const steps = window.map((at) => (at - from) / step) as unknown as Window;
    const key = [lanes, usual, depth, given.most, paper, ...steps, points];
    const known = this.all.find((one) => one.key.every((part, k) => part === key[k]));
    const own = known ?? { key, side: sideOf(given, paper, steps, points) };
    this.all = [own, ...this.all.filter((one) => one !== own)].slice(0, 3);
    return own.side;
  }
}
