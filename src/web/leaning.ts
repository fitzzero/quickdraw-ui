// What comes toward the hand takes its element along, and that one leans with it. So the browser itself knows where each
// thing is: whatever one sees is what one presses, and the ring around the focus, marked words and the cursor of a field
// go along. As soon as a thing is at rest, its element says nothing about all that any more.
//
// Whoever asks where a box is wants to know where it is at rest. So they ask while everything lies flat.
import type { Raised, Stance } from "#engine/flesh";
import { matrixOf } from "#twin/matrix";
import { lying } from "#web/angles";
import { hasMarks } from "#web/focus";
import type { Twin } from "#web/twin";

export class Leaning {
  private readonly twin: Twin;
  /** Where each element is that isn't at rest. */
  private told: ReadonlyMap<HTMLElement, Stance> = new Map();
  /** One of them has gone somewhere, and nobody has looked since then what is below the mouse. */
  private hasMoved = false;
  constructor(twin: Twin) {
    this.twin = twin;
  }
  /** Brings the elements of these things to where one sees them, and lays all others flat. */
  stand(raised: readonly Raised[]): void {
    const next = new Map<HTMLElement, Stance>();
    for (const { part, at, now, step } of raised) {
      const element = this.twin.elementAt(part, at);
      const stance = hasMarks(element) ? now : step;
      if (stance) {
        next.set(element, stance);
      }
    }
    const { told } = this;
    this.hasMoved ||=
      told.size !== next.size || [...next].some(([one, at]) => told.get(one) !== at);
    this.tell(next);
  }
  /** Nothing moves any more. When an element is somewhere else than the last time, this gets called. */
  settle(look: () => void): void {
    if (this.hasMoved) {
      this.hasMoved = false;
      look();
    }
  }
  /** Lays everything flat. When somebody calls what comes back, it's as before. */
  lie(): () => void {
    const { told } = this;
    this.tell(new Map());
    return () => this.tell(told);
  }
  /** Does something while everything lies flat, such as asking the browser where boxes are. */
  flat<T>(then: () => T): T {
    const stand = this.lie();
    const result = lying(this.twin, then);
    stand();
    return result;
  }
  /** An element goes straight from one place to the next. Flat in between, a browser would begin anew with it each time. */
  private tell(next: ReadonlyMap<HTMLElement, Stance>): void {
    for (const element of this.told.keys()) {
      if (!next.has(element)) {
        say(element);
      }
    }
    for (const [element, stance] of next) {
      if (this.told.get(element) !== stance) {
        say(element, stance);
      }
    }
    this.told = next;
  }
}
/** The way back is for whoever wants something to stay where the element is at rest. */
function say({ style }: HTMLElement, stance?: Stance): void {
  style.transform = stance ? matrixOf(stance.there) : "";
  style.setProperty("--qd-back", stance ? matrixOf(stance.back) : "");
}
