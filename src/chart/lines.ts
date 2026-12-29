// The numbers behind a chart: which line one sees for a row of values. It flows, so that one sees the shape and not the noise,
// and it's still true: whatever stands out of its surroundings is there, up as well as down. The closer one looks, the less it
// flows, and from close up it goes through every value. No picture is needed for any of this.
import { levelBeside, NOISE, type Peak, peaksOf } from "#chart/peaks";
import { exactAt, type Series, valueAt, valuesOf, type Window } from "#chart/series";

export type { Series, Window } from "#chart/series";

/** So far to both sides the values around a moment count, as a part of what one sees. */
const FLOWS = 0.0125;
/** On a small chart, that's at least so many of its points, but never more than such a part of it. */
const [NARROW, MOST_FLOWS] = [3, 0.06];
/** So many steps are the least for that. With less, only the line through every value is left. */
const LEAST = 0.6;

// --- one point of a line

/** On a line that goes through every value without a corner, and that never is higher or lower than the values around it. */
function through(values: Float64Array, at: number): number {
  const k = Math.floor(at);
  const near = values[Math.round(at)] ?? 0;
  const valueOr = (n: number, other: number): number => {
    const value = values[n] ?? Number.NaN;
    return Number.isNaN(value) ? other : value;
  };
  const [from, to] = [valueOr(k, near), valueOr(k + 1, near)];
  /** How steep it is at a value: not at all on top of a peak, and nowhere steeper than on both sides of it. */
  const steep = (one: number, other: number): number =>
    one * other <= 0 ? 0 : (2 * one * other) / (one + other);
  const rise = to - from;
  const first = steep(from - valueOr(k - 1, from), rise);
  const last = steep(rise, valueOr(k + 2, to) - to);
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
interface Sums {
  s0: number;
  s1: number;
  s2: number;
  s3: number;
  s4: number;
}
function weightsFor(beside: number, soft: number): Weights {
  const reach = Math.ceil(soft * 3);
  const parts = new Float64Array((2 * reach + 1) * 3);
  const sums: Sums = { s0: 0, s1: 0, s2: 0, s3: 0, s4: 0 };
  for (let k = 0; k <= 2 * reach; k++) {
    const u = (k - reach + beside) / soft;
    const w = Math.exp((-u * u) / 2);
    const [once, twice] = [w * u, w * u * u];
    parts.set([w, once, twice], k * 3);
    sums.s0 += w;
    sums.s1 += once;
    sums.s2 += twice;
    sums.s3 += twice * u;
    sums.s4 += twice * u * u;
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
function around(values: Float64Array, at: number, soft: number): number {
  const near = Math.round(at);
  const { reach, parts, sums } = weightsAt(near - at, soft);
  // This runs a hundred thousand times for each picture in which the time goes by. So it's as plain as it can be: with these in
  // brackets, such as `let [t0, t1] = [0, 0]`, it takes five times as long.
  let { s0, s1, s2, s3, s4 } = sums;
  let t0 = 0;
  let t1 = 0;
  let t2 = 0;
  let p = 0;
  for (let k = near - reach; k <= near + reach; k++) {
    const w = parts[p] as number;
    const once = parts[p + 1] as number;
    const twice = parts[p + 2] as number;
    const value = k >= 0 && k < values.length ? (values[k] as number) : Number.NaN;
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
/** One point of a line that flows. Nothing comes back where nobody has measured. */
export const flowAt = (of: Series, at: number, soft: number): number | null =>
  flowIn(valuesOf(of), at, soft);
function flowIn(values: Float64Array, at: number, soft: number): number | null {
  if (Number.isNaN(values[Math.round(at)] ?? Number.NaN)) {
    return null;
  }
  // From here on, it's more and more the line through every value.
  const own = Math.min(1, Math.max(0, (1.6 - soft) / 0.9));
  const flows = own < 1 ? around(values, at, soft) * (1 - own) : 0;
  return Math.max(0, flows + (own > 0 ? through(values, at) * own : 0));
}

// --- what it doesn't flow over

/** How one line flows: so many steps, and only over what is left when everything that stands out is taken away. */
export interface Flow {
  readonly soft: number;
  readonly rest: Float64Array;
}
/** The line at any moment. What stands out goes through each of its values, and all else flows as if that weren't there. */
export function lineAt(of: Series, at: number, { rest, soft }: Flow): number | null {
  const isOut = Number.isNaN(rest[Math.round(at)] ?? Number.NaN) && exactAt(of, at) !== null;
  return isOut ? Math.max(0, through(valuesOf(of), at)) : flowIn(rest, at, soft);
}

/** A line may lose so much of what stands out. That's less than a tenth, because what is around a place isn't one number. */
const LOSES = 0.07;
/** Nobody misses less than a tenth of a value, and nobody sees less than such a part of the scale. */
const [TENTH, SEEN] = [0.1, 0.01];
/** So many times as far as the noise around it. With more values on each point, more of them are far out by chance. */
const noiseFor = (values: number): number => NOISE + Math.log2(Math.max(1, values)) / 2;
/** Something that a line may not flow over. */
interface Out {
  /** Which row it's in. */
  readonly row: number;
  readonly peak: Peak;
  /** So far it stands out of what is around it. */
  readonly far: number;
}
/** What one has to see of these rows and what they would flow over, at most so many of all of them: the furthest ones. */
function outOf(
  all: readonly Series[],
  [from, to]: Window,
  { points, most }: Size,
  soft: number,
): readonly Out[] {
  const [times, reach] = [noiseFor((to - from) / points), 3 * soft];
  const found = all.flatMap((of, row) =>
    peaksOf(of)
      // What stands a bit beside the window counts as well: the line in it would flow over that.
      .filter(({ at, falls, noise, isMost }) => {
        const isNear = at >= from - reach && at <= to + reach;
        return isNear && falls >= SEEN * most && (isMost || falls >= times * noise);
      })
      .slice(0, 2 * Math.ceil(points))
      .flatMap((peak): readonly Out[] => {
        const level = levelBeside(of, peak, reach);
        const far = Math.abs(peak.value - level);
        const least = Math.max(TENTH * Math.max(peak.value, level), SEEN * most);
        const isOut = far >= least && (peak.isMost || far >= times * peak.noise * MIDDLE);
        return isOut && !keeps(of, peak, far, soft) ? [{ row, peak, far }] : [];
      }),
  );
  return found.sort((one, other) => other.far - one.far).slice(0, points);
}
/** From the noise around it, it stands so much less far away than from the far end of that. */
const MIDDLE = 0.75;
/** Whether the line comes near enough to a place although it flows. */
const keeps = (of: Series, { at, value }: Peak, far: number, soft: number): boolean =>
  Math.abs((flowAt(of, at, soft) ?? value) - value) <= far * LOSES;
/** A line that flows so far is calm. So between this many points of it, it's nearly straight. */
const CALM = 5;
/** How far each value is away from the line that flows over all of them. */
function awayFrom(values: Float64Array, soft: number): (k: number) => number {
  const step = Math.max(1, Math.floor(soft / CALM));
  const points = new Map<number, number>();
  const exact = (k: number): number => flowIn(values, k, soft) ?? Number.NaN;
  const pointAt = (k: number): number => {
    const own = points.get(k) ?? exact(k);
    points.set(k, own);
    return own;
  };
  return (k) => {
    const [value, from] = [values[k] ?? Number.NaN, Math.floor(k / step) * step];
    const flows = pointAt(from) + ((pointAt(from + step) - pointAt(from)) * (k - from)) / step;
    // Right beside a gap, one of the two isn't there.
    return value - (Number.isNaN(flows) ? exact(k) : flows);
  };
}
/** Whatever is beside a place and still so much of the way away from the line belongs to it. */
const FOOT = 0.3;
function restOf(of: Series, out: readonly Out[], soft: number): Float64Array {
  const values = valuesOf(of);
  if (out.length === 0) {
    return values;
  }
  const [rest, awayAt] = [values.slice(), awayFrom(values, soft)];
  for (const { at } of out.map(({ peak }) => peak)) {
    const least = awayAt(at) * FOOT;
    const isIn = (k: number): boolean => Math.abs(k - at) <= 3 * soft && awayAt(k) / least > 1;
    let [from, to] = [at, at];
    while (isIn(from - 1)) {
      from--;
    }
    while (isIn(to + 1)) {
      to++;
    }
    rest.fill(Number.NaN, from, to + 1);
  }
  return rest;
}

// --- all points of all lines

/** How large all of it is. */
export interface Size {
  /** So many points a line has at most, and as many again for whatever stands out. */
  readonly points: number;
  /** The most that there can be. */
  readonly most: number;
}
const stepIn = ([from, to]: Window, points: number): number =>
  2 ** Math.ceil(Math.log2(Math.max(1e-6, (to - from) / points)));
/**
 * The moments at which lines have their points: at most so many, and all lines the same ones. They stand where the time does, and
 * not where the window ends. So nothing trembles while somebody pulls the time along.
 */
export function momentsIn(window: Window, points: number): readonly number[] {
  const [[from, to], step] = [window, stepIn(window, points)];
  const all = [from];
  for (let k = Math.floor(from / step) + 1; k * step < to; k++) {
    // One right beside an end would only be a very short piece.
    if (k * step - from > step * SHORT && to - k * step > step * SHORT) {
      all.push(k * step);
    }
  }
  return to > from ? [...all, to] : all;
}
const [SHORT, BESIDE] = [0.02, 0.25];
/** The same ones, and one more for each place that stands out. That takes the place of one right beside it. */
function withPlaces(
  moments: readonly number[],
  places: readonly number[],
  step: number,
): readonly number[] {
  const [from = 0, to = 0] = [moments[0], moments.at(-1)];
  const more = [...new Set(places)].filter((at) => at > from && at < to);
  const nearest = more.map((at) => Math.round(at / step) * step);
  const gone = new Set(
    nearest.filter((near, n) => Math.abs(near - (more[n] ?? near)) < step * BESIDE),
  );
  const others = moments.filter((at) => at === from || at === to || !gone.has(at));
  return [...others, ...more].sort((one, other) => one - other);
}
export interface Lines {
  readonly window: Window;
  readonly moments: readonly number[];
  /** So many steps they flow, and what each of them flows over. */
  readonly soft: number;
  readonly flows: readonly Flow[];
  /** One line for each series, with a point for each moment. */
  readonly rows: readonly Series[];
}
/** All lines of a chart, for what one sees of the time. When there's only room for a few points, the lines flow more. */
export function linesOf(all: readonly Series[], window: Window, size: Size): Lines {
  const { points } = size;
  const part = Math.max(FLOWS, Math.min(MOST_FLOWS, NARROW / points));
  const soft = Math.max(LEAST, part * (window[1] - window[0]));
  const out = outOf(all, window, size, soft);
  const places = out.map(({ peak }) => peak.at);
  const moments = withPlaces(momentsIn(window, points), places, stepIn(window, points));
  const flows = all.map((of, n): Flow => {
    const own = out.filter(({ row }) => row === n);
    return { soft, rest: restOf(of, own, soft) };
  });
  const rows = flows.map((flow, n) => moments.map((at) => lineAt(all[n] ?? [], at, flow)));
  return { window, moments, soft, flows, rows };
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
  { window, soft }: Pick<Lines, "window" | "soft">,
  { points }: Pick<Size, "points">,
): Usual {
  const moments = momentsIn(window, points);
  const some = moments.filter((_, k) => k % ROUGH === 0 || k === moments.length - 1);
  const band = some.map((at): Usual["band"][number] => {
    const all = days.flatMap((of) => flowAt(of, at, soft * CALMER) ?? []);
    return all.length > 0 ? [Math.min(...all), Math.max(...all)] : undefined;
  });
  return { moments: some, band };
}
