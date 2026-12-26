// Addresses: how a name finds its box, and how short an address can be.
import { type Box, type Entry, entries, type Tree } from "#bones/tree";

const known = new WeakMap<Tree, ReadonlyMap<string, readonly Entry[]>>();

/** The boxes with this name. */
function called(tree: Tree, name: string): readonly Entry[] {
  let names = known.get(tree);
  if (!names) {
    names = byName(entries(tree));
    known.set(tree, names);
  }
  return names.get(name) ?? [];
}
function byName(list: readonly Entry[]): ReadonlyMap<string, readonly Entry[]> {
  const names = new Map<string, Entry[]>();
  for (const entry of list) {
    const others = names.get(entry.box.name);
    if (others) {
      others.push(entry);
    } else {
      names.set(entry.box.name, [entry]);
    }
  }
  return names;
}

/** Whether the box at this path is that other one, or inside it. */
export const isIn = (path: string, outer: string): boolean =>
  path === outer || path.startsWith(`${outer}.`);

/** Whether an address can mean the box at this path. It may leave out names in between. */
function means(path: string, address: string): boolean {
  const [have, want] = [path.split("."), address.split(".")];
  if (have.pop() !== want.pop()) {
    return false;
  }
  let next = 0;
  for (const name of have) {
    next += name === want[next] ? 1 : 0;
  }
  return next === want.length;
}

/** The boxes an address fits. When one of them holds all the others, only that one is meant. */
function fitting(tree: Tree, address: string): readonly Entry[] {
  const same = called(tree, address.slice(address.lastIndexOf(".") + 1));
  const exact = same.find(({ path }) => path === address);
  if (exact) {
    return [exact];
  }
  const fits = same.filter(({ path }) => means(path, address));
  const outer = fits.find(({ path }) => fits.every((other) => isIn(other.path, path)));
  return outer ? [outer] : fits;
}

/** The one box an address means, or a sentence that says why there is none. */
export function seek(tree: Tree, address: string): Entry | string {
  const [first, ...more] = fitting(tree, address);
  if (!first) {
    return `no box is called "${address}"`;
  }
  if (more.length === 0) {
    return first;
  }
  const paths = [first, ...more].map(({ path }) => path);
  return `"${address}" fits ${paths.length} boxes: ${paths.join(", ")}`;
}

/** The one box an address means. Throws when it fits none, or more than one. */
export function find(tree: Tree, address: string): Entry {
  const found = seek(tree, address);
  if (typeof found === "string") {
    throw new Error(found);
  }
  return found;
}

/** The shortest address that still means the box at this path. */
export function short(tree: Tree, path: string): string {
  const names = path.split(".");
  const last = names.pop() ?? path;
  const tries = [last, ...names.reverse().map((name) => `${name}.${last}`)];
  const fits = tries.find((address) => {
    const [first, ...more] = fitting(tree, address);
    return first?.path === path && more.length === 0;
  });
  return fits ?? path;
}

/** The part that a box repeats, or the box itself when it repeats none. */
export const partOf = (tree: Tree, box: Box): Box =>
  box.same === undefined ? box : partOf(tree, find(tree, box.same).box);

/** What is inside a box, or inside the part it repeats. */
export const insideOf = (tree: Tree, box: Box): readonly Box[] => partOf(tree, box).inside ?? [];
