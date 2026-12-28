// What comes with one's own press comes into sight, such as the message that one has just sent. Nobody writes a line for
// that: whatever is new at the end of a list when the press is over belongs to it. What others send leaves one alone.
import type { Part } from "#engine/given";
import { idOf } from "#engine/list";
import { type Cell, isLifted } from "#engine/page";
import type { Scroller } from "#web/scroller";
import type { Twin } from "#web/twin";

/**
 * Some code changes its state only right after the event, with a promise or a few of them one after another. So many of
 * those belong to the press. A message from somebody else comes in after all of them, however soon that is.
 */
const STEPS = 50;

/** Knows whether somebody presses something right now, until whatever comes of it is there. */
export class Own {
  /** A press isn't over yet. */
  isNow = false;
  private readonly update: () => void;
  private readonly signal: AbortSignal;
  private count = 0;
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
      this.count += 1;
      this.end(this.count, STEPS);
    }
  }
  /** Shows what has come of it since then, and that was the press. Unless there has been another one meanwhile. */
  private end(press: number, steps: number): void {
    queueMicrotask(() => {
      if (press !== this.count) {
        return;
      }
      if (steps > 0) {
        this.end(press, steps - 1);
        return;
      }
      if (!this.signal.aborted) {
        this.update();
      }
      this.isNow = false;
    });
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
      return !hasChangedLists(twin, part, cell);
    }
    const last = twin.rowsAt(part, at).at(-1);
    const isNew = last ? endsNew(twin, came, last, 0) : endsNew(twin, came, part, at);
    if (rows || isNew !== undefined) {
      return isNew === true;
    }
  }
  return undefined;
}
/**
 * Whether the last row of a list has only come over from another one in the same box, as a message does once a server has it.
 * Then it's still the same row (`src/engine/same.ts`), and nothing new.
 */
function hasChangedLists(twin: Twin, part: Part, { at, up }: Cell): boolean {
  const last = twin.listAt(part, at)?.all.at(-1);
  const isFrom = (one: Cell): boolean =>
    one.up === up && last !== undefined && twin.listAt(part, one.at)?.hasLost(idOf(last)) === true;
  return part.list.cells.some(isFrom);
}
