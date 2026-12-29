// Who stands in front of whom on a floor. What stands there upright and doesn't touch anything else always has an order. So
// nobody has to compare how far away each pixel is: whatever comes later just covers what was there.
import type { Spot } from "#engine/shape";

/** What something takes of the floor, seen from above: `near` is toward whoever looks from the front, and `far` away from them. */
export interface Feet {
  readonly left: number;
  readonly right: number;
  readonly near: number;
  readonly far: number;
}
/** How much room something takes. What doesn't say how low it begins stands on the floor. */
export interface Block extends Feet {
  readonly low?: number;
  readonly high: number;
}

/**
 * Of two that are beside each other in one direction, for somebody at `at`: 1 when the other one, which goes `from` here `to`
 * there, is behind this one, and -1 when it's in front. Where both have something in common, that direction says nothing.
 */
function behindAlong(at: number, from: number, to: number, start: number, end: number): number {
  if (from >= end) {
    return at <= end ? 1 : at >= from ? -1 : 0;
  }
  if (to <= start) {
    return at >= start ? 1 : at <= to ? -1 : 0;
  }
  return 0;
}
const TURN = 2 * Math.PI;
/** From where to where one sees something, as angles around the eye. Only what is in the same direction can hide something. */
type Sight = readonly [from: number, to: number];
function sightOf({ left, right, near, far }: Feet, [x, , z]: Spot, middle: number): Sight {
  if (x >= left && x <= right && z >= near && z <= far) {
    // One looks right down on it, and it's in every direction.
    return [-TURN, TURN];
  }
  const angles = [left, right].flatMap((u) =>
    [near, far].map((v) => {
      const angle = Math.atan2(v - z, u - x) - middle;
      return angle - Math.round(angle / TURN) * TURN;
    }),
  );
  return [Math.min(...angles), Math.max(...angles)];
}
/** Between two that don't touch there's always a plane, and the one on the side of the eye is in front. */
function isBehind(other: Block, own: Block, [x, y, z]: Spot): boolean {
  const across = behindAlong(x, other.left, other.right, own.left, own.right);
  const deep = behindAlong(z, other.near, other.far, own.near, own.far);
  const up = behindAlong(y, other.low ?? 0, other.high, own.low ?? 0, own.high);
  // When two of them say something else, neither can hide anything of the other.
  return across >= 0 && deep >= 0 && up >= 0 && across + deep + up > 0;
}
/**
 * From the back to the front. It follows from where the eye stands, and never from the way in which it looks: near the edges of a
 * picture, that's something else. Those that go through each other have no order, and stay in that of the list.
 */
export function inOrder<T extends Block>(all: readonly T[], eye: Spot): readonly T[] {
  const [x, , z] = eye;
  const count = 2 * Math.max(1, all.length);
  const [across, deep] = [
    all.reduce((sum, { left, right }) => sum + left + right, 0) / count,
    all.reduce((sum, { near, far }) => sum + near + far, 0) / count,
  ];
  const middle = Math.atan2(deep - z, across - x);
  const sights = all.map((one) => sightOf(one, eye, middle));
  const { length } = all;
  // All of it is worked out anew for each picture in which the eye moves. So nothing in here makes a list for every two.
  const hides = new Uint8Array(length * length);
  const waits = new Uint16Array(length);
  for (let own = 0; own < length; own++) {
    const [[from, to], block] = [sights[own] as Sight, all[own] as T];
    for (let other = 0; other < length; other++) {
      const [start, end] = sights[other] as Sight;
      if (own !== other && to > start && end > from && isBehind(all[other] as T, block, eye)) {
        hides[own * length + other] = 1;
        waits[own] = (waits[own] ?? 0) + 1;
      }
    }
  }
  return byTurns(waits, hides).map((own) => all[own] as T);
}
/** `waits` says for each of them how many are still behind it. When there are none, it's their turn. */
function byTurns(waits: Uint16Array, hides: Uint8Array): readonly number[] {
  const { length } = waits;
  const left = Array.from(waits, (_, own) => own);
  const order: number[] = [];
  while (left.length > 0) {
    // Three can hide a bit of each other when they hover. Then it's the one that waits for the fewest.
    let best = 0;
    for (let k = 1; k < left.length && waits[left[best] as number] !== 0; k++) {
      if ((waits[left[k] as number] ?? 0) < (waits[left[best] as number] ?? 0)) {
        best = k;
      }
    }
    const [next = 0] = left.splice(best, 1);
    order.push(next);
    for (const own of left) {
      waits[own] = (waits[own] ?? 0) - (hides[own * length + next] ?? 0);
    }
  }
  return order;
}
