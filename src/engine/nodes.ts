// The boxes of a screen, or of one row, before they stand in line: which of them is in which one, what lies over what, and
// what stands at another box. page.ts makes its list of them.
import { find, join, partOf, whole } from "#bones/address";
export { partOf } from "#bones/address";
import type { Needed } from "#bones/needs";
import type { Way } from "#bones/place";
import { asIn, hasIn, hasNamed, type Inner, insideAs } from "#bones/shown-as";
export { asIn, insideAs } from "#bones/shown-as";
export { isClosing } from "#bones/leads";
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
  /** Else it's only drawn for a state that never holds here, or it needs a box like that. */
  isThere: boolean;
  /** It's what scrolls below the head of a table. No drawing has this box. */
  readonly below?: Below;
  /** It's the implicit `<Choice>.Options` popup, its `<Choice>.Option` row list, or its status text. */
  readonly isOptions?: true | undefined;
  readonly isListOption?: true | undefined;
  readonly isOptionsStatus?: true | undefined;
  readonly choiceFor?: Node | undefined;
  readonly rowChoiceFor?: { readonly list: Node; readonly names: readonly string[] } | undefined;
  readonly addresses?: readonly string[] | undefined;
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
  /** What one never sees here, although nothing says so: a menu at a button that is only there in another state, with all that is in it. */
  readonly lost: readonly Node[];
}
/** `as` says which states count around the first box: it can be a row in a part that one always sees in one of them. */
export function read(
  tree: Tree,
  first: Box,
  code: Needed | undefined,
  as: readonly string[] = [],
  addExtra?: (root: Node, nodes: Node[]) => void,
): Read {
  const { nodes: all, never, objects } = written(tree, first, code, as);
  const { nodes: kept, lost } = withoutLost(tree, all, never);
  const nodes: [Node, ...Node[]] = [...kept];
  const byKnownPart = grouped.get(kept);
  if (byKnownPart) {
    grouped.set(nodes, byKnownPart);
  }
  const [root] = nodes;
  addExtra?.(root, nodes);
  const others = nodes.slice(1);
  const standing = connectTops(tree, nodes, root, others);
  others.forEach((node) => aim(tree, nodes, node));
  for (const { over } of standing.length > 0 ? nodes : []) {
    over.splice(0, over.length, ...inTurn(over));
  }
  return { nodes, objects, standing: inTurn(standing), lost };
}
function connectTops(
  tree: Tree,
  nodes: readonly Node[],
  root: Node,
  others: readonly Node[],
): readonly Node[] {
  const rawTops = others.filter((node) => node.whole.over !== undefined);
  const tops = [
    ...rawTops.filter((node) => node.isOptions),
    ...rawTops.filter((node) => !node.isOptions),
  ];
  for (const node of tops) {
    if (node.isOptions) {
      node.carrier = root;
      root.over.push(node);
      continue;
    }
    const { node: under } = nodeAt(tree, nodes, node, node.whole.over ?? "") ?? {};
    // What it lies over can be on another page only. Or, with parts used again, in itself. Then the page carries it.
    node.carrier = under && canCarry(under) && !isIn(under, node) ? under : root;
    node.carrier.over.push(node);
  }
  /** The ones from which others get their place by now. */
  const used = new Set(others.flatMap(({ within, carrier }) => [within, carrier]));
  for (const node of tops) {
    if (node.isOptions) {
      node.beside.forEach(({ to }) => used.add(to.node));
      continue;
    }
    for (const one of besideOf(tree, nodes, node)) {
      const { node: to } = one.to;
      // When two of them would each get their place from the other, only the first one does.
      if (to !== node && !(used.has(node) && needs(to, node))) {
        node.beside.push(one);
        used.add(to);
      }
    }
  }
  return tops.filter(({ beside }) => beside.length > 0);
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
type WalkFrame = [
  node: Node,
  known: readonly Needed[],
  all: readonly Inner[],
  never: readonly Inner[],
  at: number,
  neverAt: number,
];

function findNeeded(
  knownMaps: WeakMap<readonly Needed[], Map<Box, Needed>>,
  known: readonly Needed[],
  box: Box,
): Needed | undefined {
  if (known.length <= 16) {
    return known.find(({ entry }) => entry.box === box);
  }
  let map = knownMaps.get(known);
  if (!map) {
    map = new Map();
    for (const one of known) {
      if (!map.has(one.entry.box)) {
        map.set(one.entry.box, one);
      }
    }
    knownMaps.set(known, map);
  }
  return map.get(box);
}
const isOwnGroup = (needed: Needed | undefined): needed is Needed =>
  needed?.group === "part" || needed?.group === "on top";
function pushWalk(tree: Tree, node: Node, known: readonly Needed[], stack: WalkFrame[]): void {
  const { all, never } = insideAs(tree, node.box, node.as);
  stack.push([node, known, all, never, 0, 0]);
}
function stepNever(
  tree: Tree,
  top: WalkFrame,
  never: Node[],
  total: number,
  stack: WalkFrame[],
): void {
  const one = top[3][top[5]++] as Inner;
  const kid: Node = { ...fresh(one), needed: undefined, scope: 0, within: top[0], isThere: false };
  never.push(kid);
  if (total + 1 < MOST) {
    const kids = insideAs(tree, one.box, []).all;
    if (kids.length > 0) {
      stack.push([kid, [], [], kids, 0, 0]);
    }
  }
}
/** The boxes in the order in which they're written, and which of them have an object of their own. */
function written(
  tree: Tree,
  first: Box,
  code: Needed | undefined,
  around: readonly string[],
): Pick<Read, "nodes" | "objects"> & { readonly never: readonly Node[] } {
  const all = whole(tree, first);
  const start = { box: first, whole: all, as: asIn(all, around), always: undefined };
  const root: Node = { ...fresh(start), needed: code, scope: 0 };
  const nodes: [Node, ...Node[]] = [root];
  const never: Node[] = [];
  const objects = [{ up: -1, key: "", node: root }];
  const knownMaps = new WeakMap<readonly Needed[], Map<Box, Needed>>();
  const stack: WalkFrame[] = [];
  pushWalk(tree, root, code?.inside ?? [], stack);
  while (stack.length > 0 && nodes.length + never.length < MOST) {
    const top = stack[stack.length - 1] as WalkFrame;
    if (top[4] < top[2].length) {
      const one = top[2][top[4]++] as Inner;
      const needed = findNeeded(knownMaps, top[1], one.box);
      const isOwn = isOwnGroup(needed);
      const kid: Node = {
        ...fresh(one),
        needed,
        scope: isOwn ? objects.length : top[0].scope,
        within: top[0],
      };
      nodes.push(kid);
      if (isOwn) {
        objects.push({ up: top[0].scope, key: needed.key, node: kid });
      }
      if (kid.whole.over === undefined) {
        top[0].inside.push(kid);
      }
      if (!isList(kid) && nodes.length + never.length < MOST) {
        pushWalk(tree, kid, isOwn ? needed.inside : top[1], stack);
      }
      continue;
    }
    if (top[5] < top[3].length) {
      stepNever(tree, top, never, nodes.length + never.length, stack);
      continue;
    }
    stack.pop();
  }
  return { nodes, never, objects };
}
/** Whether code gives it rows. */
export const isList = ({ needed }: Node): boolean => needed?.group === "rows";
export const fresh = (one: Inner): Omit<Node, "needed" | "scope"> => ({
  ...one,
  isWrong: isFilled(one.whole.kind) && asOf(one.whole).includes(WRONG),
  inside: [],
  over: [],
  beside: [],
  at: -1,
  isThere: true,
});

// --- what somebody can do in there

/** Whether somebody can use a box, or something that one sees in it. A button can be a part from elsewhere. */
export const canBeUsed = (
  tree: Tree,
  node: Node,
  known?: Map<Box, Map<string, boolean>>,
): boolean => hasIn(tree, node, ({ kind }) => isUsed(kind), known);
/** Such as pressing a button. And code can let somebody press each row of a list. */
export const hasSomethingToDo = (
  tree: Tree,
  menu: Node,
  known?: Map<Box, Map<string, boolean>>,
): boolean =>
  hasIn(
    tree,
    menu,
    ({ kind, many }) => isUsed(kind) || (many === true && kind === undefined),
    known,
  );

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
/**
 * The boxes of a page by the part that each of them is or repeats, also those that are never there. So nobody goes through all of them
 * for each address.
 */
function byPart(
  tree: Tree,
  nodes: readonly Node[],
  never: readonly Node[] = [],
): ReadonlyMap<Box, readonly Node[]> {
  const before = grouped.get(nodes);
  if (before) {
    return before;
  }
  const all = new Map<Box, Node[]>();
  for (const node of [...nodes, ...never]) {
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
/** One never sees it when it's drawn here, but only for another state than the one that always holds. */
function lookFor(
  tree: Tree,
  nodes: readonly Node[],
  from: Node,
  address: string,
): Found | "never" | undefined {
  const all = byPart(tree, nodes);
  const names: string[] = [];
  const isSeen = (one: Node): boolean =>
    one.isThere && (names.length === 0 || (isList(one) && hasNamed(tree, one, names)));
  for (let entry: Entry | undefined = find(tree, address); entry; entry = entry.parent) {
    // A menu can show that part in itself, and that isn't what it stands at.
    const those = (all.get(partOf(tree, entry.box)) ?? []).filter(
      (one) => one.isThere || !isWrittenIn(one, from),
    );
    const best = nearest(from, those, entry);
    if (best && isSeen(best)) {
      return { node: best, names };
    }
    if (best) {
      const own = ownOf(tree, from, best, address);
      const others = those.filter((one) => isSeen(one) && (!own || isWrittenIn(one, own)));
      const node = nearest(from, others, entry);
      return node ? { node, names } : names.length === 0 || isList(best) ? "never" : undefined;
    }
    names.unshift(entry.box.name);
  }
  return undefined;
}
/**
 * When one never sees the box that an address means here, another one will do that stands in the same part as this one. That part can be
 * here once more, but what is in one of them never goes over to the other one. On the page itself, any will do.
 */
function ownOf(tree: Tree, from: Node, best: Node, address: string): Node | undefined {
  const way = new Set<Box>();
  for (let entry: Entry | undefined = find(tree, address); entry; entry = entry.parent) {
    way.add(entry.box);
  }
  const ancestors = new Set<Node>();
  for (let at: Node | undefined = best; at; at = at.within) {
    ancestors.add(at);
  }
  let own = from.within;
  while (own && !((own.box.same || way.has(own.box)) && ancestors.has(own))) {
    own = own.within;
  }
  return own;
}
function isWrittenIn(node: Node, outer: Node): boolean {
  let at: Node | undefined = node;
  while (at && at !== outer) {
    at = at.within;
  }
  return at === outer;
}
/** What something on top needs: the box that it lies over, and for each direction one of those that it can stand at. */
function neededBy({ over, near = [] }: Box): readonly (readonly string[])[] {
  const along = (way: Way): readonly string[] =>
    near.flatMap(({ side, to }) => (wayTo(side)?.[0] === way ? to : []));
  return over === undefined ? [] : [[over], along(0), along(1)];
}
/** Without a menu whose button one never sees here, and without all that needs that menu. */
function withoutLost(
  tree: Tree,
  nodes: Read["nodes"],
  never: readonly Node[],
): Pick<Read, "nodes" | "lost"> {
  // Only a part that is always in one state can lack a box. So that's for nearly no page.
  if (nodes.every(({ as }) => as.length === 0)) {
    return { nodes, lost: [] };
  }
  const all = byPart(tree, nodes, never);
  const [root, ...others] = nodes;
  const lost = new Set<Node>();
  const along = new Map<Node, Node[]>(nodes.map((node) => [node, []]));
  for (const node of others) {
    const needed = neededBy(node.whole).flatMap((some) => {
      const those = some.map((to) => lookFor(tree, nodes, node, to));
      return those.find((one) => typeof one === "object") ?? those.find(Boolean) ?? [];
    });
    if (needed.includes("never")) {
      lost.add(node);
    }
    const found = needed.flatMap((one) =>
      one === "never" || isWrittenIn(one.node, node) ? [] : one.node,
    );
    [node.within ?? root, ...found].forEach((one) => along.get(one)?.push(node));
  }
  for (const node of lost) {
    node.isThere = false;
    along.get(node)?.forEach((one) => lost.add(one));
  }
  const there: Read["nodes"] = [root, ...others.filter((node) => node.isThere)];
  grouped.set(there, all);
  return { nodes: there, lost: [...lost] };
}
/**
 * When a part is on a page twice, whatever is in it means the boxes of its own one. And whatever isn't means the box at this
 * address itself, or else the first one that shows it.
 */
function nearest(from: Node, all: readonly Node[], { path, box }: Entry): Node | undefined {
  const best = (some: readonly Node[]): Node | undefined =>
    some.find((one) => hasPath(one, path)) ?? some.find((one) => one.box === box) ?? some[0];
  for (let around = from.within; around && all.length > 1; around = around.within) {
    const outer = around;
    const near = best(all.filter((one) => isIn(one, outer)));
    if (near) {
      return near;
    }
  }
  return best(all);
}
/** Whether `pathOf(node) === path`, checked from the leaf up without building the whole string. */
function hasPath(node: Node, path: string): boolean {
  let end = path.length;
  let current: Node | undefined = node;
  while (current) {
    const { name } = current.box;
    const start = end - name.length;
    if (start < 0 || !path.startsWith(name, start)) {
      return false;
    }
    current = current.within;
    if (!current) {
      return start === 0;
    }
    if (start === 0 || path.charCodeAt(start - 1) !== 46) {
      return false;
    }
    end = start - 1;
  }
  return false;
}
/** Where one sees a box. What is in a borrowed part has such a path as well, but no address that anybody could say. */
export function pathOf(node: Node): string {
  const names: string[] = [];
  for (let current: Node | undefined = node; current; current = current.within) {
    names.push(current.box.name);
  }
  names.reverse();
  let path = "";
  for (const name of names) {
    path = join(path, name);
  }
  return path;
}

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
  for (const start of all) {
    if (seen.has(start)) {
      continue;
    }
    const open: (readonly [node: Node, isDone?: true])[] = [[start]];
    for (let top = open.pop(); top; top = open.pop()) {
      const [node, isDone] = top;
      if (isDone) {
        done.push(node);
        continue;
      }
      if (seen.has(node)) {
        continue;
      }
      seen.add(node);
      open.push([node, true]);
      const deps = under(node);
      for (let k = deps.length - 1; k >= 0; k -= 1) {
        open.push([deps[k] as Node]);
      }
    }
  }
  return done;
}
