// The boxes of a screen, or of one row, before they stand in line: which of them is in which one, what lies over what, and
// what stands at another box. page.ts makes its list of them.
import { find, join, partOf, whole } from "#bones/address";
import type { Needed } from "#bones/needs";
import type { Way } from "#bones/place";
import { asIn, type Inner, insideAs } from "#bones/shown-as";
import type { Box, Entry, Near, Side, Tree } from "#bones/tree";

/** A box while the list is made. */
export interface Node {
  readonly box: Box;
  /** The same with all that it has from the part that it repeats. */
  readonly whole: Box;
  /** The states that count in there, whatever code says. */
  readonly as: readonly string[];
  /** Some of those are its own, so it's always in them. */
  isSet: boolean;
  /** It's only there in a state, but always in that one here. */
  readonly isAlways: boolean;
  readonly needed: Needed | undefined;
  readonly scope: number;
  /** The one it's written in. */
  readonly within?: Node | undefined;
  readonly inside: Node[];
  /** What lies over it, wherever that is written. */
  readonly over: Node[];
  /** The one that it lies over itself, if it does. */
  carrier?: Node;
  /** The boxes that it stands at. */
  readonly beside: { readonly near: Near; readonly to: Found }[];
  /** Its number in the list, once it has one. */
  at: number;
}
/** A box on this page. One in the rows of a list is known by that list, and by the names on the way to it in a row. */
export interface Found {
  readonly node: Node;
  readonly names: readonly string[];
}

export interface Read {
  readonly nodes: readonly [Node, ...Node[]];
  /** The objects of `fill`, each after the one it stands in. */
  readonly objects: readonly { readonly up: number; readonly key: string; readonly node: Node }[];
  /** Whatever stands at another box. A menu at a box in another menu comes after that one. */
  readonly standing: readonly Node[];
}
/** `as` says which states count around the first box: it can be a row in a part that one always sees in one of them. */
export function read(
  tree: Tree,
  first: Box,
  code: Needed | undefined,
  as: readonly string[] = [],
): Read {
  const { nodes, objects } = written(tree, first, code, as);
  const [root, ...others] = nodes;
  const tops = others.filter((node) => node.whole.over !== undefined);
  for (const node of tops) {
    const { node: under } = nodeAt(tree, nodes, node, node.whole.over ?? "") ?? {};
    // What it lies over can be on another page only. Or, with parts used again, in itself. Then the page carries it.
    node.carrier = under && canCarry(under) && !isIn(under, node) ? under : root;
    node.carrier.over.push(node);
  }
  for (const node of tops) {
    // When two of them would each get their place from the other, only the first one does.
    const beside = besideOf(tree, nodes, node).filter(({ to }) => !needs(to.node, node));
    node.beside.push(...beside);
  }
  const standing = tops.filter(({ beside }) => beside.length > 0);
  for (const { over } of standing.length > 0 ? nodes : []) {
    over.splice(0, over.length, ...inTurn(over));
  }
  return { nodes, objects, standing: inTurn(standing) };
}
/** The boxes in the order in which they're written, and which of them have an object of their own. */
function written(
  tree: Tree,
  first: Box,
  code: Needed | undefined,
  around: readonly string[],
): Omit<Read, "standing"> {
  const start = { box: first, whole: whole(tree, first), isAlways: false };
  const root: Node = { ...fresh(start, around), needed: code, scope: 0 };
  const nodes: [Node, ...Node[]] = [root];
  const objects = [{ up: -1, key: "", node: root }];
  const walk = (node: Node, known: readonly Needed[]): void => {
    const { all, isSet } = insideAs(tree, node.box, node.as);
    node.isSet = isSet;
    for (const one of all) {
      const needed = known.find(({ entry }) => entry.box === one.box);
      const isOwn = needed?.group === "part" || needed?.group === "on top";
      const scope = isOwn ? objects.length : node.scope;
      const kid: Node = { ...fresh(one, node.as), needed, scope, within: node };
      nodes.push(kid);
      if (isOwn) {
        objects.push({ up: node.scope, key: needed.key, node: kid });
      }
      if (kid.whole.over === undefined) {
        node.inside.push(kid);
      }
      if (!isList(kid)) {
        walk(kid, isOwn ? needed.inside : known);
      }
    }
  };
  walk(root, code?.inside ?? []);
  return { nodes, objects };
}
/** Whether code gives it rows. */
export const isList = ({ needed }: Node): boolean => needed?.group === "rows";
const fresh = (
  one: Inner,
  around: readonly string[],
): Omit<Node, "needed" | "scope" | "within" | "carrier"> => ({
  ...{ ...one, as: asIn(one.whole, around), isSet: false },
  inside: [],
  over: [],
  beside: [],
  at: -1,
});

// --- which box an address means here

/** Something can lie over a screen and over a plain box. A button has no place for it, and neither has a whole list. */
const canCarry = (node: Node): boolean =>
  (node.whole.kind === undefined || node.whole.kind === "screen") && !isList(node);
/** Whether a box is this other one, or is in it or on top of it, however deep. */
export function isIn(node: Node, outer: Node): boolean {
  let at: Node | undefined = node;
  while (at && at !== outer) {
    at = at.carrier ?? at.within;
  }
  return at === outer;
}
/** Whether a box gets its place from this other one, over however many others. */
function needs(node: Node, other: Node): boolean {
  const all = new Set([node]);
  for (const { within, carrier, beside } of all) {
    for (const next of [within, carrier, ...beside.map(({ to }) => to.node)]) {
      if (next) {
        all.add(next);
      }
    }
  }
  return all.has(other);
}

/** The box at an address, as it is on this page. On another screen, that can be a part which is used again here. */
export function nodeAt(
  tree: Tree,
  nodes: readonly Node[],
  from: Node,
  address: string,
): Found | undefined {
  const names: string[] = [];
  for (let entry: Entry | undefined = find(tree, address); entry; entry = entry.parent) {
    const { box } = entry;
    const part = partOf(tree, box);
    const all = nodes.filter((one) => one.box === box || partOf(tree, one.box) === part);
    const node = nearest(from, all, entry);
    if (node) {
      return names.length === 0 || isList(node) ? { node, names } : undefined;
    }
    names.unshift(box.name);
  }
  return undefined;
}
/**
 * When a part is on a page twice, whatever is in it means the boxes of its own one. And whatever isn't means the box at this
 * address itself, or else the first one that shows it.
 */
function nearest(from: Node, all: readonly Node[], { path, box }: Entry): Node | undefined {
  const best = (some: readonly Node[]): Node | undefined =>
    some.find((one) => pathOf(one) === path) ?? some.find((one) => one.box === box) ?? some[0];
  for (let around = from.within; around && all.length > 1; around = around.within) {
    const outer = around;
    const near = best(all.filter((one) => isIn(one, outer)));
    if (near) {
      return near;
    }
  }
  return best(all);
}
/** Where one sees a box. What is in a borrowed part has such a path as well, but no address that anybody could say. */
export const pathOf = ({ within, box: { name } }: Node): string =>
  within ? join(pathOf(within), name) : name;

// --- what stands at another box

/** Depth is something else. Only these four are places on a page. */
const WAYS: Readonly<Partial<Record<Side, readonly [way: Way, isAfter: boolean]>>> = {
  "left of": [0, false],
  "right of": [0, true],
  above: [1, false],
  below: [1, true],
};
/** Which way it is from a box to its side, and whether that comes after the box. */
export const wayTo = (side: Side): readonly [way: Way, isAfter: boolean] | undefined => WAYS[side];
/** Whether something on top stands at another box, and not in a corner of what it lies on. */
export const standsBeside = ({ over, near }: Box): boolean =>
  over !== undefined && near?.some(({ side }) => wayTo(side)) === true;
/** For each direction, the first one counts. One that isn't on this page can't say anything. */
function besideOf(tree: Tree, nodes: readonly Node[], node: Node): Node["beside"] {
  const known = new Set<Way>();
  return (node.whole.near ?? []).flatMap((near) => {
    const [way] = wayTo(near.side) ?? [];
    const to = way === undefined || known.has(way) ? undefined : nodeAt(tree, nodes, node, near.to);
    if (way === undefined || !to) {
      return [];
    }
    known.add(way);
    return [{ near, to }];
  });
}
/** What stands at a box in something else on top comes after that. So it's laid out after it, and lies over it. */
function inTurn(all: readonly Node[]): readonly Node[] {
  const [seen, done]: [Set<Node>, Node[]] = [new Set(), []];
  const add = (node: Node): void => {
    if (seen.has(node)) {
      return;
    }
    seen.add(node);
    const under = node.beside.map(({ to }) => to.node);
    for (const other of all.filter((one) => under.some((box) => isIn(box, one)))) {
      add(other);
    }
    done.push(node);
  };
  for (const node of all) {
    add(node);
  }
  return done;
}
