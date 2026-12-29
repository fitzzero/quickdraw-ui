// What an app hands over as a number can be anything: a value that a server has left out, a division by nothing, or a word out
// of an address. One such value must never take all others with it. So everything that stands in a chart or in a scene goes
// through here once, where it comes in.

/** One with which somebody can go on. `NaN` and what has no end aren't. */
export const isNumber = (one: unknown): one is number =>
  typeof one === "number" && Number.isFinite(one);
/** The number itself, or this one instead. */
export const numberOr = (one: unknown, other: number): number => (isNumber(one) ? one : other);
/** The same for an amount. There's never less than none of something. */
export const amountIn = (one: unknown): number => Math.max(0, numberOr(one, 0));
