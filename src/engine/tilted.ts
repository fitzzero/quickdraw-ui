// Which boxes of a page stand turned, around the line through their middle, from top to bottom, and which others stand on
// them. All that is in such a box turns along. One of its edges comes up then, and the other one goes down. So its middle
// rises until the lower one is where the box would lie flat.
import { type Cell, isLifted } from "#engine/page";

/** So many boxes of a page can stand turned. Whoever draws has no larger numbers for them (src/engine/shape.ts). */
const MANY = 4095;

/** A box that is turned, as the drawing says it. */
export interface Askew {
  readonly at: number;
  /** From -180 to 180. Above zero, its right edge comes up, so its front looks to one's left. */
  readonly degrees: number;
  readonly wide: number;
}
export interface Tilted extends Askew {
  /** So far one of its edges comes up and the other one goes down, in whole pixels of the page. */
  readonly out: number;
  /** So far its middle has risen for that. */
  readonly lift: number;
  /** The one of these that it stands on itself, counted from 1, or 0. That one always comes before it. */
  readonly on: number;
}

export class Tilts {
  readonly all: readonly Tilted[];
  /** Which of those each box is or stands on, counted from 1, or 0. */
  readonly on: readonly number[];
  private readonly known: ReadonlyMap<number, Tilted>;

  constructor(cells: readonly Cell[], askew: readonly Askew[], thickOf: (cell: Cell) => number) {
    const [all, on]: [Tilted[], number[]] = [[], []];
    const turned = new Map(askew.slice(0, MANY).map((one) => [one.at, one]));
    for (const cell of turned.size > 0 ? cells : []) {
      const [own, base] = [turned.get(cell.at), baseOf(cells, cell, all, on)];
      on.push(own ? all.push({ ...own, ...reachOf(own, thickOf(cell)), on: base }) : base);
    }
    [this.all, this.on] = [all, on];
    this.known = new Map(all.map((one) => [one.at, one]));
  }
  /** This box, when it's turned itself. */
  get(at: number): Tilted | undefined {
    return this.known.get(at);
  }
  /**
   * So much more one of two boxes has to rise to be clear of the other one: as far as the edges come out of all those on which
   * only one of them stands. When the first one is turned itself, its own edges count, but never those of the second one.
   */
  between(one: number, other: number): number {
    const { all, on } = this;
    let [sum, a, b] = [0, on[one] ?? 0, this.get(other)?.on ?? on[other] ?? 0];
    while (a !== b) {
      // Whatever stands on another one comes after it. So the last one is never around both.
      const last = all[Math.max(a, b) - 1] as Tilted;
      sum += last.out;
      [a, b] = a > b ? [last.on, b] : [a, last.on];
    }
    return sum;
  }
}
/**
 * On which of them a box stands. What lies over one turns along only when it's written in there as well, as the dialog of a
 * page is. Anything else stands clear of it.
 */
function baseOf(
  cells: readonly Cell[],
  cell: Cell,
  all: readonly Tilted[],
  on: readonly number[],
): number {
  const { up, within } = cell;
  let base = on[up] ?? 0;
  for (let one = all[base - 1]; one && isLifted(cell); one = all[base - 1]) {
    if (within >= one.at && within < (cells[one.at] as Cell).end) {
      break;
    }
    base = one.on;
  }
  return base;
}
function reachOf({ degrees, wide }: Askew, thick: number): Pick<Tilted, "out" | "lift"> {
  const sine = Math.abs(Math.sin((degrees * Math.PI) / 180));
  const out = Math.ceil((wide / 2) * sine - 1e-6);
  // Of one that shows its back, the upper face is below all of the rest.
  return { out, lift: out + (Math.abs(degrees) > 90 ? thick : 0) };
}
