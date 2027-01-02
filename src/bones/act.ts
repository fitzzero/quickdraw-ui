// Does one small change, all of it or nothing, and says how to take it back. Every address in it
// is whole, so it never lands on another box. It costs as much as the page it's on.
import { around, entriesIn, entryAt, isIn, join, nameIn, short, wrongLevel } from "#bones/address";
import { follow, placeOf, pointingInto, put, type Where } from "#bones/edit";
import { type Changed, keep, none, withFacts, withInside, within } from "#bones/anew";
import { canBeFor, canTake, forNobody, withoutState } from "#bones/fields";
import { Parts } from "#bones/parts";
import {
  canBeExample,
  canBeOff,
  canBeOn,
  canBeTable,
  canHaveLines,
  forRepeated,
  whyNoRest,
  wrongAmong,
  wrongBeside,
  wrongDoes,
} from "#bones/resolve";
import { statesWithin } from "#bones/shown-as";
import { sayArrow, sayBox } from "#bones/text";
import {
  type Arrow,
  asOf,
  type Box,
  type Entry,
  type Facts,
  isSame,
  normalizedLines,
  packedStates,
  type Tree,
} from "#bones/tree";
import { sayNews, type Shorten } from "#bones/words";

export type { Where } from "#bones/edit";
export type { Parts } from "#bones/parts";

/**
 * One small change as data, as a board sends it. Its addresses have to be whole: once a box is
 * gone, a short one could fit another box, and that one would change without a word.
 */
export type Change =
  | {
      readonly do: "add";
      /** The box it goes into. "", or nothing at all, is the top level. */
      readonly into?: string;
      readonly box: Box;
      /** Without one it comes last, but before what lies on top. */
      readonly place?: Where;
    }
  | {
      readonly do: "set";
      readonly box: string;
      /** Only what is said here changes. */
      readonly facts: Facts;
      /** The facts to take away. */
      readonly not?: readonly (keyof Facts)[];
    }
  | {
      readonly do: "move";
      readonly box: string;
      /** The box it goes into. "" is the top level. Without it, the box stays in the one it's in. */
      readonly into?: string;
      readonly place?: Where;
    }
  | { readonly do: "rename"; readonly box: string; readonly name: string }
  | {
      readonly do: "remove";
      readonly box: string;
      /**
       * It only goes when nothing is in it. When somebody else has just put something in there, or has
       * taken it away already, there is nothing to do, and that's no mistake.
       */
      readonly ifEmpty?: true;
    }
  // From one box to another there is one arrow. Connecting them again changes what it does.
  | { readonly do: "connect" | "disconnect"; readonly arrow: Arrow };
type Of<Verb extends Change["do"]> = Extract<Change, { readonly do: Verb }>;

/** A change that was done. */
export interface Did {
  /** What it did, in one line, for whoever reads it. */
  readonly says: string;
  /** The change as it was done, with its exact place. On the same tree it does the same again. */
  readonly done: Change;
  /** The changes that take it back, in this order. */
  readonly back: readonly Change[];
}
export interface Step extends Did {
  readonly tree: Tree;
  /** Where the box was that it's about. A new one was nowhere, and an arrow is no box. */
  readonly from?: string;
  /** Where that box is now. One that's gone is nowhere. */
  readonly to?: string;
}

/** Says why a change can't be done. */
export class Refused extends Error {}
/** What came of it, or why it can't be done. */
export function attempt<T>(doIt: () => T): T | Refused {
  try {
    return doIt();
  } catch (error) {
    if (error instanceof Refused) {
      return error;
    }
    throw error;
  }
}

/**
 * Does one change, or throws a `Refused`. Nothing comes back when `ifEmpty` leaves nothing to do. All changes of one stroke share what
 * they find out about `parts`.
 */
export function act(tree: Tree, change: Change, parts = new Parts()): Step | undefined {
  if (!isKnown(change)) {
    throw new Refused(`unknown change "${verbOf(change)}"`);
  }
  return DOES[change.do](tree, change as never, parts);
}
/** An agent can write anything into a list of changes, also `null`. That's as unknown as a word that nobody knows. */
const verbOf = (change: Pick<Change, "do"> | null | undefined): string =>
  String(change ? change.do : change);
/** Whether this version can do such a change at all. A newer one can send others. */
export const isKnown = (change: Pick<Change, "do">): boolean => Object.hasOwn(DOES, verbOf(change));

function add(tree: Tree, { into = "", box: given, place }: Of<"add">): Step {
  checkLevels(given, levelIn(into));
  const box = tidy(given);
  const next = insert(tree, { into, box, place });
  const to = join(into, box.name);
  const inside = along(count(entriesIn(next, to).length - 1, "box in it", "boxes in it"));
  const where = place === undefined ? inWhich(next, into) : whereIs(next, to);
  // Nobody has to hear where a new page is.
  const isPage = box.kind === "screen" && place === undefined;
  return {
    tree: next,
    says: `new ${sayBox(box, shortIn(next))}${inside}${isPage ? "" : `, ${where}`}`,
    done: { do: "add", into, box, place: placeOf(next, to) },
    // Whoever takes an empty box back doesn't take what others have put into it meanwhile.
    back: [{ do: "remove", box: to, ...(box.inside ? {} : ({ ifEmpty: true } as const)) }],
    to,
  };
}

function set(tree: Tree, { box: path, facts, not = [] }: Of<"set">, parts: Parts): Step {
  const { box, parent } = must(tree, path);
  const said: Changed = { ...facts, ...none(not) };
  const after = tidy(makeRoom(replace(tree, box, said, parts), said, parent?.box));
  const next = insert(tree, {
    from: path,
    into: around(path),
    box: after,
    place: placeOf(tree, path),
  });
  // Everything that is different now, also what had to go. So both ways are exact.
  const names = Object.keys({ ...box, ...after }) as (keyof Box)[];
  const isOther = (name: keyof Box): boolean => !isSame(box[name], after[name]);
  // Without its field, a text also loses the state of that. And another part knows other states. So whoever says one of two such
  // facts says both.
  const isAlong = (name: keyof Box): boolean =>
    (name === "onlyIn" && isOther("for")) || (name === "as" && isOther("same"));
  const touched = names.filter((name) => isOther(name) || isAlong(name));
  const news = sayNews(box, after, shortIn(next));
  return {
    tree: next,
    says: short(tree, path) + (news === "" ? " stays as it is" : `: ${news}`),
    done: { do: "set", box: path, ...pick(after, touched) },
    back: [{ do: "set", box: path, ...pick(box, touched) }],
    from: path,
    to: path,
  };
}
/** Some facts of a box, as a change says them. What the box doesn't have is taken away. */
export function pick(
  box: Box,
  names: readonly string[],
): { readonly facts: Facts; readonly not?: readonly (keyof Facts)[] } {
  const all = names.map((name) => [name as keyof Facts, box[name as keyof Facts]] as const);
  const not = all.filter(([, value]) => value === undefined).map(([name]) => name);
  const facts = Object.fromEntries(all.filter(([, value]) => value !== undefined)) as Facts;
  return { facts, ...(not.length > 0 && { not }) };
}

function move(tree: Tree, { box: path, into = around(path), place }: Of<"move">): Step {
  const { box } = must(tree, path);
  const isBeside = typeof place === "object" && Object.values(place).includes(path);
  if (isBeside || isIn(into, path)) {
    throw new Refused(`"${box.name}" can't move ${isBeside ? "beside" : "into"} itself`);
  }
  checkLevels(box, levelIn(into));
  const to = join(into, box.name);
  // At the top it isn't in any box. So there is no state that it could be there for, but that of its field.
  const after = into === "" ? withoutState(box) : makeRoom(box, {}, must(tree, into).box);
  const lost = (["rest", "onlyIn"] as const).filter((fact) => box[fact] !== after[fact]);
  const next = insert(tree, { from: path, into, box: after, place });
  const news = after === box ? "" : `, ${sayNews(box, after, shortIn(tree))}`;
  return {
    tree: next,
    says: `${short(tree, path)} ${next === tree ? "stays where it is" : `is now ${whereIs(next, to)}${news}`}`,
    done: { do: "move", box: path, into, place: placeOf(next, to) },
    back: [
      { do: "move", box: to, into: around(path), place: placeOf(tree, path) },
      // Where it was before, it can say again what it had to give up.
      ...(lost.length === 0 ? [] : [{ do: "set", box: path, ...pick(box, lost) } as const]),
    ],
    from: path,
    to,
  };
}

function rename(tree: Tree, { box: path, name }: Of<"rename">): Step {
  const { box } = must(tree, path);
  const into = around(path);
  const to = join(into, name);
  const after = withFacts(box, { name });
  return {
    tree: insert(tree, { from: path, into, box: after, place: placeOf(tree, path) }),
    says: `${short(tree, path)} is ${after === box ? "called that already" : `now called ${name}`}`,
    done: { do: "rename", box: path, name },
    back: [{ do: "rename", box: to, name: box.name }],
    from: path,
    to,
  };
}

function remove(tree: Tree, { box: path, ifEmpty }: Of<"remove">): Step | undefined {
  const there = entryAt(tree, path)?.box;
  if (ifEmpty && (!there || there.inside)) {
    return undefined;
  }
  const { box } = must(tree, path);
  const others = pointingInto(tree, path).filter((other) => !isIn(other.path, path));
  if (others.length > 0) {
    const names = others.map((other) => short(tree, other.path)).join(", ");
    throw new Refused(`"${short(tree, path)}" can't go, because it's still needed by ${names}`);
  }
  const stays = ({ from, to }: Arrow): boolean => !isIn(from, path) && !isIn(to, path);
  const arrows = tree.arrows.filter((arrow) => !stays(arrow));
  const inside = count(entriesIn(tree, path).length - 1, "box in it", "boxes in it");
  return {
    tree: { ...without(tree, path), arrows: keep(tree.arrows.filter(stays), tree.arrows) },
    says: `${short(tree, path)} is gone${along(inside, count(arrows.length, "arrow", "arrows"))}`,
    done: { do: "remove", box: path, ...(ifEmpty && { ifEmpty }) },
    back: [
      { do: "add", into: around(path), box, place: placeOf(tree, path) },
      ...arrows.map((arrow) => ({ do: "connect", arrow }) as const),
    ],
    from: path,
  };
}

/** The tree without a box. */
function without(tree: Tree, path: string): Tree {
  const own = nameIn(path);
  return within(tree, around(path), (list) => list.filter(({ name }) => name !== own));
}
/** A box, and where it goes. `from` is where it was before, if it was there. */
interface Goes {
  readonly from?: string;
  readonly into: string;
  readonly box: Box;
  readonly place: Where | undefined;
}
/** The tree with a box in its place. Whatever pointed to it goes along. Refuses what can't be. */
function insert(tree: Tree, { from, into, box, place }: Goes): Tree {
  const left = from === undefined ? tree : without(tree, from);
  checkNames(into === "" ? left.boxes : (must(left, into).box.inside ?? []), box);
  const to = join(into, box.name);
  const there = within(left, into, (list) => put(list, into, box, place));
  const next = from === undefined ? there : follow(tree, there, from, to);
  if (from !== undefined && isSame(next, tree)) {
    return tree;
  }
  // Only the box, what is in it, what is around it and what points to it can be wrong now.
  const own = must(next, to);
  const [mine] = wrongAmong(next, [own]);
  if (mine) {
    throw new Refused(mine[1]);
  }
  // The first one in there is the box itself, and nothing is wrong with that.
  const inside = entriesIn(next, to).slice(1);
  const direct = pointingInto(next, to);
  const base = [own.parent ?? [], inside, direct].flat();
  const known = new Set([own, ...base]);
  const extra = forRepeated(next, to, direct).filter((one) => !known.has(one));
  const [theirs] = wrongAmong(next, [...base, ...extra]);
  if (theirs) {
    throw new Refused(`it doesn't go with ${short(next, theirs[0].path)}: ${theirs[1]}`);
  }
  return next;
}
/** Refuses a box that would go too deep. It looks no further than that, so it can't get lost. */
function checkLevels({ inside = [] }: Box, level: number): void {
  const why = wrongLevel(level);
  if (why !== undefined) {
    throw new Refused(why);
  }
  for (const box of inside) {
    checkLevels(box, level + 1);
  }
}
const levelIn = (into: string): number => (into === "" ? 0 : into.split(".").length);
/** Refuses a name that's taken or can't be one, also inside the box. */
function checkNames(others: readonly Box[], { name, inside = [] }: Box): void {
  const why = wrongBeside(others, name);
  if (why !== undefined) {
    throw new Refused(why);
  }
  for (const [k, box] of inside.entries()) {
    checkNames(inside.slice(0, k), box);
  }
}
/** An empty list says nothing, so a tree never has one. */
function tidy(box: Box): Box {
  const { inside = [], near, moreWords, lines } = box;
  const ownLines =
    lines !== undefined && canHaveLines(box) ? normalizedLines(box.kind, lines) : lines;
  const clean =
    near?.length === 0 || moreWords?.length === 0 || ownLines !== lines
      ? withFacts(box, {
          ...(near?.length === 0 && { near: undefined }),
          ...(moreWords?.length === 0 && { moreWords: undefined }),
          ...(ownLines !== lines && { lines: ownLines }),
        })
      : box;
  return withInside(clean, keep(inside.map(tidy), inside));
}
/** What a part used again can't say for itself. */
const OWN = none([
  ...["kind", "words", "moreWords", "example", "row", "wraps", "column", "several", "table"],
  ...["lines", "on", "disabled", "for", "takes"],
]);
const OWN_KEYS: readonly (keyof Changed)[] = [
  "kind",
  "words",
  "moreWords",
  "row",
  "wraps",
  "column",
  "several",
  "table",
];
/** The box with other facts. An old one that can't stand beside a new one goes. */
function replace(tree: Tree, box: Box, said: Changed, parts: Parts): Box {
  const next = withFacts(box, said);
  if (said.same !== undefined) {
    const as = "as" in said || said.same === box.same ? box.as : statesFor(tree, next, parts);
    return withFacts(next, { ...OWN, as, ...said });
  }
  const isOwn = OWN_KEYS.some((key) => said[key] !== undefined);
  // Without its kind, a box can't say anything any more, and neither can a slider. Without words, there is no example.
  const words = next.kind === undefined || next.kind === "slider" ? said.words : next.words;
  const moreWords = next.kind === "choice" && words !== undefined ? next.moreWords : said.moreWords;
  const example = canBeExample({ ...next, words }) ? next.example : said.example;
  const own = ofKind(next, said);
  // Whatever was wrong was so with the field. When a text is for none any more, that's no state of the box around it.
  const { onlyIn } = own.for === undefined && !("onlyIn" in said) ? forNobody(box) : next;
  const same = isOwn ? undefined : next.same;
  return withFacts(next, {
    ...own,
    ...orderFacts(next, said),
    same,
    as: same === undefined ? said.as : next.as,
    words,
    moreWords,
    example,
    onlyIn,
  });
}
/** Another part knows other states. So one goes on seeing it in one of them only when that part knows it as well. */
function statesFor(tree: Tree, box: Box, parts: Parts): Facts["as"] {
  const part = box.as === undefined ? undefined : entryAt(tree, box.same ?? "")?.box;
  const known = part && statesWithin(tree, part, parts);
  return packedStates(asOf(box).filter((state) => known?.has(state)));
}
const orderFacts = (next: Box, said: Changed): Changed => {
  // It's one of the two. The one that was said now counts. And nothing stands in a slider, so it's never a row.
  const isSearch =
    next.kind === "choice" &&
    (said.takes === "search" || (next.takes === "search" && !said.row && !said.column));
  const row = said.table || said.column || next.kind === "slider" || isSearch ? said.row : next.row;
  return {
    row,
    wraps: row ? next.wraps : said.wraps,
    column: next.kind === "choice" && !said.row && !isSearch ? next.column : said.column,
    table: canBeTable(next) && !said.row ? next.table : said.table,
  };
};
/** Only some kinds can be on, or disabled, or have lines, or be for a field. With another kind, that goes, unless a change says it. */
const ofKind = (next: Box, said: Changed): Changed => ({
  on: canBeOn(next) ? next.on : said.on,
  disabled: canBeOff(next) ? next.disabled : said.disabled,
  lines: canHaveLines(next)
    ? next.lines === undefined
      ? undefined
      : normalizedLines(next.kind, next.lines)
    : said.lines,
  takes:
    canTake(next) ||
    (next.kind === "choice" && next.takes === "search" && !said.row && !said.column)
      ? next.takes
      : said.takes,
  for: canBeFor(next) ? next.for : said.for,
  several: next.kind === "choice" ? next.several : said.several,
});
const IN_ROW = ["wide", "at"] as const;
const IN_COLUMN = ["high", "lines", "at"] as const;
/** `rest` says how big a box is in one direction, and so do lines. What said something else there before goes. */
function makeRoom(box: Box, said: Changed, outer: Box | undefined): Box {
  let next = box;
  if (box.high !== undefined && box.lines !== undefined) {
    // When a change says both, none of them is an old one. Then it's refused.
    next = withFacts(box, "high" in said ? { lines: said.lines } : { high: undefined });
  }
  const old = said.rest
    ? outer?.row
      ? outer.wraps
        ? (["at"] as const)
        : IN_ROW
      : IN_COLUMN
    : (["rest"] as const);
  for (const fact of old) {
    const isInTheWay = outer && whyNoRest(next, outer) !== undefined;
    if (isInTheWay && !(fact in said)) {
      next = withFacts(next, { [fact]: undefined });
    }
  }
  return next;
}

function connect(tree: Tree, { arrow }: { readonly arrow: Arrow }): Step {
  const old = arrowLike(tree, arrow);
  const why = wrongDoes(arrow.does);
  if (why !== undefined) {
    throw new Refused(why);
  }
  const { arrows } = tree;
  const next = old ? arrows.map((one) => (one === old ? arrow : one)) : [...arrows, arrow];
  return {
    tree: old?.does === arrow.does ? tree : { ...tree, arrows: next },
    says: sayNewArrow(tree, arrow, old),
    done: { do: "connect", arrow },
    back: [old ? { do: "connect", arrow: old } : { do: "disconnect", arrow }],
  };
}
function disconnect(tree: Tree, { arrow }: { readonly arrow: Arrow }): Step {
  const old = arrowLike(tree, arrow);
  const ends = sayArrow({ ...arrow, does: "" }, shortIn(tree));
  if (!old) {
    throw new Refused(`there is no arrow ${ends}`);
  }
  return {
    tree: { ...tree, arrows: tree.arrows.filter((one) => one !== old) },
    says: `the arrow ${ends} is gone`,
    done: { do: "disconnect", arrow: old },
    back: [{ do: "connect", arrow: old }],
  };
}
/** What does each change. Which one gets which data is more than a type can say here. */
type Doing = Readonly<
  Record<Change["do"], (tree: Tree, change: never, parts: Parts) => Step | undefined>
>;
const DOES: Doing = { add, set, move, rename, remove, connect, disconnect };

/** The arrow that is there already between these two boxes, in this direction. */
function arrowLike(tree: Tree, { from, to }: Arrow): Arrow | undefined {
  must(tree, from);
  must(tree, to);
  return tree.arrows.find((one) => one.from === from && one.to === to);
}
function sayNewArrow(tree: Tree, arrow: Arrow, old: Arrow | undefined): string {
  const line = sayArrow(arrow, shortIn(tree));
  if (!old) {
    return `new arrow ${line}`;
  }
  if (old.does === arrow.does) {
    return `the arrow ${sayArrow({ ...arrow, does: "" }, shortIn(tree))} stays as it is`;
  }
  const was = old.does === "" ? "said nothing before" : `was: ${old.does}`;
  return `the arrow ${line}${arrow.does === "" ? " says nothing now" : ""} (${was})`;
}

function must(tree: Tree, path: string): Entry {
  const entry = entryAt(tree, path);
  if (!entry) {
    throw new Refused(`no box is called "${path}"`);
  }
  return entry;
}
const shortIn =
  (tree: Tree): Shorten =>
  (address, withScreen) =>
    short(tree, address, withScreen);
/** In which box something is, in words. */
export const inWhich = (tree: Tree, into: string): string =>
  into === "" ? "at the top level" : `in ${short(tree, into)}`;
/** Where a box is, in words: "in Head, after Title". */
function whereIs(tree: Tree, path: string): string {
  const place = placeOf(tree, path);
  const beside = place === "first" ? place : `after ${nameIn(place.after)}`;
  return `${inWhich(tree, around(path))}, ${beside}`;
}
const count = (many: number, one: string, more: string): readonly string[] =>
  many === 0 ? [] : [`${many} ${many === 1 ? one : more}`];
/** What goes along with a box: ", with 3 boxes in it and 1 arrow". */
function along(...all: readonly (readonly string[])[]): string {
  const some = all.flat();
  return some.length === 0 ? "" : `, with ${some.join(" and ")}`;
}
