// Which part of the time one sees, on its way to another one. When a new value comes in at the end, all of the time goes along,
// so nothing ever jumps. And what a hand does is there at once.
import type { Window } from "#chart/series";
import { eased, Way } from "#sketch/way";

/** So many milliseconds it takes. */
const TAKES = 420;
export class Glide {
  private from: Window | undefined;
  private to: Window | undefined;
  private readonly way = new Way(1);
  get now(): Window {
    const to = this.to ?? [0, 0];
    const from = this.from ?? to;
    const part = eased(this.way.at);
    return this.way.at === 1
      ? to
      : [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part];
  }
  /** One wants to see this part. The first time, and when `isAtOnce` says so, one sees it without a way there. */
  aim(to: Window, isAtOnce: boolean): void {
    const last = this.to;
    if (last && last[0] === to[0] && last[1] === to[1]) {
      return;
    }
    this.from = this.now;
    this.to = to;
    this.way.at = isAtOnce || !last ? 1 : 0;
    this.way.to = 1;
  }
  go(after: number): boolean {
    return this.way.go(after, TAKES);
  }
  settle(): void {
    this.way.settle();
  }
}
