// When a part goes that everybody always sees in the same state, only what they see of it stays. All that one never sees then goes
// along with it.
import { find, isIn, join, writtenAt } from "#bones/address";
import { pointingInto } from "#bones/edit";
import { insideAs, statesWithin } from "#bones/shown-as";
import {
  asOf,
  type Box,
  type Entry,
  isSame,
  packedStates,
  statesOf,
  type Tree,
  WRONG,
} from "#bones/tree";
import { NO_STATES, type States, statesNow } from "#board/states";
import type { Work } from "#board/work";

/** Whether one always sees in these states what one sees of this box anyway, as long as nobody looks at another one. */
export const isAsUsual = (tree: Tree, path: string, as: readonly string[]): boolean =>
  as.length === 0 || (!as.includes(WRONG) && isLikeLook(tree, path, as, NO_STATES));
/** The same for somebody who looks at these states of it. Only whether something is wrong with a field, this doesn't say. */
export function isLikeLook(
  tree: Tree,
  path: string,
  as: readonly string[],
  states: States,
): boolean {
  const at = writtenAt(tree, path);
  const { box } = find(tree, at);
  const isThere = (one: Box, now: readonly string[]): boolean =>
    statesOf(one).every((state) => now.includes(state));
  // Where none of them is known, one sees what is there as usual.
  const [seen, usual] = [statesNow(tree, states, at), statesNow(tree, NO_STATES, at)];
  const always = insideAs(tree, box, as).all;
  return insideAs(tree, box, []).all.every(({ box: kid, whole }) => {
    const own = always.find((one) => one.box === kid);
    const isSeen = isThere(whole, seen);
    return (
      isSeen === (own !== undefined && isThere(own.whole, usual)) &&
      (!isSeen || whole.as !== undefined || isLikeLook(tree, join(at, kid.name), as, states))
    );
  });
}
/** Whether a box always shows its part in exactly these states. */
export const isInStates = (box: Pick<Box, "as">, as: readonly string[]): boolean =>
  isSame([...asOf(box)].sort(), [...as].sort());
/**
 * Whether one of these sees a piece of the box at this address in another way, as long as that piece knows one of these states: somewhere
 * else, or in there with a word of its own.
 */
export const isSeenElse = (
  tree: Tree,
  path: string,
  as: readonly string[],
  users: readonly Entry[],
): boolean =>
  users.some(({ path: user, box }) => {
    const { same = "" } = box;
    const isElse = (box.as !== undefined || !isIn(user, path)) && !isInStates(box, as);
    const known = isElse && isIn(same, path) && statesWithin(tree, find(tree, same).box);
    return known && as.some((state) => known.has(state));
  });

/** Whoever shows this box somewhere else than in the part has its state from it. They say that themselves from now on. */
function sayElse(work: Work, at: string, part: string): void {
  const { onlyIn } = work.boxAt(at);
  if (onlyIn === undefined) {
    return;
  }
  for (const { path, box } of pointingInto(work.tree, at)) {
    // A page is always there.
    if (box.same === at && box.onlyIn === undefined && path.includes(".") && !isIn(path, part)) {
      work.set(path, { onlyIn });
    }
  }
}
/**
 * Of what is in the box at this address, only that stays, and it's always there. `goes` takes a box away, whatever others need of it. And
 * `part` is what all of this is about.
 */
export function keepOnly(
  work: Work,
  path: string,
  as: readonly string[],
  goes: (path: string) => void,
  part = path,
): void {
  const parts: string[] = [];
  const keep = (at: string): void => {
    const box = work.boxAt(at);
    if (box.same !== undefined) {
      parts.push(at);
      return;
    }
    const { all } = insideAs(work.tree, box, as);
    for (const kid of box.inside ?? []) {
      const [to, there] = [join(at, kid.name), all.find((one) => one.box === kid)];
      if (!there) {
        goes(to);
        continue;
      }
      if (there.always) {
        sayElse(work, to, part);
        work.always(to);
      }
      keep(to);
    }
  };
  keep(path);
  for (const at of parts) {
    const box = work.boxAt(at);
    if (box.same === undefined) {
      // It showed one that has just gone, and has got what was in there.
      keepOnly(work, at, as, goes, part);
    } else if (box.as === undefined) {
      // What it shows is somewhere else, and others can see that in another state. Or it's in here, and has none of them any more.
      const known = statesWithin(work.tree, box);
      const own = packedStates(as.filter((state) => known.has(state)));
      work.set(at, own === undefined ? {} : { as: own });
    }
  }
}
