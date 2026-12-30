// How several boxes share some room: those that take the rest of it, and those that get smaller when there's too little.
import { fine, gapsOf, isRest, type Node, padsOf, slimmest, sum } from "#engine/laying";
import { isHollow, leastOf, scrollsDown } from "#engine/page";

const takesShare = (kid: Node): boolean => isRest(kid) || kid.cell.shrinks;
const leastHigh = ({ cell, needed }: Node): number =>
  Math.max(
    cell.grows ? needed : cell.box.rest ? (cell.wants ?? 0) : leastOf(cell, 1),
    slimmest(cell, 1),
  );

/**
 * How high the boxes of a column get. Those that take the rest get equal shares where the height
 * comes from outside. When there is too little room, what scrolls gives up equal shares as well.
 */
export function heightsOf(node: Node, isEqual: boolean): readonly number[] {
  const { cell, kids, high } = node;
  if (!kids.some(takesShare)) {
    return kids.map((kid) => kid.high);
  }
  const leasts = kids.map((kid) => (takesShare(kid) ? leastHigh(kid) : kid.high));
  const goal = high - padsOf(cell, 1) - gapsOf(node);
  const rests = kids.filter(isRest);
  if (rests.length > 0 && !isEqual) {
    if (scrollsDown(cell) || sum(kids.map((kid) => kid.high)) <= goal) {
      return growMore(kids, leasts, goal);
    }
  }
  const settled =
    isEqual && rests.length > 0 ? growEqual(kids, leasts, goal) : kids.map((k) => k.high);
  return !scrollsDown(cell) && sum(settled) > goal
    ? shrinkSome(kids, settled, leasts, goal)
    : settled;
}
function settleShares(
  sizes: number[],
  leasts: readonly number[],
  free: Set<number>,
  step: () => (k: number) => number,
): readonly number[] {
  while (free.size > 0) {
    const next = step();
    const frozen = [...free].filter((k) => next(k) < (leasts[k] ?? 0));
    if (frozen.length === 0) {
      for (const k of free) {
        sizes[k] = next(k);
      }
      break;
    }
    for (const k of frozen) {
      sizes[k] = leasts[k] ?? 0;
      free.delete(k);
    }
  }
  return sizes;
}
/** Equal shares of some room. Whoever needs more than that gets it, and the others share what is left. */
export const shareOut = (room: number, leasts: readonly number[]): readonly number[] => {
  const sizes = leasts.map(() => 0);
  const free = new Set(sizes.keys());
  return settleShares(sizes, leasts, free, () => {
    const share = fine(Math.max(0, room - sum(sizes)) / free.size);
    return () => share;
  });
};
const growEqual = (
  kids: readonly Node[],
  leasts: readonly number[],
  goal: number,
): readonly number[] => {
  const taken = sum(kids.map((kid) => (isRest(kid) ? 0 : kid.high)));
  const shares = shareOut(
    goal - taken,
    leasts.filter((_, k) => isRest(kids[k] as Node)),
  );
  let nth = 0;
  return kids.map((kid) => (isRest(kid) ? (shares[nth++] ?? 0) : kid.high));
};
/** Where the height follows from what is inside, each has its own already, and what is left comes on top in equal shares. */
const growMore = (
  kids: readonly Node[],
  leasts: readonly number[],
  goal: number,
): readonly number[] => {
  // A picture has nothing inside, but only the least that it gets.
  const own = kids.map(({ cell, high }) =>
    cell.box.rest && cell.wants !== undefined ? slimmest(cell, 1) : high,
  );
  const [sizes, free] = [[...own], new Set(kids.flatMap((kid, k) => (isRest(kid) ? [k] : [])))];
  return settleShares(sizes, leasts, free, () => {
    const share = fine(Math.max(0, goal - sum(sizes)) / free.size);
    return (k) => (own[k] ?? 0) + share;
  });
};
const innerPad = ({ cell }: Node): number => (isHollow(cell) ? 0 : cell.look.padY * 2);
const shrinkSome = (
  kids: readonly Node[],
  start: readonly number[],
  leasts: readonly number[],
  goal: number,
): readonly number[] =>
  shrinkTo(
    goal,
    start,
    leasts.map((least, k) => (takesShare(kids[k] as Node) ? least : (start[k] ?? 0))),
    start.map((size, k) => Math.max(0, size - innerPad(kids[k] as Node))),
  );
/** Some sizes that are too much together. Each gives as much of that as its base says, but only down to its least. */
export const shrinkTo = (
  goal: number,
  start: readonly number[],
  leasts: readonly number[],
  bases: readonly number[],
): readonly number[] => {
  const sizes = [...start];
  const free = new Set(start.flatMap((size, k) => (size > (leasts[k] ?? 0) ? [k] : [])));
  return settleShares(sizes, leasts, free, () => {
    const deficit = Math.max(0, sum(sizes) - goal);
    const total = sum([...free].map((k) => bases[k] ?? 0));
    const weight = total > 0 ? total : free.size;
    return (k) => (start[k] ?? 0) - (deficit * (total > 0 ? (bases[k] ?? 0) : 1)) / weight;
  });
};
