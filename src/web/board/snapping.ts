// What one sees and feels of a pull that clicks into something: thin lines, and a tick on a phone that can do that. It lasts
// from the moment when the hand goes down until it lets go. And somebody can hold a key that lets go of all of it.
import type { Guide } from "#board/in-line";
import type { Point, Span } from "#board/rect";
import { FINGER, MOUSE, type Reach } from "#web/board/aim";
import type { Over } from "#web/board/over";
import type { Surface } from "#web/board/surface";
import { type Hint, LOOSE } from "#web/board/tools";

export type { Reach };
/** What a pull has come to: the lines that say so, and what it holds on to. */
export interface Clicked {
  readonly guides: readonly Guide[];
  readonly holds: readonly string[];
}
/** So many milliseconds a phone ticks. */
const TICK = 5;

export class Snapping {
  /** On the board. The others see the same ones. */
  lines: readonly Span[] = [];
  protected readonly surface: Surface;
  protected readonly reach: Reach;
  private holds: readonly string[] | undefined;
  private isLoose = false;

  /**
   * `holds` is what it holds already when the hand takes it, so that isn't new. Whoever doesn't know it yet leaves it out, and
   * asks once for the place where it is.
   */
  constructor(surface: Surface, reach: Reach = MOUSE, holds?: readonly string[]) {
    [this.surface, this.reach, this.holds] = [surface, reach, holds];
  }
  /** Each move of the hand begins with that: is there anything that it can click into? */
  listen(): void {
    this.isLoose = this.surface.isLoose;
  }
  /** That has changed since the last move. So the hand means something else, although it's still in the same place. */
  get isStale(): boolean {
    return this.isLoose !== this.surface.isLoose;
  }
  /** Whoever has a mouse has that key as well. */
  get hints(): readonly Hint[] {
    return this.reach === FINGER ? [] : [LOOSE];
  }
  show(over: Over): void {
    over.spans(this.lines, over.tint.hand);
  }

  /** How far off this hand may be, in pixels of the window. Without that, it clicks into nothing. */
  protected get most(): number | undefined {
    return this.isLoose ? undefined : this.reach.snap;
  }
  /** It holds all of this now. When any of it is new, a phone ticks. The lines count from `corner`. */
  protected click(all: readonly Clicked[], [x, y]: Point = [0, 0]): void {
    this.lines = all.flatMap(({ guides }) =>
      guides.map(({ from, to, says }): Span => {
        const line = [from[0] + x, from[1] + y, to[0] + x, to[1] + y] as const;
        return says === undefined ? line : [...line, says];
      }),
    );
    const holds = all.flatMap((one) => one.holds);
    const { holds: before = holds } = this;
    this.holds = holds;
    if (
      holds.some((one) => !before.includes(one)) &&
      this.reach === FINGER &&
      "vibrate" in navigator
    ) {
      navigator.vibrate(TICK);
    }
  }
}
