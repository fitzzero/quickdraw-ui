// A look can let a panel stand at an angle. Its style sheet says so, for whoever draws the page. On a phone, for whoever wants
// less motion, and when code asks for that, everything lies flat. So it does while somebody measures.
import type { Part } from "#engine/given";
import type { Cells } from "#engine/page";
import { isSteep, NARROW } from "#skin/skin";
import type { Twin } from "#web/twin";

/** With this class, all of it lies flat, as the style sheet says. */
const FLAT = "flat";

const known = new WeakMap<Cells, boolean>();
/** Whether anything in there stands turned, also in the rows of a list. */
function hasTurned(list: Cells): boolean {
  const has =
    known.get(list) ??
    list.cells.some(({ look, rows }) => look.turned || (rows && hasTurned(rows)));
  known.set(list, has);
  return has;
}
/** Whether nothing on a page stands turned right now. */
export const isFlat = ({ root, page }: Twin): boolean =>
  !hasTurned(page) || root.classList.contains(FLAT);
/** Does something while nothing stands turned, such as asking the browser where a box is. */
export function lying<T>(twin: Twin, then: () => T): T {
  const { root } = twin;
  if (isFlat(twin)) {
    return then();
  }
  root.classList.add(FLAT);
  const result = then();
  root.classList.remove(FLAT);
  return result;
}

/** So many times finer words are drawn that lie on something at an angle. The screen makes them smaller again. */
const FINE = 2;
/** The same for the words of a box, and 1 for those that stand upright. */
export const finenessOf = (twin: Twin, part: Part, at: number): number =>
  !isFlat(twin) && liesTurned(twin, part, at) ? FINE : 1;
function liesTurned(twin: Twin, part: Part, at: number): boolean {
  const { cells } = part.list;
  for (let cell = cells[at]; cell; cell = cells[cell.up]) {
    if (isSteep(cell.look)) {
      return true;
    }
  }
  const home = twin.homeOf(part);
  return home !== undefined && liesTurned(twin, home.part, home.at);
}

export class Angles {
  /** Code wants everything flat. */
  isAsked: boolean;
  /** So it is right now. */
  isFlat = false;
  private readonly calm: MediaQueryList;
  constructor(isAsked: boolean, calm: MediaQueryList) {
    [this.isAsked, this.calm] = [isAsked, calm];
  }
  /** Tells the page how it stands from here on. That's for a page as wide as this. */
  tell({ root, page }: Twin, wide: number): void {
    this.isFlat = this.isAsked || this.calm.matches || (wide || root.clientWidth) < NARROW;
    if (hasTurned(page)) {
      root.classList.toggle(FLAT, this.isFlat);
    }
  }
}
