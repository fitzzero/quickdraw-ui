// A box between two others, or at an end.
import { sitsAt, type Way } from "#bones/place";
import type { Box, Facts } from "#bones/tree";
import { askAgain, fitIn, giveRest, shareOf } from "#board/again";
import { Draft } from "#board/draft";
import type { Drawn, Try } from "#board/drawn";
import { type Home, lineSlotIn, linesOfKids, slotIn, stateIn, type VisualLine } from "#board/home";
import { isShort, type Kid } from "#board/lay";
import { center, end, type Rect, start } from "#board/rect";
import { factsFor, fitsIn, type Slot } from "#board/size";

export function betweenTwo(drawn: Drawn, home: Home): readonly Try[] {
  const { rect, slack, what, laid } = drawn;
  const { kids, along, path, cell } = home;
  const box = { ...what, ...stateIn(laid, home) };
  const extra = sticksOut(drawn, home) + lost(drawn, home);
  if (cell.wraps && kids.length > 0) {
    return betweenInLines(drawn, home, box, extra);
  }
  const room = slotIn(home);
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
function betweenInLines(drawn: Drawn, home: Home, box: Box, extra: number): readonly Try[] {
  const { rect, slack, what } = drawn;
  const { kids, along, path } = home;
  const lines = linesOfKids(kids);
  const [top, bottom, midY] = [start(rect, 1), end(rect, 1), center(rect, 1)];
  const matched = lines.filter((line) => bottom >= line.top - slack && top <= line.bottom + slack);
  const closest = [...lines].sort(
    (a, b) => Math.abs((a.top + a.bottom) / 2 - midY) - Math.abs((b.top + b.bottom) / 2 - midY),
  )[0];
  const targets: (VisualLine | undefined)[] =
    matched.length > 0 ? [...matched] : closest ? [closest] : [];
  const lastLine = lines.at(-1);
  if (lastLine && top >= lastLine.bottom - slack) {
    targets.push(undefined);
  }
  const tries: Try[] = [];
  for (const line of targets) {
    const lineKids = line?.kids ?? [];
    const room = lineSlotIn(home, line);
    const lineHome: Home = { ...home, inner: room.inner, kids: lineKids };
    for (let k = 0; k <= lineKids.length; k++) {
      const [before, after] = [lineKids[k - 1], lineKids[k]];
      if (!isBetween(drawn, along, before, after)) {
        continue;
      }
      const draft = new Draft();
      const row = [...lineKids.slice(0, k), rect, ...lineKids.slice(k)];
      const { takers, isFull } = shareOf(room, row, slack);
      for (const taker of takers) {
        giveRest(draft, drawn, lineHome, taker);
      }
      const [first, last] = [before, after].map((kid) =>
        kid && takers.includes(kid) ? kid : askAgain(draft, drawn, lineHome, kid),
      );
      const slot = {
        ...lineSlotIn(home, line, first, last),
        isFull,
        ...(takers.length === 1 && TAKEN),
      };
      const facts = factsFor(rect, slot, slack, what);
      const place = before ? { after: before.path } : after ? { before: after.path } : "last";
      const to = draft.add(path, { ...box, ...facts }, place);
      const isLoose = goesUp(facts, rect, slot);
      tries.push({ how: "inside", changes: draft.changes, box: to, along, extra, isLoose });
    }
  }
  return tries;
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
  { along, inner, cell }: Pick<Home, "along" | "inner"> & { readonly cell?: Home["cell"] },
): number =>
  !cell?.wraps && along === 0 && inner.high > 120 && rect.high < inner.high / 3 ? slack * 2 : 0;
