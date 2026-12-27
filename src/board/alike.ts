// The same box, drawn on several pages. Once one of them is a part, the others can show that part, too: one press does it
// for all of them.
import type { Change } from "#bones/act";
import { entryAt, isIn, whole } from "#bones/address";
import { pointingInto } from "#bones/edit";
import { type Box, entries, type Entry, isSame, type Kind, speaks, type Tree } from "#bones/tree";
import { mapBox } from "#board/follow";
import { isGiven } from "#board/labels";
import { canLift } from "#board/lift";
import { tiedAsSeen } from "#board/ties";
import { Work } from "#board/work";

// --- whether two boxes are the same

/** A box that says the same. */
export interface Alike {
  readonly path: string;
  /** What is on in only one of the two. The link to the page that one is on is another one on each page. */
  readonly on: readonly (Kind | undefined)[];
}
/** What belongs to the place of a box, and not to the box. `on` counts by itself. */
const PLACE = new Set<string>([
  ...["name", "wide", "high", "thick", "turned", "at", "rest", "many", "onlyIn", "over", "near"],
  ...["inside", "on"],
]);
/** The names of all pages. Whatever lies over a page means its own one. */
type Pages = ReadonlySet<string>;
/** An address as one means it from the box at this path. */
const meant = (address: string, path: string, pages: Pages): string =>
  isIn(address, path) ? address.slice(path.length) : pages.has(address) ? " page" : ` ${address}`;
/** All that is said about a box, but for what is in it. Of the outermost one, only what doesn't belong to its place. */
function saidOf([box, path]: Placed, pages: Pages, isOuter: boolean): unknown {
  const { same = "" } = box;
  const own = mapBox({ ...box, inside: [] }, (address) => meant(address, path, pages));
  // Whoever shows a page means that one, and no other.
  const all = Object.entries({ ...own, ...(pages.has(same) && { same }) });
  const isLeftOut = (fact: string): boolean =>
    isOuter ? PLACE.has(fact) : fact === "inside" || fact === "on";
  return Object.fromEntries(all.filter(([fact]) => !isLeftOut(fact)));
}
/** A box, and the address from which it's meant: that of the outermost one. */
type Placed = readonly [box: Box, path: string];
/** What is on in only one of the two, or nothing when they aren't the same. */
function compare(
  first: Placed,
  second: Placed,
  pages: Pages,
  isOuter = true,
): Alike["on"] | undefined {
  const [[one, onePath], [two, twoPath]] = [first, second];
  const [all, others] = [one.inside ?? [], two.inside ?? []];
  // Mostly it's something else, and that is soon said.
  const isOther = one.kind !== two.kind || one.words !== two.words || all.length !== others.length;
  if (isOther || !isSame(saidOf(first, pages, isOuter), saidOf(second, pages, isOuter))) {
    return undefined;
  }
  const on = one.on === two.on ? [] : [one.kind];
  for (const [k, kid] of all.entries()) {
    const more = compare([kid, onePath], [others[k] as Box, twoPath], pages, false);
    if (!more) {
      return undefined;
    }
    on.push(...more);
  }
  return on;
}
/** One without words and with nothing in it says no more than its name, and that only when somebody has chosen it. */
const isOnlyName = ({ words, inside }: Box): boolean => words === undefined && inside === undefined;
const isNamedLike = (one: Box, two: Box): boolean =>
  !isOnlyName(one) || (one.name === two.name && (speaks(one.kind) || !isGiven(one)));

/** Boxes that could be the same: by their address, and as they are written. */
export type Some = readonly Pick<Entry, "box" | "path">[];
/**
 * All boxes on pages and in parts that say the same as this one, but for those in it. Their names, sizes and places can be
 * others. `some` is for whoever only asks about these.
 */
export function alikeTo(tree: Tree, path: string, some?: Some): readonly Alike[] {
  const box = entryAt(tree, path)?.box;
  const found: Alike[] = [];
  const others = some ?? entries(tree).filter((one) => canLift(tree, one.path));
  const pages = new Set(tree.boxes.flatMap(({ name, kind }) => (kind === "screen" ? [name] : [])));
  for (const { box: other, path: at } of box ? others : []) {
    const last = found.at(-1);
    const isInside = isIn(at, path) || (last !== undefined && isIn(at, last.path));
    const on =
      box && !isInside && isNamedLike(box, other)
        ? compare([box, path], [other, at], pages)
        : undefined;
    if (on) {
      found.push({ path: at, on });
    }
  }
  return found;
}

// --- and how they show the part

const SIZES = ["wide", "high", "thick"] as const;
export interface ShownThere {
  readonly changes: readonly Change[];
  /** What stood in there is in the part now: from the old address to the new one. */
  readonly moved: ReadonlyMap<string, string>;
}
/** These boxes show their part from now on. Each of them keeps its size and its place. */
export function showThere(
  tree: Tree,
  all: readonly { readonly path: string; readonly part: string }[],
): ShownThere {
  const work = new Work(tree);
  for (const part of new Set(all.map((one) => one.part))) {
    giveThem(
      work,
      part,
      all.filter((one) => one.part === part).map(({ path }) => path),
    );
  }
  return {
    changes: work.isStuck ? [] : work.changes,
    moved: new Map(all.map(({ path, part }) => [path, part])),
  };
}
export function giveThem(work: Work, part: string, paths: readonly string[]): void {
  const before = work.tree;
  unsay(work, part, paths);
  for (const path of paths) {
    give(work, part, path);
  }
  tiedAsSeen(before, work.tree).forEach((one) => work.try(one));
}
/** Where one of them says nothing about its size, the part can't say it either. Then each of the others does. */
function unsay(work: Work, part: string, paths: readonly string[]): void {
  const own = work.boxAt(part);
  const goes = SIZES.filter(
    (fact) => own[fact] !== undefined && paths.some((path) => work.boxAt(path)[fact] === undefined),
  );
  for (const fact of goes) {
    for (const { path, box } of pointingInto(work.tree, part)) {
      if (box.same === part && box[fact] === undefined) {
        work.add(path, { [fact]: own[fact] });
      }
    }
  }
  work.set(part, {}, goes);
}
function give(work: Work, part: string, path: string): void {
  const [own, box] = [work.boxAt(part), work.boxAt(path)];
  leadToPart(work, part, path);
  empty(work, path);
  // What the part says as well, it needn't say itself.
  const lent = SIZES.filter((fact) => box[fact] !== undefined && box[fact] === own[fact]);
  work.set(path, { same: part }, [...(box.scrolls ? (["scrolls"] as const) : []), ...lent]);
  // Whoever shows this box shows the part itself now, unless they have something from here, such as another size.
  for (const { path: user, box: before } of pointingInto(work.tree, path)) {
    const saysNow = (): unknown => ({
      ...whole(work.tree, work.boxAt(user)),
      same: "",
      inside: [],
    });
    const said = saysNow();
    if (before.same === path) {
      work.tryIf({ do: "set", box: user, facts: { same: part } }, () => isSame(saysNow(), said));
    }
  }
}
/** Takes away all that is in there. What lies over another one of them, or shows it, goes before that one. */
function empty(work: Work, path: string): void {
  const inside = (): readonly Box[] => work.boxAt(path).inside ?? [];
  for (let left = inside(); left.length > 0; left = inside()) {
    left.forEach(({ name }) => work.try({ do: "remove", box: `${path}.${name}` }));
    if (inside().length === left.length) {
      // Two of them hold on to each other. Once they have let go, nobody can keep any of them.
      for (const { path: at, box } of entries(work.tree).filter((one) => isIn(one.path, path))) {
        const holds = HOLDS.filter((fact) => at !== path && box[fact] !== undefined);
        work.set(at, {}, holds);
      }
      inside().forEach(({ name }) => work.do({ do: "remove", box: `${path}.${name}` }));
      return;
    }
  }
}
/** With these, a box holds on to another one. */
const HOLDS = ["over", "near", "same"] as const;
/** Whoever has something from in there has it from the part now, and arrows begin and end there. */
function leadToPart(work: Work, part: string, path: string): void {
  const inPart = (address: string): string =>
    isIn(address, path) && address !== path ? part + address.slice(path.length) : address;
  for (const { path: at, box: user } of pointingInto(work.tree, path)) {
    const { over, near, same } = mapBox(user, inPart);
    if (!isIn(at, path) && !isSame([over, near, same], [user.over, user.near, user.same])) {
      work.set(at, { ...(over && { over }), ...(near && { near }), ...(same && { same }) });
    }
  }
  for (const arrow of work.tree.arrows) {
    const [from, to] = [arrow.from, arrow.to].map((end) => (end === path ? part : inPart(end)));
    if (from !== undefined && to !== undefined && (from !== arrow.from || to !== arrow.to)) {
      work.do({ do: "disconnect", arrow });
      const isThere = work.tree.arrows.some((one) => one.from === from && one.to === to);
      if (!isThere) {
        work.do({ do: "connect", arrow: { ...arrow, from, to } });
      }
    }
  }
}
