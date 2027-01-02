// What a part or a page can look like: as usual, and once more for every other state of something in it, and for whatever
// can lie on top. Never every combination, or nobody would look at all of them.
import { chooseAll, NO_STATES, seeing, type States, statesNow } from "#board/states";
import { around, entryAt, find, join, nameIn, short, whole, writtenAt } from "#bones/address";
import { USUAL } from "#lab/address";
import { isUndrawn } from "#bones/names";
import { type Needed, needs } from "#bones/needs";
import { asIn, insideAs } from "#bones/shown-as";
import { isSame, statesTogether, type Tree, WRONG } from "#bones/tree";
import { lostOn } from "#engine/lost";
import { hasSearchList, isInState, keptAt, SEARCH_STATES } from "#twin/sample";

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
  /** Whether the page always shows that box in the same state, wherever it does. So nobody has to look at it like that. */
  readonly isSet: (path: string) => boolean;
  /** What nobody can open there. */
  readonly lost: ReadonlySet<Needed>;
  /** Whether these looks are for the parts shelf of a board, where no code opens a search list. */
  readonly onBoard: boolean;
}
/** A state of one box or of several, or something on top. */
interface Found extends Look {
  /** The addresses of those boxes. */
  readonly of: readonly string[];
  /** All of them have their looks somewhere else. So this one only goes along with another one. */
  readonly isGuest: boolean;
  /** An open, empty, or waiting popup of one search choice, which never opens beside another one. */
  readonly isSearch?: boolean;
}
/** All of them, the usual one first. */
export function looksOf(
  tree: Tree,
  page: string,
  isElsewhere: In["isElsewhere"] = () => false,
  onBoard = false,
): readonly Look[] {
  const usual: Look = { says: "", open: [], states: NO_STATES };
  const start = needs(tree, page);
  const set = setOn(tree, page);
  const isSet = (path: string): boolean => set.get(path) === true;
  const within: In = { tree, isElsewhere, isSet, lost: lostOn(tree, page), onBoard };
  const found = [...statesOf(within, start, usual), ...foundIn(within, start, usual)];
  const all = found
    .reduce<readonly Found[]>((so, one) => merged(within, so, one), [])
    .filter(({ isGuest }) => !isGuest);
  return [usual, ...all.map((one) => named(tree, one, all))];
}
/**
 * Whether some states always hold in a box on a page, by where that is written. The page can show the same one as usual as well, and then
 * somebody can look at it there.
 */
function setOn(tree: Tree, page: string): ReadonlyMap<string, boolean> {
  const [set, seen] = [new Map<string, boolean>(), new Set<string>()];
  const go = (path: string, outer: readonly string[]): void => {
    const [at, as] = [writtenAt(tree, path), asIn(whole(tree, find(tree, path).box), outer)];
    const key = [at, ...as].join("\n");
    if (!seen.has(key)) {
      seen.add(key);
      const { all, now } = insideAs(tree, find(tree, at).box, as);
      set.set(at, now.length > 0 && set.get(at) !== false);
      all.forEach(({ box }) => go(join(at, box.name), as));
    }
  };
  go(page, []);
  return set;
}
const foundIn = (within: In, { inside }: Needed, from: Look): readonly Found[] =>
  inside.flatMap((one) => (within.lost.has(one) ? [] : foundOf(within, one, from)));

function foundOf(within: In, one: Needed, from: Look): readonly Found[] {
  const { tree, isElsewhere, isSet } = within;
  const { path, box } = one.entry;
  // What is wrong with a field is said beside it. So that look belongs to whatever is around the field.
  if (isElsewhere(one.canBeWrong ? around(path) : writtenAt(tree, path))) {
    return guestsOf(within, one, from);
  }
  // One sees something in a state only when the box around it is in that one.
  const here: Look = { ...from, states: both(from.states, seeing(tree, NO_STATES, path, isSet)) };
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
  const [{ group, entry, inside }, { tree, isSet }] = [one, within];
  const isSeen = seeing(tree, from.states, entry.path, isSet) === from.states;
  if (!isSeen || group === "rows" || group === "on top") {
    return [];
  }
  const own = statesOf(within, one, from).map((found) => ({ ...found, isGuest: true }));
  return [...own, ...inside.flatMap((kid) => guestsOf(within, kid, from))];
}
/**
 * Something can be there only while two of them hold, such as the words "The server is slow". So a look isn't one state, but
 * all that it takes to see something: "loading" for the gray lines, and "loading, slow" for them and these words.
 */
function statesOf({ tree, onBoard }: In, one: Needed, from: Look): readonly Found[] {
  const { box, states, canBeWrong } = one;
  const at = keptAt(tree, one);
  const usual = statesNow(tree, from.states, at);
  // A page can always show a part in the same state. Then there's nothing else to see of it here.
  const inside = states.length === 0 ? [] : (box.inside ?? []).map((kid) => whole(tree, kid));
  const toFound = (all: readonly string[], isSearch = false): Found => ({
    ...{ ...from, says: all.join(", "), of: [at], isGuest: false, ...(isSearch && { isSearch }) },
    states: chooseAll(tree, from.states, at, all),
  });
  const drawn = statesTogether(inside)
    .filter((all) => !isSame(all, usual))
    .map((all) => toFound(all));
  const search = !onBoard && hasSearchList(one) ? SEARCH_STATES.map((s) => toFound([s], true)) : [];
  const wrong = canBeWrong && !isSame([WRONG], usual) ? [toFound([WRONG])] : [];
  return [...drawn, ...search, ...wrong];
}
const both = (one: States, other: States): States =>
  other.size === 0 ? one : new Map([...one, ...other]);
/** Two boxes with the same state are in it together, such as two lists that are loading, unless one hides the other. */
function merged({ tree, isSet }: In, all: readonly Found[], next: Found): readonly Found[] {
  if (next.isSearch) {
    return [...all, next];
  }
  const isLike = ({ says, open, isSearch }: Found): boolean =>
    !isSearch && says === next.says && open.at(-1) === next.open.at(-1);
  for (const one of all.filter(isLike)) {
    // Whoever has it as a look of its own gives it the name.
    const [first, second] = one.isGuest ? [next, one] : [one, next];
    const [states, of] = [both(one.states, next.states), [...first.of, ...second.of]];
    const isAlike = [...next.states].every(([path, shown]) =>
      isSame(one.states.get(path) ?? shown, shown),
    );
    // When one sees a box already, that takes no other state.
    if (isAlike && of.every((path) => seeing(tree, states, path, isSet) === states)) {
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
  const { of: _of, isGuest: _isGuest, isSearch: _isSearch, ...look } = found;
  return { ...look, says };
}
function drawnAt(tree: Tree, path: string): string {
  const box = entryAt(tree, path)?.box;
  return box && isUndrawn(box) && path.includes(".") ? drawnAt(tree, around(path)) : path;
}
