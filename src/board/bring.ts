// Somebody takes a look of a part and puts it into a page. From then on, that page shows the part, always in this state. A hand
// carries it like any other box: as if it came from a page that only this hand knows. A box that shows the part already is
// only in another state then, and no second one comes beside it.
import { entryAt, find } from "#bones/address";
import type { Box } from "#bones/tree";
import { drop } from "#board/drop";
import type { Search } from "#board/land";
import { type Laid, pathOf, rectOf } from "#board/lay";
import { bestFor, type Rail, railOn, searchFor } from "#board/rail";
import { type Carry, plainly, type Reading } from "#board/reading";
import { center, holds, type Point } from "#board/rect";
import { isOnTop, showsAs } from "#board/states";
import { canShow, forAll, handWith, type Taken } from "#board/taken";

/** Where it goes on one page, as that page is now. */
export class Bringing {
  private readonly laid: Laid;
  private readonly taken: Taken;
  /** For each side of the page, what is known about a sidebar or a bar there. */
  private readonly sides = new Map<string, { search?: Search; found?: Reading | undefined }>();
  private readonly isTop: boolean;
  private readonly canGo: boolean;

  constructor(laid: Laid, taken: Taken) {
    [this.laid, this.taken] = [laid, taken];
    this.isTop = isOnTop(laid.tree, taken.part);
    this.canGo = !this.isTop && canShow(laid.tree, laid.page.screen, taken);
  }
  /**
   * What it means to let go of it here, and the changes for that. A sidebar can take longer than a hand wants to wait. So it says
   * "later" as soon as `isLate` does, and goes on from there the next time.
   */
  at(carry: Omit<Carry, "box">, isLate = (): boolean => false): Reading | "later" | undefined {
    const { laid, taken } = this;
    const rail = this.isTop ? undefined : railOn(laid, carry.rect);
    // A sidebar covers its side, wherever in it the hand is.
    const there =
      showing(laid, taken.part, carry.at) ??
      (rail && showing(laid, taken.part, [center(rail.rect, 0), center(rail.rect, 1)]));
    if (there !== undefined) {
      return plainly(laid, "inside", showsAs(laid.tree, there, taken.as), there);
    }
    if (!this.canGo) {
      return undefined;
    }
    const held = handWith(laid.tree, taken);
    const found =
      rail && this.beside(rail, entryAt(held.tree, held.path)?.box, carry.slack, isLate);
    if (found) {
      return found;
    }
    const reading = drop({ ...laid, tree: held.tree }, { ...carry, box: held.path });
    return reading && { ...reading, changes: forAll(held, reading.changes) };
  }
  private beside(
    rail: Rail,
    box: Box | undefined,
    slack: number,
    isLate: () => boolean,
  ): Reading | "later" | undefined {
    if (!box) {
      return undefined;
    }
    const { laid, sides } = this;
    const known = sides.get(rail.side) ?? { search: searchFor(laid, rail, box, slack) };
    sides.set(rail.side, known);
    const landings = known.search?.go(isLate);
    if (known.search && !landings) {
      return "later";
    }
    if (landings) {
      known.found = bestFor(laid, rail, box, landings);
      delete known.search;
    }
    return known.found;
  }
}
/** The box below the hand that shows this part, also through another one. */
function showing({ tree, page, part }: Laid, name: string, hand: Point): string | undefined {
  const isIt = ({ same }: Box): boolean =>
    same !== undefined && (same === name || isIt(find(tree, same).box));
  return page.cells
    .filter(({ at }) => part.isThere[at] && holds(rectOf(part, at), hand))
    .map(({ at }) => pathOf(page, at))
    .filter((path) => {
      const box = entryAt(tree, path)?.box;
      return box !== undefined && isIt(box);
    })
    .at(-1);
}
