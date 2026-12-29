// A number on its way. Everything that turns, flies or unfolds goes by one of these, so all of it can turn around halfway, and
// when it has arrived, nothing runs.

/** Slow at first, and slow at the end. */
export const eased = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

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
