// How a chart stands. Four numbers say all of it, whether it's seen from the front or in its depth, and on every way from one
// to the other. So each of them can turn around anywhere, and nothing ever jumps.
export interface Pose {
  /** How far its lanes are from each other. With 0, all of them stand at the front. */
  readonly apart: number;
  /** From 0, where each lane stands on the floor, to 1, where each stands on the one before it. */
  readonly stacked: number;
  /** From 0, in its depth, to 1, from the front. */
  readonly front: number;
  /** How much one sees of all lanes but the one that somebody has chosen. */
  readonly others: number;
}
/** What somebody has chosen is bright, and one still sees so much of all others. */
export const PALE = 0.3;

/** Slow at first, and slow at the end. */
export const eased = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
/** A part of a way as a way of its own, from 0 to 1. */
const partOf = (at: number, from: number, to: number): number =>
  Math.min(1, Math.max(0, (at - from) / (to - from)));

/** A chart that nobody goes into. `front` says how far it has turned to that. */
export const poseAt = (front: number, isSum: boolean): Pose => ({
  apart: 1 - front,
  stacked: isSum ? front : 0,
  front,
  others: 1,
});

/** Until here, the lane comes to the front, and all others go. From here on, one sees what is in it. */
export const TURN = 0.42;
/** So long one still sees the lane itself on what is in it. By then, both have the same outline. */
const FADES = 0.2;
export interface Into {
  /** Whether one sees the chart that the lane is in, or already the one that is in the lane. */
  readonly isOuter: boolean;
  readonly pose: Pose;
  /** How much one sees of the lane, on top of its parts. */
  readonly lane: number;
  /** From 1, where its parts reach exactly as high as the lane did, to 0, where each has its own height. */
  readonly like: number;
}
/** On the way into a lane. `at` goes from 0 to 1, and on the way out it's the same from 1 to 0. */
export function poseInto(at: number, front: number, isSum: boolean): Into {
  if (at < TURN) {
    const left = 1 - eased(at / TURN);
    const { apart, stacked } = poseAt(front, true);
    const pose = { apart: apart * left, stacked: stacked * left, front, others: left };
    return { isOuter: true, pose, lane: 1, like: 1 };
  }
  const gone = eased(partOf(at, TURN + FADES / 2, 1));
  const { apart, stacked } = poseAt(front, isSum);
  return {
    isOuter: false,
    // Its parts stand on each other first. When they add up to nothing, as weeks don't, all of them are just at the front.
    pose: {
      apart: apart * gone,
      stacked: isSum ? Math.max(1 - gone, stacked) : 0,
      front,
      others: 1,
    },
    lane: 1 - partOf(at, TURN, TURN + FADES),
    like: 1 - gone,
  };
}

/** So many milliseconds it takes to go somewhere. */
const TAKES = 1100;
/** A number on its way to 0 or to 1. */
export class Way {
  at: number;
  to: number;
  constructor(at: number, to = at) {
    [this.at, this.to] = [at, to];
  }
  /** So much time has gone by. Says whether it's still on its way. */
  go(after: number, takes = TAKES): boolean {
    const by = after / takes;
    this.at = this.at < this.to ? Math.min(this.to, this.at + by) : Math.max(this.to, this.at - by);
    return this.at !== this.to;
  }
  /** It's there at once. */
  settle(): void {
    this.at = this.to;
  }
}
