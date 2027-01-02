// When a box that stands turned is drawn, for whoever looks from the side. All else goes from the board up, and that's right
// wherever one looks from. But one edge of such a box is low and the other one is high. So it hides some of what lies behind
// it, and something lower can still be in front of it. That follows from where the eye is. The box is drawn as a whole, and
// so it has one turn among all others: the one where the least comes out wrong. Mostly, that's nothing.
import { overlapsIn } from "#board/overlaps";
import { common, end, type Point, type Rect, spanOf, start } from "#board/rect";
import { oneByOne } from "#engine/one-by-one";

/** Where the eye is, and how high above whatever these things stand on. */
export type Eye = readonly [x: number, y: number, height: number];
/** Something flat that takes up room, as a slab does. */
export interface Flat {
  /** Where it'd be from the front. */
  readonly rect: Rect;
  /** From where to where it goes, in whole pixels of the page. */
  readonly low: number;
  readonly high: number;
  /** So high is one of those here. */
  readonly by: number;
}
/** Flat things that lie on the same page, or on the same box. When that is somewhere else, nobody asks for them. */
export interface Group {
  readonly around: Flat;
  readonly all: () => readonly Flat[];
}
/** Something that stands turned. It begins where its middle does, and ends with its higher edge. */
export interface Solid extends Omit<Flat, "by"> {
  /** Its corners where it really is, and how high each of them is. */
  readonly corners: readonly (readonly [...at: Point, height: number])[];
}
/** After whatever is as high as that, with all that stands on its edge, and before the sides of what stands there. */
const RIGHT_AFTER = 0.75;
/** What has gone past the eye counts as this near to it, or its shadow would never end. */
const NEAREST = 0.05;
/** So many pairs of things that hide something of each other are enough. After that, all else only goes by how high it is. */
const MOST = 50_000;

/**
 * For each of these turned things its place: before all that has this number or a higher one. And in which order they come. There
 * is at least one of them.
 */
export function placesAmong(
  turned: readonly Solid[],
  groups: readonly Group[],
  eye: Eye,
): readonly { readonly nth: number; readonly key: number }[] {
  const shadows = turned.map(({ corners }) => shadowOf(corners, eye));
  const reach = shadows.reduce((one, two) => spanOf([one, two]));
  const flat: Flat[] = [];
  for (const { around, all } of groups) {
    for (const one of common(shadowUnder(around, eye), reach) > 0 ? all() : []) {
      const shadow = shadowUnder(one, eye);
      if (common(shadow, reach) > 0) {
        flat.push(one);
        shadows.push(shadow);
      }
    }
  }
  const pairs: (readonly [first: number, then: number])[] = [];
  const beside = turned.map((): Hidden[] => []);
  for (const [one, two, area] of overlapsIn(shadows, turned.length, MOST)) {
    const [own, other] = [turned[one] as Solid, turned[two]];
    if (other) {
      pairs.push(isBefore(own, other, eye) ? [one, two] : [two, one]);
    } else {
      beside[one]?.push([flat[two - turned.length] as Flat, area]);
    }
  }
  const keys = turned.map((one, k) => keyFor(one, beside[k] ?? [], eye));
  const order = oneByOne(
    turned.length,
    pairs.map(([first, then]) => ({ first, then })),
  );
  // Whatever is behind another one comes before it, also when it'd be higher itself.
  const later = new Map<number, number[]>();
  for (const [first, then] of pairs) {
    const known = later.get(first) ?? [];
    known.push(then);
    later.set(first, known);
  }
  for (const nth of [...order].reverse()) {
    keys[nth] = (later.get(nth) ?? []).reduce(
      (least, one) => Math.min(least, keys[one] ?? 0),
      keys[nth] ?? 0,
    );
  }
  return order.map((nth) => ({ nth, key: keys[nth] ?? 0 })).sort((one, two) => one.key - two.key);
}

const BOTH = [0, 1] as const;
/** Something flat, and how much of it and of a turned thing lies over each other. */
type Hidden = readonly [other: Flat, area: number];
/** It comes after all that is lower than its higher edge, unless something of that is in front of it. */
function keyFor(own: Solid, others: readonly Hidden[], eye: Eye): number {
  /**
   * From this number on, so much more comes out wrong than before, or less, because one of them would lie over the other one. The
   * last one stands for all that is higher.
   */
  const steps: (readonly [from: number, by: number])[] = [[own.high * 2 + 1, 1]];
  for (const [other, area] of others) {
    if (other.low < own.high) {
      steps.push(
        isBefore(own, other, eye)
          ? [other.low * 2 + 1, area]
          : [Math.min(other.high, own.high) * 2, -area],
      );
    }
  }
  let [best, least, wrong] = [0, Number.POSITIVE_INFINITY, 0];
  for (const [from, by] of steps.sort((one, two) => one[0] - two[0])) {
    // Only right before it gets worse, it can be better than anywhere else.
    if (by > 0 && wrong < least) {
      [best, least] = [from - 1 + RIGHT_AFTER, wrong];
    }
    wrong += by;
  }
  return best;
}

/**
 * Whether the first one is behind the second one. When they are beside each other, a line goes between them, and the one on the
 * side of the eye is in front. Otherwise, one lies over the other.
 */
function isBefore(one: Omit<Flat, "by">, two: Omit<Flat, "by">, eye: Eye): boolean {
  for (const way of BOTH) {
    if (end(one.rect, way) <= start(two.rect, way) + 1e-6) {
      return eye[way] > start(two.rect, way);
    }
    if (end(two.rect, way) <= start(one.rect, way) + 1e-6) {
      return eye[way] < start(one.rect, way);
    }
  }
  return one.low <= two.low;
}
/** What it would hide of the ground if the eye was a lamp. Two that lie over each other in the window do so there as well. */
function shadowOf(corners: Solid["corners"], [x, y, height]: Eye): Rect {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [toX, toY, high] of corners) {
    const by = height / Math.max(height * NEAREST, height - high);
    const at = [x + (toX - x) * by, y + (toY - y) * by] as const;
    [left, right] = [Math.min(left, at[0]), Math.max(right, at[0])];
    [top, bottom] = [Math.min(top, at[1]), Math.max(bottom, at[1])];
  }
  return { x: left, y: top, wide: right - left, high: bottom - top };
}
/** Between two opposite corners at each height, there is all of something flat. */
const shadowUnder = ({ rect, low, high, by }: Flat, eye: Eye): Rect =>
  shadowOf(
    [
      [rect.x, rect.y, low * by],
      [end(rect, 0), end(rect, 1), low * by],
      [rect.x, rect.y, high * by],
      [end(rect, 0), end(rect, 1), high * by],
    ],
    eye,
  );
