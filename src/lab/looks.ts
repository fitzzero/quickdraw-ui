// What a part or a page can look like: as usual, and once more for every other state of something in it, and for whatever
// can lie on top. Never every combination, or nobody would look at all of them.
import { choose, NO_STATES, seeing, stateNow, type States } from "#board/states";
import { around, entryAt, nameIn, short, writtenAt } from "#bones/address";
import { USUAL } from "#lab/address";
import { isUndrawn } from "#bones/names";
import { type Needed, needs } from "#bones/needs";
import type { Tree } from "#bones/tree";
import { isInState } from "#twin/sample";

export interface Look {
  /** What one calls it, such as "signed out". The usual one has no word for it. */
  readonly says: string;
  /** The addresses of what lies open on top. The last one is in front. */
  readonly open: readonly string[];
  /** In which state each box is, by its address. Those that aren't in here are as usual. */
  readonly states: States;
}
/** What an address says for it. */
export const wordsOf = ({ says }: Look): string => says || USUAL;
interface In {
  readonly tree: Tree;
  /** Whether the box at this address has all of its looks somewhere else. */
  readonly isElsewhere: (path: string) => boolean;
}
/** A state of one box or of several, or something on top. */
interface Found extends Look {
  /** The addresses of those boxes. */
  readonly of: readonly string[];
  /** All of them have their looks somewhere else. So this one only goes along with another one. */
  readonly isGuest: boolean;
}
/** All of them, the usual one first. */
export function looksOf(
  tree: Tree,
  page: string,
  isElsewhere: In["isElsewhere"] = () => false,
): readonly Look[] {
  const usual: Look = { says: "", open: [], states: NO_STATES };
  const start = needs(tree, page);
  const within = { tree, isElsewhere };
  const found = [...statesOf(within, start, usual), ...foundIn(within, start, usual)];
  const all = found
    .reduce<readonly Found[]>((so, one) => merged(tree, so, one), [])
    .filter(({ isGuest }) => !isGuest);
  return [usual, ...all.map((one) => named(tree, one, all))];
}
const foundIn = (within: In, { inside }: Needed, from: Look): readonly Found[] =>
  inside.flatMap((one) => foundOf(within, one, from));

function foundOf(within: In, one: Needed, from: Look): readonly Found[] {
  const { tree, isElsewhere } = within;
  const { path, box } = one.entry;
  if (isElsewhere(writtenAt(tree, path))) {
    return guestsOf(within, one, from);
  }
  // One sees something in a state only when the box around it is in that one.
  const here: Look = { ...from, states: both(from.states, seeing(tree, NO_STATES, path)) };
  if (one.group !== "on top") {
    // Each row of a list shows another state already.
    const states = one.group === "rows" ? [] : statesOf(within, one, here);
    return [...states, ...foundIn(within, one, here)];
  }
  const open: Look = { ...here, open: [...from.open, path] };
  return [
    ...(isInState(tree, box) ? [] : [{ ...open, says: box.name, of: [path], isGuest: false }]),
    ...statesOf(within, one, open),
    ...foundIn(within, one, open),
  ];
}
/**
 * What a part that has its looks somewhere else brings along: the states of whatever one sees in it, for a page that is in the
 * same one. So on a page for somebody who is signed out, the sidebar says so, too.
 */
function guestsOf(within: In, one: Needed, from: Look): readonly Found[] {
  const { group, entry, inside } = one;
  const isSeen = seeing(within.tree, from.states, entry.path) === from.states;
  if (!isSeen || group === "rows" || group === "on top") {
    return [];
  }
  const own = statesOf(within, one, from).map((found) => ({ ...found, isGuest: true }));
  return [...own, ...inside.flatMap((kid) => guestsOf(within, kid, from))];
}
function statesOf({ tree }: In, { entry, states }: Needed, from: Look): readonly Found[] {
  const at = writtenAt(tree, entry.path);
  const usual = stateNow(tree, from.states, at);
  return states
    .filter((says) => says !== usual)
    .map((says) => ({
      ...{ ...from, says, of: [at], isGuest: false },
      states: choose(tree, from.states, at, says),
    }));
}
const both = (one: States, other: States): States =>
  other.size === 0 ? one : new Map([...one, ...other]);
/** Two boxes with the same state are in it together, such as two lists that are loading, unless one hides the other. */
function merged(tree: Tree, all: readonly Found[], next: Found): readonly Found[] {
  const isLike = ({ says, open }: Found): boolean =>
    says === next.says && open.at(-1) === next.open.at(-1);
  for (const one of all.filter(isLike)) {
    // Whoever has it as a look of its own gives it the name.
    const [first, second] = one.isGuest ? [next, one] : [one, next];
    const [states, of] = [both(one.states, next.states), [...first.of, ...second.of]];
    const isSame = [...next.states].every(
      ([path, { is }]) => (one.states.get(path)?.is ?? is) === is,
    );
    // When one sees a box already, that takes no other state.
    if (isSame && of.every((path) => seeing(tree, states, path) === states)) {
      const together = { ...first, of, states, isGuest: second.isGuest && first.isGuest };
      // It stands where that one is.
      return first === one
        ? all.map((each) => (each === one ? together : each))
        : [...all.filter((each) => each !== one), together];
    }
  }
  return [...all, next];
}
/**
 * Where several of them have the same word, each also says of which box, and with as much of its address as that takes. Nobody
 * knows a row or a column that nobody has drawn.
 */
function named(tree: Tree, found: Found, all: readonly Found[]): Look {
  const waysOf = ({ says, of: [at = ""] }: Found): readonly string[] => [
    ...[says, `${nameIn(drawnAt(tree, at))}: ${says}`, `${short(tree, at)}: ${says}`],
  ];
  const others = all.filter((one) => one !== found).map(waysOf);
  const own = waysOf(found);
  const says = own.find((way) => !others.some((ways) => ways.includes(way))) ?? own.at(-1) ?? "";
  const { of: _of, isGuest: _isGuest, ...look } = found;
  return { ...look, says };
}
function drawnAt(tree: Tree, path: string): string {
  const box = entryAt(tree, path)?.box;
  return box && isUndrawn(box) && path.includes(".") ? drawnAt(tree, around(path)) : path;
}
