// The numbers behind a chart: which line one sees for a row of values. It flows, so that one sees the shape and not the noise,
// and it's still true: every peak keeps nine tenths of its height at least. The closer one looks, the less it does that, and from
// close up it goes through every value. No picture is needed for any of this.

/** One value for each step of time. Where nobody has measured, there is none. */
export type Series = readonly (number | null)[];
/** Which part of the time one sees, counted in steps from the first value. */
export type Window = readonly [from: number, to: number];

/** So far to both sides the values around a moment count, as a part of what one sees. */
const FLOWS = 0.0125;
/** On a small chart, that's at least so many of its points, but never more than such a part of it. */
const [NARROW, MOST_FLOWS] = [3, 0.06];
/** So many steps are the least for that. With less, only the line through every value is left. */
const LEAST = 0.6;
/** So much of its height a peak keeps. */
const KEEPS = 0.9;

const valueAt = (of: Series, k: number): number | null => of[k] ?? null;
/** The last step at which anybody has measured something. */
export const lastOf = (all: readonly Series[]): number =>
  Math.max(0, ...all.map((of) => of.length - 1));
/** What was measured at this moment, or right beside it. */
export const exactAt = (of: Series, at: number): number | null => valueAt(of, Math.round(at));

// --- one point of a line

/** On a line that goes through every value without a corner, and that never is higher or lower than the values around it. */
function through(of: Series, at: number): number {
  const k = Math.floor(at);
  const near = valueAt(of, Math.round(at)) ?? 0;
  const [a, b, c, d] = [k - 1, k, k + 1, k + 2].map((n) =>
    valueAt(of, n),
  ) as readonly Series[number][];
  const [from, to] = [b ?? near, c ?? near];
  /** How steep it is at a value: not at all on top of a peak, and nowhere steeper than on both sides of it. */
  const steep = (one: number, other: number): number =>
    one * other <= 0 ? 0 : (2 * one * other) / (one + other);
  const rise = to - from;
  const [first, last] = [steep(from - (a ?? from), rise), steep(rise, (d ?? to) - to)];
  const t = at - k;
  return from + t * (first + t * (3 * rise - 2 * first - last + t * (first + last - 2 * rise)));
}
/**
 * How much each value around a moment counts: the nearest most, and none that is further away than three times as far as the line
 * flows. Most moments of a line have the same ones, because they stand the same way between two steps.
 */
interface Weights {
  /** From how many steps before the nearest value they go, to as many after it. */
  readonly reach: number;
  /** For each of them: how much it counts, that by how far away it is, and that by the square of it. */
  readonly parts: Float64Array;
  /** All of them added up, with each power of how far away they are. */
  readonly sums: Sums;
}
type Sums = [s0: number, s1: number, s2: number, s3: number, s4: number];
function weightsFor(beside: number, soft: number): Weights {
  const reach = Math.ceil(soft * 3);
  const parts = new Float64Array((2 * reach + 1) * 3);
  const sums: Sums = [0, 0, 0, 0, 0];
  for (let k = 0; k <= 2 * reach; k++) {
    const u = (k - reach + beside) / soft;
    const w = Math.exp((-u * u) / 2);
    const [once, twice] = [w * u, w * u * u];
    parts.set([w, once, twice], k * 3);
    sums[0] += w;
    sums[1] += once;
    sums[2] += twice;
    sums[3] += twice * u;
    sums[4] += twice * u * u;
  }
  return { reach, parts, sums };
}
/** The last ones, by how far beside a step their moments are. */
let [known, knownFor] = [new Map<number, Weights>(), 0];
function weightsAt(beside: number, soft: number): Weights {
  if (knownFor !== soft || known.size > 64) {
    [known, knownFor] = [new Map(), soft];
  }
  const own = known.get(beside) ?? weightsFor(beside, soft);
  known.set(beside, own);
  return own;
}
/**
 * On the parabola that fits best to the values around this moment, of which the nearest count most. A mean would cut off every
 * peak. This takes away the noise, and leaves a peak nearly as high as it was. `soft` says in steps how far around that is.
 */
function around(of: Series, at: number, soft: number): number {
  const near = Math.round(at);
  const { reach, parts, sums } = weightsAt(near - at, soft);
  let [s0, s1, s2, s3, s4] = sums;
  let [t0, t1, t2, p] = [0, 0, 0, 0];
  const all = valuesOf(of);
  // This runs a hundred thousand times for each picture in which the time goes by. So it's as plain as it can be.
  for (let k = near - reach; k <= near + reach; k++) {
    const w = parts[p] as number;
    const once = parts[p + 1] as number;
    const twice = parts[p + 2] as number;
    const value = k >= 0 && k < all.length ? (all[k] as number) : Number.NaN;
    p += 3;
    if (Number.isNaN(value)) {
      // Nobody has measured there, so it counts for nothing.
      const u = (k - at) / soft;
      s0 -= w;
      s1 -= once;
      s2 -= twice;
      s3 -= twice * u;
      s4 -= twice * u * u;
    } else {
      t0 += w * value;
      t1 += once * value;
      t2 += twice * value;
    }
  }
  const [a, b, c] = [s2 * s4 - s3 * s3, s1 * s4 - s2 * s3, s1 * s3 - s2 * s2];
  const whole = s0 * a - s1 * b + s2 * c;
  // At an edge there's little to lean on. So there it's the mean.
  return whole > 0.05 * s0 ** 3 ? (t0 * a - t1 * b + t2 * c) / whole : t0 / s0;
}
/** The same numbers in one piece, where a gap is no number. */
const PLAIN = new WeakMap<Series, Float64Array>();
function valuesOf(of: Series): Float64Array {
  const last = PLAIN.get(of);
  if (last) {
    return last;
  }
  const own = new Float64Array(of.length);
  for (let k = 0; k < own.length; k++) {
    own[k] = of[k] ?? Number.NaN;
  }
  PLAIN.set(of, own);
  return own;
}
/** One point of a line that flows. Nothing comes back where nobody has measured. */
export function flowAt(of: Series, at: number, soft: number): number | null {
  if (valueAt(of, Math.round(at)) === null) {
    return null;
  }
  // From here on, it's more and more the line through every value.
  const own = Math.min(1, Math.max(0, (1.6 - soft) / 0.9));
  const flows = own < 1 ? around(of, at, soft) * (1 - own) : 0;
  return Math.max(0, flows + (own > 0 ? through(of, at) * own : 0));
}

// --- how much it flows

/** So many peaks of a line are looked at. The highest come first. */
const PEAKS = 16;
/** The places of all peaks that somebody would miss, in what one sees of a line. */
function peaksOf(of: Series, [from, to]: Window, reach: number): readonly number[] {
  const [first, last] = [Math.max(0, Math.ceil(from)), Math.min(of.length - 1, Math.floor(to))];
  const all: number[] = [];
  let most = 0;
  for (let k = first; k <= last; k++) {
    const value = of[k] ?? 0;
    most = Math.max(most, value);
    let isTop = value > 0;
    for (let n = 1; isTop && n <= reach; n++) {
      isTop = (of[k - n] ?? 0) < value && (of[k + n] ?? 0) <= value;
    }
    if (isTop) {
      all.push(k);
    }
  }
  const high = (k: number): number => of[k] ?? 0;
  return all
    .filter((k) => high(k) > most * 0.35)
    .sort((one, other) => high(other) - high(one))
    .slice(0, PEAKS);
}
/** Whether a peak is still nine tenths as high. Its line can be highest a bit beside it. */
function keeps(of: Series, peak: number, soft: number): boolean {
  const wanted = (of[peak] ?? 0) * KEEPS;
  return [0, 0.5, -0.5, 1, -1, 1.5, -1.5].some(
    (by) => (flowAt(of, peak + by * soft, soft) ?? 0) >= wanted,
  );
}
/**
 * How far around each moment the values count, in steps. It's the same for all lines of a chart, and as far as it can be: the
 * first peak that would lose more than a tenth of its height ends it.
 */
export function softOf(all: readonly Series[], window: Window, flows = FLOWS): number {
  const most = Math.max(LEAST, flows * (window[1] - window[0]));
  const peaks = all.map((of) => peaksOf(of, window, Math.ceil(most)));
  const isFine = (soft: number): boolean =>
    all.every((of, n) => (peaks[n] ?? []).every((peak) => keeps(of, peak, soft)));
  if (most <= LEAST || isFine(most)) {
    return most;
  }
  let [low, high] = [LEAST, most];
  for (let round = 0; round < 6; round++) {
    const middle = (low + high) / 2;
    if (isFine(middle)) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return low;
}

// --- all points of all lines

/**
 * The moments at which lines have their points: at most so many, and all lines the same ones. They stand where the time does, and
 * not where the window ends. So nothing trembles while somebody pulls the time along.
 */
export function momentsIn([from, to]: Window, most: number): readonly number[] {
  const step = 2 ** Math.ceil(Math.log2(Math.max(1e-6, (to - from) / most)));
  const all = [from];
  for (let k = Math.floor(from / step) + 1; k * step < to; k++) {
    // One right beside an end would only be a very short piece.
    if (k * step - from > step * 0.02 && to - k * step > step * 0.02) {
      all.push(k * step);
    }
  }
  return to > from ? [...all, to] : all;
}
export interface Lines {
  readonly window: Window;
  readonly moments: readonly number[];
  readonly soft: number;
  /** One line for each series, with a point for each moment. */
  readonly rows: readonly Series[];
}
/**
 * All lines of a chart, for what one sees of the time. `most` is how many points each of them has at most. When there's only room
 * for a few of them, the lines flow more.
 */
export function linesOf(all: readonly Series[], window: Window, most: number): Lines {
  const flows = Math.max(FLOWS, Math.min(MOST_FLOWS, NARROW / most));
  const [moments, soft] = [momentsIn(window, most), softOf(all, window, flows)];
  const rows = all.map((of) => moments.map((at) => flowAt(of, at, soft)));
  return { window, moments, soft, rows };
}
/** Up to where the first few of them reach together. Where one has a gap, nobody knows what they add up to. */
export function sumAt(rows: readonly Series[], k: number, count = rows.length): number | null {
  let sum = 0;
  for (let n = 0; n < count; n++) {
    const value = valueAt(rows[n] ?? [], k);
    if (value === null) {
      return null;
    }
    sum += value;
  }
  return sum;
}
/** What is usual, for some of the moments of a line. */
export interface Usual {
  readonly moments: readonly number[];
  /** From the lowest to the highest value of all days. */
  readonly band: readonly (readonly [low: number, high: number] | undefined)[];
}
/** It's only a rough idea. So a few points are enough, and it flows more than a line. */
const [ROUGH, CALMER] = [4, 2];
export function usualOf(
  days: readonly Series[],
  { moments, soft }: Pick<Lines, "moments" | "soft">,
): Usual {
  const some = moments.filter((_, k) => k % ROUGH === 0 || k === moments.length - 1);
  const band = some.map((at): Usual["band"][number] => {
    const all = days.flatMap((of) => flowAt(of, at, soft * CALMER) ?? []);
    return all.length > 0 ? [Math.min(...all), Math.max(...all)] : undefined;
  });
  return { moments: some, band };
}
