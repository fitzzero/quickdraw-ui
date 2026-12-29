// A row of values, one for each step of time. Whatever isn't a number was never measured: that's a gap, and nothing else that
// goes through a chart has to ask for it again.
import { isNumber } from "#sketch/sound";

/** One value for each step of time. Where nobody has measured, there is none. */
export type Series = readonly (number | null)[];
/** Which part of the time one sees, counted in steps from the first value. */
export type Window = readonly [from: number, to: number];

export function valueAt(of: Series, k: number): number | null {
  const value = of[k];
  return isNumber(value) ? value : null;
}
/** What was measured at this moment, or right beside it. */
export const exactAt = (of: Series, at: number): number | null => valueAt(of, Math.round(at));
/** The last step at which anybody has measured something. */
export const lastOf = (all: readonly Series[]): number =>
  Math.max(0, ...all.map((of) => of.length - 1));

/** The same numbers in one piece, where a gap is `NaN`. */
const PLAIN = new WeakMap<Series, Float64Array>();
export function valuesOf(of: Series): Float64Array {
  const last = PLAIN.get(of);
  if (last) {
    return last;
  }
  const own = new Float64Array(of.length);
  for (let k = 0; k < own.length; k++) {
    own[k] = valueAt(of, k) ?? Number.NaN;
  }
  PLAIN.set(of, own);
  return own;
}
