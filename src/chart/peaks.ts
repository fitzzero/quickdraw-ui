// What stands out of a row of values: a peak among lower ones, and a valley among higher ones. A line may flow over noise, but
// never over these. Each is measured against what is around it and not against the highest of all, or one spike would hide all
// others.
import { type Series, valuesOf } from "#chart/series";

export interface Peak {
  /** At which step it stands. Where several in a row are the same, that's the one in their middle. */
  readonly at: number;
  readonly value: number;
  readonly isValley: boolean;
  /** So far one has to go down from there before something is higher. From a valley, one goes up. */
  readonly falls: number;
  /** So far the values around it go up and down there anyway, from one to the next. */
  readonly noise: number;
  /** Nothing in the whole row is higher, or lower. */
  readonly isMost: boolean;
}
/** What falls less than so many times as far as the noise around it is noise itself. */
export const NOISE = 5;
/** So many values say how much of that there is. */
const AROUND = 64;

/** The steps at which a row turns around, and its ends. Between them it only goes up, or only down. -1 is a gap. */
function turnsOf(values: Float64Array): Int32Array {
  const turns = new Int32Array(2 * values.length + 2);
  let [count, start, last, before] = [0, 0, 0, Number.NaN];
  for (let k = 0; k <= values.length; k++) {
    const value = k < values.length ? (values[k] as number) : Number.NaN;
    if (value === before) {
      continue;
    }
    const isGap = Number.isNaN(value);
    if (k > start) {
      // From `start` to here, all were the same. That's a turn, unless it goes on in the same way.
      const way = isGap ? 0 : value > before ? 1 : -1;
      if (last === 0 || way !== last) {
        turns[count++] = (start + k - 1) >> 1;
      }
      last = way;
    }
    if (isGap) {
      turns[count++] = -1;
      last = 0;
    }
    start = isGap ? k + 1 : k;
    before = value;
  }
  return turns.subarray(0, count);
}
/**
 * How low it gets on one side of each turn, before something is higher there. When nothing is, `isEnd` says so. This runs four
 * times for each new row, and a row can have a hundred thousand values. So it's as plain as it can be.
 */
function lowsOn(heights: Float64Array, isBack: boolean, isEnd: Uint8Array): Float64Array {
  const count = heights.length;
  const found = new Float64Array(count);
  // Only those that are higher than all after them can still be higher than the next one. So only these are kept.
  const [tops, lows] = [new Float64Array(count), new Float64Array(count)];
  let kept = 0;
  for (let n = 0; n < count; n++) {
    const k = isBack ? count - 1 - n : n;
    const height = heights[k] as number;
    if (Number.isNaN(height)) {
      // Nobody knows what was in a gap. So it's an end, like those of the whole row.
      kept = 0;
      continue;
    }
    let low = height;
    while (kept > 0 && (tops[kept - 1] as number) <= height) {
      kept--;
      low = Math.min(low, lows[kept] as number);
    }
    isEnd[k] = kept === 0 ? 1 : 0;
    found[k] = low;
    tops[kept] = height;
    lows[kept] = low;
    kept++;
  }
  return found;
}
/**
 * How far each turn falls. From there one goes down on both sides, until something is higher. Of the lowest places on both ways,
 * the higher one counts. When nothing is higher on one side, it's the other one, and when that's so on both, the lower one.
 */
function fallsOf(heights: Float64Array): Float64Array {
  const [isFirst, isLast] = [new Uint8Array(heights.length), new Uint8Array(heights.length)];
  const [left, right] = [lowsOn(heights, false, isFirst), lowsOn(heights, true, isLast)];
  for (let k = 0; k < heights.length; k++) {
    const [one, other] = [left[k] as number, right[k] as number];
    const both = isFirst[k] === 1 ? Math.min(one, other) : Math.max(one, other);
    const low = isFirst[k] === isLast[k] ? both : isFirst[k] === 1 ? other : one;
    left[k] = (heights[k] as number) - low;
  }
  return left;
}
/** For each piece of a row: how far a value usually is from the middle between its neighbors. A slope alone is no noise. */
function noiseOf(values: Float64Array): Float64Array {
  const noise = new Float64Array(Math.max(1, Math.round(values.length / AROUND)));
  const all = new Float64Array(2 * AROUND);
  for (let n = 0; n < noise.length; n++) {
    const to = n === noise.length - 1 ? values.length - 1 : (n + 1) * AROUND;
    let count = 0;
    for (let k = Math.max(1, n * AROUND); k < to; k++) {
      const middle = ((values[k - 1] as number) + (values[k + 1] as number)) / 2;
      const off = Math.abs((values[k] as number) - middle);
      if (!Number.isNaN(off)) {
        all[count++] = off;
      }
    }
    noise[n] = all.subarray(0, count).sort()[(count - 1) >> 1] ?? 0;
  }
  return noise;
}

/**
 * All peaks and valleys of a row that aren't noise, those that fall furthest first, and always its highest value and its lowest
 * one. They only change with the row.
 */
const KNOWN = new WeakMap<Series, readonly Peak[]>();
export function peaksOf(of: Series): readonly Peak[] {
  const known = KNOWN.get(of);
  if (known) {
    return known;
  }
  const values = valuesOf(of);
  const [turns, noise] = [turnsOf(values), noiseOf(values)];
  const heights = new Float64Array(turns.length);
  for (let n = 0; n < turns.length; n++) {
    heights[n] = values[turns[n] as number] ?? Number.NaN;
  }
  const [up, down] = [fallsOf(heights), fallsOf(heights.map((height) => -height))];
  let [highest, lowest] = [0, 0];
  for (let n = 1; n < turns.length; n++) {
    highest = (heights[n] as number) > (heights[highest] as number) ? n : highest;
    lowest = (heights[n] as number) < (heights[lowest] as number) ? n : lowest;
  }
  const all: Peak[] = [];
  for (let n = 0; n < turns.length; n++) {
    const [at, high, deep] = [turns[n] as number, up[n] as number, down[n] as number];
    const falls = Math.max(high, deep);
    const own = noise[Math.min(noise.length - 1, Math.floor(at / AROUND))] ?? 0;
    const isMost = n === highest || n === lowest;
    if (falls > NOISE * own || (isMost && falls > 0)) {
      const value = heights[n] as number;
      all.push({ at, value, isValley: deep > high, falls, noise: own, isMost });
    }
  }
  all.sort((one, other) => other.falls - one.falls);
  KNOWN.set(of, all);
  return all;
}

/** So many values to each side are enough to know what is around a place. This is asked for hundreds of them in each picture. */
const SOME = 15;
const BESIDE = new Float64Array(2 * SOME + 1);
/**
 * What is around a place, up to so many steps to both sides. For a peak that's the lower quarter of it, and for a valley the
 * upper one. So what goes on and off all the time stands out both ways.
 */
export function levelBeside(of: Series, { at, value, isValley }: Peak, reach: number): number {
  const values = valuesOf(of);
  let count = 0;
  for (let n = -SOME; n <= SOME; n++) {
    const one = values[at + Math.round((n * reach) / SOME)] ?? Number.NaN;
    if (!Number.isNaN(one)) {
      BESIDE[count++] = one;
    }
  }
  const own = BESIDE.subarray(0, count).sort();
  return own[Math.round((count - 1) * (isValley ? 0.75 : 0.25))] ?? value;
}
