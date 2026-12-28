// A box between two others, or at an end.
import { sitsAt, type Way } from "#bones/place";
import type { Facts } from "#bones/tree";
import { askAgain, fitIn, giveRest, shareOf } from "#board/again";
import { Draft } from "#board/draft";
import type { Drawn, Try } from "#board/drawn";
import { type Home, slotIn, stateIn } from "#board/home";
import { isShort, type Kid } from "#board/lay";
import { center, end, type Rect, start } from "#board/rect";
import { factsFor, fitsIn, type Slot } from "#board/size";

export function betweenTwo(drawn: Drawn, home: Home): readonly Try[] {
  const { rect, slack, what, laid } = drawn;
  const { kids, along, path } = home;
  const room = slotIn(home);
  const box = { ...what, ...stateIn(laid, home) };
  const extra = sticksOut(drawn, home) + lost(drawn, home);
  return Array.from({ length: kids.length + 1 }, (_, k) => [kids[k - 1], kids[k], k] as const)
    .filter(([before, after]) => isBetween(drawn, along, before, after))
    .map(([before, after, k]) => {
      const draft = new Draft();
      // First the others say what is true with the new one among them.
      const line = [...kids.slice(0, k), rect, ...kids.slice(k)];
      const { takers, isFull } = shareOf(room, line, slack);
      for (const taker of takers) {
        giveRest(draft, drawn, home, taker);
      }
      fitIn(draft, drawn, home);
      const [first, last] = [before, after].map((kid) =>
        kid && takers.includes(kid) ? kid : askAgain(draft, drawn, home, kid),
      );
      const slot = { ...slotIn(home, first, last), isFull, ...(takers.length === 1 && TAKEN) };
      const facts = factsFor(rect, slot, slack, what);
      const place = before ? { after: before.path } : after ? { before: after.path } : "last";
      const to = draft.add(path, { ...box, ...facts }, place);
      const isLoose = goesUp(facts, rect, slot);
      return { how: "inside", changes: draft.changes, box: to, along, extra, isLoose };
    });
}
const TAKEN = { isTaken: true } as const;
/** Whether it begins, ends or has its middle between the middles of these two. Other gaps are too far away. */
const isBetween = ({ rect, slack }: Drawn, along: Way, before?: Kid, after?: Kid): boolean =>
  [start, center, end].some((edge) => {
    const at = edge(rect, along);
    return (
      (!before || center(before.rect, along) < at + slack) &&
      (!after || center(after.rect, along) > at - slack)
    );
  });
/** It goes up to the others, unless its place says that it stands somewhere else. */
export const goesUp = ({ at }: Facts, rect: Rect, slot: Slot): boolean =>
  !["middle", "end"].includes(sitsAt(at, slot.along)) && fitsIn(rect, slot);

/** A box that has a height of its own, or nothing in it, doesn't grow. So nothing should stick out of it. */
export function sticksOut({ laid, rect, slack }: Drawn, { cell, rect: own }: Home): number {
  // Only a page without a height does, even an empty one. Or the first box of a service would lie on top of it.
  const canGrow = (cell.up < 0 && isShort(laid)) || (cell.holds && cell.size[1] < 0);
  return canGrow ? 0 : Math.max(0, end(rect, 1) - end(own, 1) - slack) * 2;
}
/** Something low in a high row would get a whole column for itself. */
export const lost = (
  { rect, slack }: Drawn,
  { along, inner }: Pick<Slot, "along" | "inner">,
): number => (along === 0 && inner.high > 120 && rect.high < inner.high / 3 ? slack * 2 : 0);
