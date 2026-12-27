// What comes with one's own press comes into sight, such as the message that one has just sent. Nobody writes a line for
// that: whatever is new at the end of a list when the press is over belongs to it. What others send leaves one alone.
import type { Part } from "#engine/given";
import { isLifted } from "#engine/page";
import type { Scroller } from "#web/scroller";
import type { Twin } from "#web/twin";

/** Knows whether somebody presses something right now, until whatever comes of it is there. */
export class Own {
  /** A press isn't over yet. */
  isNow = false;
  private readonly update: () => void;
  private readonly signal: AbortSignal;
  private later: ReturnType<typeof setTimeout> | undefined;
  /** `update` brings the page in line with its state. */
  constructor(update: () => void, signal: AbortSignal) {
    [this.update, this.signal] = [update, signal];
  }
  /** Runs what code gave for a press, and shows what has come of it. */
  press(run: () => void): void {
    this.isNow = true;
    try {
      run();
      this.update();
    } finally {
      clearTimeout(this.later);
      // Some code changes its state only right after the event.
      this.later = setTimeout(() => {
        if (!this.signal.aborted) {
          this.update();
        }
        this.isNow = false;
      });
    }
  }
}

/**
 * Whether something new stands at the end of what opens there. `came` has the boxes that weren't there before, and the
 * lists with a new row at their end.
 */
export function isNewAtEnd(
  twin: Twin,
  came: ReadonlySet<Element>,
  { view, isHanging }: Scroller,
): boolean {
  const { part, at } = twin.boxAt(view.parentElement) ?? {};
  return (
    isHanging && part !== undefined && at !== undefined && endsNew(twin, came, part, at) === true
  );
}
/** Nothing comes back when there is no list in it. A line that always stands below the rows says nothing about them. */
function endsNew(
  twin: Twin,
  came: ReadonlySet<Element>,
  part: Part,
  around: number,
): boolean | undefined {
  const inside = part.list.cells.filter(({ at, up }) => up === around && part.isThere[at]);
  for (const cell of inside.filter((one) => !isLifted(one)).reverse()) {
    const { at, rows } = cell;
    if (came.has(twin.elementAt(part, at))) {
      return true;
    }
    const last = twin.rowsAt(part, at).at(-1);
    const isNew = last ? endsNew(twin, came, last, 0) : endsNew(twin, came, part, at);
    if (rows || isNew !== undefined) {
      return isNew === true;
    }
  }
  return undefined;
}
