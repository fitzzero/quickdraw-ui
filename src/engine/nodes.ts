// The boxes of a screen, or of one row, before they stand in line: which of them is in which one, what lies over what, and
// what stands at another box. page.ts makes its list of them.
import { find, join, partOf, whole } from "#bones/address";
import type { Needed } from "#bones/needs";
import type { Way } from "#bones/place";
import { asIn, hasIn, type Inner, insideAs } from "#bones/shown-as";
import {
  asOf,
  type Box,
  type Entry,
  isFilled,
  isMistake,
  isUsed,
  type Near,
  type Side,
  type Tree,
  WRONG,
} from "#bones/tree";
import type { Below } from "#engine/table";

/** A box while the list is made. */
export interface Node {
  readonly box: Box;
  /** The same with all that it has from the part that it repeats. */
  whole: Box;
  /** The states that count in there, whatever code says. */
  readonly as: readonly string[];
  /** The drawing has it only in these states, and here all of them always hold. */
  readonly always: readonly string[] | undefined;
  /** It's a field, and something is always wrong with it here. */
  isWrong: boolean;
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
  /** The field or the switch that this text is for. */
  field?: Node;
  /** Its number in the list, once it has one. */
  at: number;
  /** It's what scrolls below the head of a table. No drawing has this box. */
  readonly below?: Below;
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
  const { nodes: all, objects } = written(tree, first, code, as);
  const nodes = withoutLost(tree, all);
  const [root, ...others] = nodes;
  const tops = others.filter((node) => node.whole.over !== undefined);
  for (const node of tops) {
    const { node: under } = nodeAt(tree, nodes, node, node.whole.over ?? "") ?? {};
    // What it lies over can be on another page only. Or, with parts used again, in itself. Then the page carries it.
    node.carrier = under && canCarry(under) && !isIn(under, node) ? under : root;
    node.carrier.over.push(node);
  }
  /** The ones from which others get their place by now. */
  const used = new Set(others.flatMap(({ within, carrier }) => [within, carrier]));
  for (const node of tops) {
    for (const one of besideOf(tree, nodes, node)) {
      const { node: to } = one.to;
      // When two of them would each get their place from the other, only the first one does.
      if (to !== node && !(used.has(node) && needs(to, node))) {
        node.beside.push(one);
        used.add(to);
      }
    }
  }
  others.forEach((node) => aim(tree, nodes, node));
  const standing = tops.filter(({ beside }) => beside.length > 0);
  for (const { over } of standing.length > 0 ? nodes : []) {
    over.splice(0, over.length, ...inTurn(over));
  }
  return { nodes, objects, standing: inTurn(standing) };
}
/** Finds the field that a text is for. In the rows of a list, or on another page, nobody would know which one that is. */
function aim(tree: Tree, nodes: readonly Node[], node: Node): void {
  const { for: address } = node.whole;
  const found = address === undefined ? undefined : nodeAt(tree, nodes, node, address);
  if (found?.names.length === 0 && !isList(found.node)) {
    const { node: field } = found;
    node.field = field;
    // Where a page always shows a form like that, it's wrong as soon as a text in there can say what.
    field.isWrong ||= isMistake(node.whole) && field.as.includes(WRONG);
  }
}
/**
 * No page has more. A part can show another one ten times, and that one the next, so a few lines could be more than any
 * computer has room for. A board refuses that before. This is for a drawing that comes another way, and shows a part of it.
 */
const MOST = 20_000;
/** The boxes in the order in which they're written, and which of them have an object of their own. */
function written(
  tree: Tree,
  first: Box,
  code: Needed | undefined,
  around: readonly string[],
): Omit<Read, "standing"> {
  const all = whole(tree, first);
  const start = { box: first, whole: all, as: asIn(all, around), always: undefined };
  const root: Node = { ...fresh(start), needed: code, scope: 0 };
  const nodes: [Node, ...Node[]] = [root];
  const objects = [{ up: -1, key: "", node: root }];
  const walk = (node: Node, known: readonly Needed[]): void => {
    for (const one of insideAs(tree, node.box, node.as).all) {
      if (nodes.length >= MOST) {
        return;
      }
      const needed = known.find(({ entry }) => entry.box === one.box);
      const isOwn = needed?.group === "part" || needed?.group === "on top";
      const scope = isOwn ? objects.length : node.scope;
      const kid: Node = { ...fresh(one), needed, scope, within: node };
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
const fresh = (one: Inner): Omit<Node, "needed" | "scope"> => ({
  ...one,
  isWrong: isFilled(one.whole.kind) && asOf(one.whole).includes(WRONG),
  inside: [],
  over: [],
  beside: [],
  at: -1,
});

// --- what somebody can do in there

/** Whether somebody can use a box, or something that one sees in it. A button can be a part from elsewhere. */
export const canBeUsed = (tree: Tree, node: Node): boolean =>
  hasIn(tree, node, ({ kind }) => isUsed(kind));
/** Such as pressing a button. And code can let somebody press each row of a list. */
export const hasSomethingToDo = (tree: Tree, menu: Node): boolean =>
  hasIn(tree, menu, ({ kind, many }) => isUsed(kind) || (many === true && kind === undefined));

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

const grouped = new WeakMap<readonly Node[], ReadonlyMap<Box, readonly Node[]>>();
/** The boxes of a page by the part that each of them is or repeats. So nobody goes through all of them for each address. */
function byPart(tree: Tree, nodes: readonly Node[]): ReadonlyMap<Box, readonly Node[]> {
  const before = grouped.get(nodes);
  if (before) {
    return before;
  }
  const all = new Map<Box, Node[]>();
  for (const node of nodes) {
    const part = partOf(tree, node.box);
    const others = all.get(part);
    if (others) {
      others.push(node);
    } else {
      all.set(part, [node]);
    }
  }
  grouped.set(nodes, all);
  return all;
}
/** The box at an address, as it is on this page. On another screen, that can be a part which is used again here. */
export function nodeAt(
  tree: Tree,
  nodes: readonly Node[],
  from: Node,
  address: string,
): Found | undefined {
  const found = lookFor(tree, nodes, from, address);
  return found === "never" ? undefined : found;
}
/** One never sees it when the part that it stands in is here, but without it, because that always is in another state. */
function lookFor(
  tree: Tree,
  nodes: readonly Node[],
  from: Node,
  address: string,
): Found | "never" | undefined {
  const all = byPart(tree, nodes);
  const names: string[] = [];
  const own = partFor(tree, all, from, address);
  for (let entry: Entry | undefined = find(tree, address); entry; entry = entry.parent) {
    const those = all.get(partOf(tree, entry.box)) ?? [];
    // The same part can be here once more. But that is another one.
    const node = nearest(from, own ? those.filter((one) => isWrittenIn(one, own)) : those, entry);
    if (node) {
      return names.length === 0 || isList(node) ? { node, names } : "never";
    }
    names.unshift(entry.box.name);
  }
  return undefined;
}
/** The part in which an address means something for this box: the one around it, or else the nearest one that is always in one state. */
function partFor(
  tree: Tree,
  all: ReturnType<typeof byPart>,
  from: Node,
  address: string,
): Node | undefined {
  let part: Node | undefined;
  for (let entry: Entry | undefined = find(tree, address); entry; entry = entry.parent) {
    for (let around = from.within; around; around = around.within) {
      if (partOf(tree, around.box) === entry.box) {
        return around;
      }
    }
    part = nearest(from, all.get(partOf(tree, entry.box)) ?? [], entry);
  }
  return part && part.as.length > 0 ? part : undefined;
}
function isWrittenIn(node: Node, outer: Node): boolean {
  let at: Node | undefined = node;
  while (at && at !== outer) {
    at = at.within;
  }
  return at === outer;
}
/** What something on top needs: the box that it lies over, and those at which it stands. */
const neededBy = ({ over, near = [] }: Box): readonly string[] =>
  over === undefined ? [] : [over, ...near.flatMap(({ side, to }) => (wayTo(side) ? to : []))];
/** Without a menu whose button one never sees here, and without all that needs that menu. */
function withoutLost(tree: Tree, nodes: Read["nodes"]): Read["nodes"] {
  // Only a part that is always in one state can lack a box. So that's for nearly no page.
  if (nodes.every(({ as }) => as.length === 0)) {
    return nodes;
  }
  const lost = new Set<Node>();
  const along = new Map<Node, Node[]>(nodes.map((node) => [node, []]));
  for (const node of nodes) {
    const needed = neededBy(node.whole).map((to) => lookFor(tree, nodes, node, to));
    if (needed.includes("never")) {
      lost.add(node);
    }
    const all = needed.flatMap((one) => (typeof one === "object" ? one.node : []));
    [...(node.within ? [node.within] : []), ...all].forEach((one) => along.get(one)?.push(node));
  }
  for (const node of lost) {
    along.get(node)?.forEach((one) => lost.add(one));
  }
  const [root, ...others] = nodes;
  return [root, ...others.filter((node) => !lost.has(node))];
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
  const turns = new Map(all.map((node, turn) => [node, turn]));
  /** Those of them that hold a box at which this one stands, or are it. */
  const under = ({ beside }: Node): readonly Node[] => {
    const found = new Map<number, Node>();
    for (const { to } of beside) {
      for (let one: Node | undefined = to.node; one; one = one.carrier ?? one.within) {
        const turn = turns.get(one);
        if (turn !== undefined) {
          found.set(turn, one);
        }
      }
    }
    return [...found].sort(([a], [b]) => a - b).map(([, one]) => one);
  };
  const add = (node: Node): void => {
    if (seen.has(node)) {
      return;
    }
    seen.add(node);
    under(node).forEach(add);
    done.push(node);
  };
  all.forEach(add);
  return done;
}
