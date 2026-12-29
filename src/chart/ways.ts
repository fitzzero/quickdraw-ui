// All that can be on its way in a chart: to the front and back into its depth, into a lane and out of it, from one chart to
// another one, along the time, and the bit that it leans toward the mouse. When all of it has arrived, nothing runs.
import type { Now } from "#chart/compose";
import type { ChartOptions } from "#chart/given";
import { Glide } from "#chart/glide";
import type { Window } from "#chart/series";
import { isSameRow } from "#chart/own";
import type { Point } from "#engine/shape";
import { eased, Way } from "#sketch/way";

/** Where everything wants to be. */
export interface Aim {
  readonly isFront: boolean;
  readonly window: Window;
  /** A hand has chosen that part of the time. So it's there at once. */
  readonly isByHand: boolean;
  readonly lean: Point;
  /** Somebody wants less motion. */
  readonly isCalm: boolean;
}
/** The mouse is followed with a bit of time. So a hand that trembles moves nothing. */
const FOLLOWS = 140;
/** So little one doesn't see any more. */
const LITTLE = 0.002;

/** Into a lane of the chart around it, or out of that again. */
interface Turn {
  readonly outer: ChartOptions;
  readonly inner: ChartOptions;
  readonly lane: number;
  readonly isIn: boolean;
}
function turnBetween(before: ChartOptions, next: ChartOptions): Turn | undefined {
  const [from, to] = [before.path ?? [], next.path ?? []];
  const isIn = to.length > from.length;
  const [long, short] = isIn ? [to, from] : [from, to];
  if (long.length !== short.length + 1 || !isSameRow(short, long.slice(0, -1))) {
    return undefined;
  }
  const [outer, inner] = isIn ? [before, next] : [next, before];
  const lane = outer.lanes.findIndex(({ id }) => id === long.at(-1));
  return lane < 0 ? undefined : { outer, inner, lane, isIn };
}
const sharesLane = (one: ChartOptions, other: ChartOptions): boolean =>
  one.lanes.some(({ id }) => other.lanes.some((lane) => lane.id === id));

export class Ways {
  private readonly front = new Way(0);
  private readonly glide = new Glide();
  private into: (Omit<Turn, "isIn"> & { readonly way: Way }) | undefined;
  private fade: { readonly from: ChartOptions; readonly way: Way } | undefined;
  private lean: Point = [0, 0];
  /** Nobody has seen anything yet. So nothing is on its way. */
  private isNew = true;

  /** Somebody has seen it from the front already, as a browser draws it. */
  begin(): void {
    [this.front.at, this.isNew] = [1, false];
  }
  /** Code gives another chart. */
  go(before: ChartOptions, next: ChartOptions): void {
    const turn = turnBetween(before, next);
    if (this.isNew) {
      return;
    }
    if (turn) {
      this.enter(turn);
    } else if (
      !isSameRow(before.path, next.path) ||
      before.depth !== next.depth ||
      !sharesLane(before, next)
    ) {
      [this.into, this.fade] = [undefined, { from: before, way: new Way(0, 1) }];
    } else if (this.into) {
      const { outer, inner } = this.into;
      const others = outer === before ? { outer: next } : inner === before ? { inner: next } : {};
      this.into = { ...this.into, ...others };
    }
  }
  private enter({ outer, inner, lane, isIn }: Turn): void {
    const last = this.into;
    // Whoever turns around halfway goes back the same way.
    const isBack = last?.lane === lane && (isIn ? last.outer === outer : last.inner === inner);
    const way = last && isBack ? last.way : new Way(isIn ? 0 : 1);
    way.to = isIn ? 1 : 0;
    [this.into, this.fade] = [{ outer, inner, lane, way }, undefined];
  }

  /** So much time has gone by. Says whether anything is still on its way. */
  advance(after: number, { isFront, window, isByHand, lean, isCalm }: Aim): boolean {
    const isAtOnce = this.isNew || isCalm;
    this.isNew = false;
    this.front.to = isFront ? 1 : 0;
    this.glide.aim(window, isAtOnce || isByHand);
    const all = [this.front, this.glide, this.into?.way, this.fade?.way];
    const going = all.map((way) => {
      if (isAtOnce) {
        way?.settle();
      }
      return way?.go(after) === true;
    });
    const isLeaning = this.follow(isCalm ? Number.POSITIVE_INFINITY : after, lean);
    this.into = this.into && this.into.way.at !== this.into.way.to ? this.into : undefined;
    this.fade = this.fade && this.fade.way.at !== 1 ? this.fade : undefined;
    return isLeaning || going.includes(true);
  }
  private follow(after: number, to: Point): boolean {
    const [x, y] = this.lean;
    const part = 1 - Math.exp(-after / FOLLOWS);
    const next: Point = [x + (to[0] - x) * part, y + (to[1] - y) * part];
    const isThere = Math.hypot(to[0] - next[0], to[1] - next[1]) < LITTLE;
    this.lean = isThere ? to : next;
    return !isThere;
  }
  /** How far each of them is. */
  get now(): Pick<Now, "window" | "front" | "lean" | "into" | "fade"> {
    const { front, glide, into, fade, lean } = this;
    return {
      ...{ window: glide.now, front: eased(front.at), lean },
      into: into && { ...into, at: into.way.at },
      fade: fade && { from: fade.from, at: fade.way.at },
    };
  }
}
