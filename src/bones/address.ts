// Addresses: how a name finds its box, and how short an address can be.
import { type Around, onPage } from "#bones/on-page";
import { afterFew, remembered } from "#bones/remembered";
import { type Arrow, type Box, entriesOf, type Entry, type Tree } from "#bones/tree";

/** Whether the box at this path is that other one, or inside it. */
export const isIn = (path: string, outer: string): boolean =>
  path === outer || path.startsWith(`${outer}.`);
/** The address of a box, from the one it's in and its name. "" is the top level. */
export const join = (into: string, name: string): string =>
  into === "" ? name : `${into}.${name}`;
/** The last name of an address, which is the name of its box. */
export const nameIn = (address: string): string => address.slice(address.lastIndexOf(".") + 1);
/** The address of the box around this one. "" is the top level. */
export const around = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf(".")));

/** What an arrow is called, by the addresses of its two boxes. No box can have such a name. */
export const arrowName = ({ from, to }: Pick<Arrow, "from" | "to">): string => `${from} -> ${to}`;
export const arrowAt = ({ arrows }: Tree, name: string | undefined): Arrow | undefined =>
  arrows.find((one) => arrowName(one) === name);
/** Its name when the boxes have other addresses now. With the address of a single box, it's that one. */
export const arrowNow = (name: string, to: (path: string) => string): string =>
  name
    .split(" -> ")
    .map((path) => to(path))
    .join(" -> ");

/** Nobody draws this deep. But somebody can write it, and then nothing shall break. */
export const DEEPEST = 100;
/** Why a box can't be on this level, if it can't. One at the top is on level 0. */
export const wrongLevel = (level: number): string | undefined =>
  level < DEEPEST ? undefined : `a drawing is at most ${DEEPEST} levels deep`;

let pageBoxes: Tree["boxes"] | undefined;
let pageMap: Map<string, Box> | undefined;
/** The page that a whole address begins with. */
function pageOf({ boxes }: Tree, path: string): Box | undefined {
  const dot = path.indexOf(".");
  const first = dot < 0 ? path : path.slice(0, dot);
  if (boxes.length <= 32) {
    return boxes.find(({ name }) => name === first);
  }
  if (boxes !== pageBoxes) {
    pageBoxes = boxes;
    pageMap = new Map();
    for (const box of boxes) {
      if (!pageMap.has(box.name)) {
        pageMap.set(box.name, box);
      }
    }
  }
  return pageMap?.get(first);
}
/** The implicit Option and Options entries of a choice, remembered on its page so every lookup gets the same object. */
const options = remembered((): Map<string, Entry> => new Map());
function optionIn(page: Box, parent: Entry, name: "Option" | "Options"): Entry {
  const own = options(page);
  const path = `${parent.path}.${name}`;
  let found = own.get(path);
  if (!found) {
    const box: Box =
      name === "Options"
        ? { name, over: page.name, scrolls: true }
        : { name, kind: parent.box.several ? "tick" : "toggle", many: true };
    found = { box, path, parent };
    own.set(path, found);
  }
  return found;
}

/** The box at exactly this address. A short one finds nothing here, so it can't find another box. */
export function entryAt(tree: Tree, path: string): Entry | undefined {
  const page = pageOf(tree, path);
  return page ? onPage(page).at(path) : undefined;
}
/** The box at this address and everything in it, in order. */
export function entriesIn(tree: Tree, path: string): readonly Entry[] {
  const page = pageOf(tree, path);
  return page ? onPage(page).within(path) : [];
}

/** The boxes of a page by their names. Whoever has whole addresses never needs these. */
const byName = afterFew((page): ReadonlyMap<string, readonly Entry[]> => {
  const all = new Map<string, Entry[]>();
  for (const entry of entriesOf(page)) {
    const others = all.get(entry.box.name);
    if (others) {
      others.push(entry);
    } else {
      all.set(entry.box.name, [entry]);
    }
  }
  return all;
});
/** Whether something stands in boxes with these names, one in the other. There can be others in between. */
function isUnder(home: Around | undefined, names: readonly string[]): boolean {
  let left = names.length;
  for (let one = home; one && left > 0; one = one.parent) {
    left -= one.box.name === names[left - 1] ? 1 : 0;
  }
  return left === 0;
}
/** The boxes an address fits, one after another, so that nobody has to look at more than needed. */
export function* fits(tree: Tree, address: string): Generator<Entry> {
  const outer = address.split(".");
  const last = outer.pop() ?? "";
  for (const page of tree.boxes) {
    const all = byName(page);
    if (!all) {
      yield* onPage(page).those(({ name }, home) => name === last && isUnder(home, outer));
      continue;
    }
    for (const entry of all.has(outer[0] ?? last) ? (all.get(last) ?? []) : []) {
      if (isUnder(entry.parent, outer)) {
        yield entry;
      }
    }
  }
}
/** The one that holds all the others. When it's among them, it's the one that is meant. */
export const outerOf = (all: readonly Entry[]): Entry | undefined =>
  all.find(({ path }) => all.every((other) => isIn(other.path, path)));

/** The one box an address means, or a sentence that says why there is none. */
export function seek(tree: Tree, address: string): Entry | string {
  const exact = entryAt(tree, address);
  if (exact) {
    return exact;
  }
  const all = [...fits(tree, address)];
  const paths = all.map(({ path }) => path).join(", ");
  const why =
    paths === ""
      ? `no box is called "${address}"`
      : `"${address}" fits ${all.length} boxes: ${paths}`;
  return outerOf(all) ?? why;
}

/** The one box an address means. Throws when it fits none, or more than one. */
export function find(tree: Tree, address: string): Entry {
  const found = seek(tree, address);
  if (typeof found === "string") {
    throw new Error(found);
  }
  return found;
}
const isOptionName = (name: string | undefined): name is "Option" | "Options" =>
  name === "Option" || name === "Options";
function optionAt(tree: Tree, path: string): Entry | undefined {
  const last = nameIn(path);
  if (!isOptionName(last) || !path.includes(".")) {
    return undefined;
  }
  const page = pageOf(tree, path);
  const parent = page && onPage(page).at(around(path));
  return page && parent?.box.kind === "choice" ? optionIn(page, parent, last) : undefined;
}
function* optionFits(tree: Tree, address: string): Generator<Entry> {
  const outer = address.split(".");
  const last = outer.pop();
  if (!isOptionName(last)) {
    return;
  }
  for (const page of tree.boxes) {
    for (const parent of onPage(page).those(({ kind }) => kind === "choice")) {
      if (isUnder(parent, outer)) {
        yield optionIn(page, parent, last);
      }
    }
  }
}
/** The one box an address means in a look, where `<Choice>.Option` dresses the options of a choice. */
export function findForLook(tree: Tree, address: string): Entry {
  const real = seek(tree, address);
  if (typeof real !== "string" || fits(tree, address).next().done !== true) {
    return find(tree, address);
  }
  const exact = optionAt(tree, address);
  if (exact) {
    return exact;
  }
  const all = [...optionFits(tree, address)];
  const found = outerOf(all);
  if (found) {
    return found;
  }
  const paths = all.map(({ path }) => path).join(", ");
  throw new Error(paths === "" ? real : `"${address}" fits ${all.length} boxes: ${paths}`);
}

/**
 * The shortest address that still means the box at this path. A part used again also names its screen. A path can also lead to no
 * box of the drawing, because what is in such a part stands only once in there. Then it's the shortest one that means no other box.
 */
export function short(tree: Tree, path: string, withScreen = false): string {
  const names = path.split(".");
  const last = names.pop() ?? path;
  const longer = names.map((name) => `${name}.${last}`);
  const tries = [...(withScreen ? longer.slice(0, 1) : []), last, ...longer.reverse()];
  // The name of a page has no shorter form. So nobody has to look through all the others for that.
  return tries.find((address) => last === path || isFor(tree, address, path)) ?? path;
}
/** Whether an address that fits this box means no other one. */
function isFor(tree: Tree, address: string, path: string): boolean {
  for (const other of fits(tree, address)) {
    if (!isIn(other.path, path)) {
      return false;
    }
  }
  return true;
}

/** For a box that repeats a part: the last one in that chain, and the box with all facts of the chain. */
type Chain = readonly [last: Box, whole: Box];
let chainBoxes: Tree["boxes"] | undefined;
let chains = new Map<Box, Chain>();
function follow(tree: Tree, box: Box): Chain {
  if (tree.boxes !== chainBoxes) {
    chainBoxes = tree.boxes;
    chains = new Map();
  }
  const cached = chains.get(box);
  if (cached) {
    return cached;
  }
  const way: Box[] = [];
  let one = box;
  while (one.same !== undefined && !chains.has(one)) {
    way.push(one);
    one = find(tree, one.same).box;
  }
  let [last, all] = chains.get(one) ?? [one, one];
  for (let k = way.length - 1; k >= 0; k -= 1) {
    const each = way[k] as Box;
    all = { ...all, ...each };
    chains.set(each, [last, all]);
  }
  return [last, all];
}
/** The part that a box repeats, or the box itself when it repeats none. */
export const partOf = (tree: Tree, box: Box): Box =>
  box.same === undefined ? box : follow(tree, box)[0];

/**
 * A box with all that is said about the part that it repeats, which can repeat another one. What it says itself counts
 * more. So it's there in the same state, it lies on top where that does, and there are many of it where there are of that.
 */
export const whole = (tree: Tree, box: Box): Box =>
  box.same === undefined ? box : follow(tree, box)[1];

/** What is inside a box, or inside the part it repeats. */
export const insideOf = (tree: Tree, box: Box): readonly Box[] => partOf(tree, box).inside ?? [];
/** Where the part stands that the box at this address repeats, or the box itself. */
export function partAt(tree: Tree, path: string, box: Box): string {
  let at = path;
  let current = box;
  while (current.same !== undefined) {
    const part = find(tree, current.same);
    at = part.path;
    current = part.box;
  }
  return at;
}
/** The same for an address alone. */
export const writtenAt = (tree: Tree, path: string): string =>
  partAt(tree, path, find(tree, path).box);
