// How a hand's box gets the next free name when somebody else has taken it meanwhile, and how
// later changes in the same stroke follow that numbered name.
import { follow, mapBox, type Moved, now } from "#board/follow";
import type { Change, Did } from "#bones/act";
import { around, entryAt, join, nameIn } from "#bones/address";
import { change } from "#bones/change";
import { listIn } from "#bones/edit";
import type { WrongLine } from "#bones/text";
import type { Box, Tree } from "#bones/tree";

const isTaken = (list: readonly Box[], name: string, own?: Box): boolean =>
  list.some((one) => one !== own && one.name.toLowerCase() === name.toLowerCase());

/** The next name with a number that nobody has in any of these lists: "Box 2" after "Box". */
export function freeName(name: string, ...lists: readonly (readonly Box[])[]): string {
  const [, word = name, number = "1"] = /^(.*?)(?: (\d+))?$/.exec(name) ?? [];
  let next = name;
  for (let k = Number(number) + 1; lists.some((list) => isTaken(list, next)); k++) {
    next = `${word} ${k}`;
  }
  return next;
}

interface FitState {
  here: Tree;
  readonly changes: Change[];
  readonly did: Did[];
  readonly moved: Map<string, string>;
  readonly gave: Map<string, string>;
  readonly wrong: WrongLine[];
  /** Which change of the list this is about, from 1 on. */
  line: number;
}

function runFit(state: FitState, candidate: Change): boolean {
  const answer = change(state.here, [candidate]);
  if (answer.wrong.length > 0) {
    state.wrong.push(...answer.wrong.map(({ what }) => ({ line: state.line, what })));
    return false;
  }
  state.here = answer.tree;
  state.changes.push(candidate);
  state.did.push(...answer.did);
  for (const [was, to] of state.moved) {
    const further = now(to, answer.moved);
    if (further !== to) {
      state.moved.set(was, further);
    }
  }
  for (const [was, to] of answer.moved) {
    if (!state.moved.has(was)) {
      state.moved.set(was, to);
    }
  }
  return true;
}

/**
 * The same changes on a tree where somebody else has taken a name meanwhile: the box gets the
 * next number, and what comes later in the list follows. A hand is never told about names.
 */
export function fit(
  tree: Tree,
  list: readonly Change[],
  gave: Map<string, string> = new Map(),
): {
  readonly tree: Tree;
  readonly changes: Change[];
  readonly did: readonly Did[];
  readonly moved: Moved;
  /** Why some of it couldn't be done. */
  readonly wrong: readonly WrongLine[];
} {
  const state: FitState = {
    ...{ here: tree, changes: [], did: [], moved: new Map(), gave, wrong: [], line: 0 },
  };
  for (const raw of list) {
    state.line += 1;
    fitOne(state, raw);
  }
  const { here, changes, did, moved, wrong } = state;
  return { tree: here, changes, did, moved, wrong };
}
/** Whether this box is there. Without it, a change that needs it can't be done. */
function isThere(state: FitState, path: string): boolean {
  const isFound = path === "" || entryAt(state.here, path) !== undefined;
  if (!isFound) {
    state.wrong.push({ line: state.line, what: `no box is called "${path}"` });
  }
  return isFound;
}

function fitAdd(state: FitState, one: Extract<Change, { readonly do: "add" }>): void {
  const into = one.into ?? "";
  if (!isThere(state, into)) {
    return;
  }
  const siblings = listIn(state.here, into);
  const name = freeName(one.box.name, siblings);
  let { box: own, place } = one;
  if (name !== one.box.name) {
    const [from, to] = [join(into, one.box.name), join(into, name)];
    state.gave.set(from, to);
    // What lies on top of a new page still lies on that one, and not on the other page that took its name.
    const moved = new Map([[from, to]]);
    own = { ...mapBox(own, (address) => now(address, moved)), name };
    if (place === "first") {
      const [, base = one.box.name] = /^(.*?)(?: \d+)?$/.exec(one.box.name) ?? [];
      const prefix = base.toLowerCase();
      const twin = [...siblings]
        .reverse()
        .find(
          (box) =>
            box.name.toLowerCase() === prefix || box.name.toLowerCase().startsWith(`${prefix} `),
        );
      if (twin) {
        place = { after: join(into, twin.name) };
      }
    }
  }
  runFit(state, { ...one, box: own, ...(place !== undefined && { place }) });
}

function fitOne(state: FitState, raw: Change): void {
  const one = follow(raw, state.gave);
  if (one.do === "add") {
    fitAdd(state, one);
    return;
  }
  if (one.do !== "rename" && one.do !== "move") {
    runFit(state, one);
    return;
  }
  const spot = isThere(state, one.box) ? entryAt(state.here, one.box) : undefined;
  if (!spot) {
    return;
  }
  const home = around(spot.path);
  const others = listIn(state.here, home).filter((box) => box !== spot.box);
  if (one.do === "rename") {
    const name = freeName(one.name, others);
    if (name !== one.name) {
      state.gave.set(join(home, one.name), join(home, name));
    }
    runFit(state, { ...one, name });
    return;
  }
  fitMove(state, raw, one, spot.box, home, others);
}

function fitMove(
  state: FitState,
  raw: Change,
  one: Extract<Change, { readonly do: "move" }>,
  box: Box,
  home: string,
  others: readonly Box[],
): void {
  const into = one.into ?? home;
  if (!isThere(state, into)) {
    return;
  }
  const rawLeaf = raw.do === "move" ? nameIn(raw.box) : box.name;
  const target = listIn(state.here, into);
  if (into === home || !isTaken(target, box.name)) {
    if (runFit(state, one) && box.name !== rawLeaf) {
      state.gave.set(join(into, rawLeaf), join(into, box.name));
    }
    return;
  }
  const name = freeName(box.name, others, target);
  if (runFit(state, { do: "rename", box: one.box, name })) {
    state.gave.set(join(into, box.name), join(into, name));
    if (rawLeaf !== box.name) {
      state.gave.set(join(into, rawLeaf), join(into, name));
    }
    runFit(state, { ...one, box: join(home, name) });
  }
}
