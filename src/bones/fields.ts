// What a drawing can say about a field beside its words: `Email label: text "E-mail address", for Email` says what it's for, and
// `takes email` what somebody types there. In here stands which box such a text means, and why it can't mean one.
import { entryAt, fits, isIn, outerOf, seek, short } from "#bones/address";
import { type Changed, withFacts } from "#bones/anew";
import { onPage } from "#bones/on-page";
import { isSecret } from "#bones/takes";
import {
  type Box,
  type Entry,
  isMistake,
  mostOf,
  packedStates,
  statesOf,
  type Tree,
  WRONG,
} from "#bones/tree";

export const ONLY_TEXT = "only a text can be for a field or a switch";
export const ONLY_TYPED = "only a field can say what it takes";
/** Whether a box can be for a field, and whether it can say what somebody types there. That goes with its kind. */
export const canBeFor = ({ kind }: Pick<Box, "kind">): boolean => kind === "text";
export const canTake = ({ kind }: Pick<Box, "kind">): boolean => kind === "field";
/** Whether a text can be for this box: somebody types into it, or turns it. */
export const canHaveLabel = ({ kind }: Pick<Box, "kind">): boolean =>
  kind === "field" || kind === "toggle";

/** What a box can't say about that, and the facts that have to go. */
export function* wrongFields(box: Box): Generator<readonly [why: string, gone: Changed]> {
  const { name, for: field, takes, lines } = box;
  if (field !== undefined && !canBeFor(box)) {
    yield [ONLY_TEXT, { for: field }];
  }
  if (takes !== undefined && !canTake(box)) {
    yield [ONLY_TYPED, { takes }];
  } else if (isSecret(takes) && lines !== undefined && mostOf(lines) > 1) {
    yield [`"${name}" takes a ${takes}, and that always has one line`, { lines }];
  }
}

/**
 * A text that is for no field any more. Whatever was wrong was so with that one, and nobody has asked for such a state of the box
 * around it.
 */
export const forNobody = (box: Box): Box =>
  withFacts(box, { for: undefined, onlyIn: packedStates(statesOf(box)) });

/**
 * What a field can look like, said as if it held boxes that know states: with a text that says what is wrong with it, it has that
 * state, and the field itself is always there. `texts` are those for it.
 */
export const statesFrom = (texts: readonly Box[]): readonly Box[] =>
  texts.some(isMistake) ? [{ name: "" }, { name: "", onlyIn: WRONG }] : [];

/** A box, and each part that it repeats. While somebody reads a drawing, that can still lead nowhere, or to itself. */
function partsOf(tree: Tree, box: Box): readonly Box[] {
  const all = new Set([box]);
  for (const { same } of all) {
    const part = same === undefined ? undefined : seek(tree, same);
    if (typeof part === "object") {
      all.add(part.box);
    }
  }
  return [...all];
}
/** Whether somebody can fill it in, also when it's a part that is used again. */
const isFilled = (tree: Tree, box: Box): boolean => canHaveLabel(partsOf(tree, box).at(-1) ?? box);
/** The box of which there are many, and that this one is or stands in. */
function rowOf(tree: Tree, entry: Entry): Entry | undefined {
  let one: Entry | undefined = entry;
  while (one && !partsOf(tree, one.box).some(({ many }) => many)) {
    one = one.parent;
  }
  return one;
}

/**
 * The field or the switch that a text is for by this address. When it means one box anyway, that's the one. Otherwise, it's the
 * nearest one that is called so, because on two pages there can be a field with the same name. Nothing else can be meant, so nobody
 * has to say which of them it is. Nothing comes back when there is none, and a sentence when two are equally near.
 */
export function fieldFor(tree: Tree, address: string, from: Entry): Entry | string | undefined {
  for (const one of [entryAt(tree, address), seek(tree, address)]) {
    if (typeof one === "object" && isFilled(tree, one.box)) {
      return one;
    }
  }
  const all = [...fits(tree, address)].filter(({ box }) => isFilled(tree, box));
  for (let home = from.parent; home; home = home.parent) {
    const { path } = home;
    const near = all.filter((one) => isIn(one.path, path));
    if (near.length > 0) {
      const paths = near.map((one) => one.path).join(", ");
      return outerOf(near) ?? `"${address}" fits ${near.length} boxes: ${paths}`;
    }
  }
  return outerOf(all);
}

/** The shortest address by which a text finds the field at this path. So on each of two pages, "for Email" means its own one. */
export function shortFor(tree: Tree, path: string, from: Entry): string {
  const names = path.split(".");
  const last = names.pop() ?? path;
  const tries = [last, ...names.map((name) => `${name}.${last}`).reverse()];
  const isIt = (found: ReturnType<typeof fieldFor>): boolean =>
    typeof found === "object" && found.path === path;
  return tries.find((address) => isIt(fieldFor(tree, address, from))) ?? path;
}

/** So many of them are named at most. */
const FEW = 6;
/** Which fields and switches there are on the page of a text, for whoever has named none of them. */
export function fieldsBeside(tree: Tree, from: Entry): string {
  let top = from;
  while (top.parent) {
    top = top.parent;
  }
  const all = [...onPage(top.box).those((box) => isFilled(tree, box))];
  const names = all.slice(0, FEW).map(({ path }) => short(tree, path));
  const more = all.length > FEW ? ` and ${all.length - FEW} more` : "";
  return names.length === 0
    ? "There's no field and no switch on this page"
    : `The fields and switches on this page: ${names.join(", ")}${more}`;
}

/** Why a text can't be for this box, if it can't. */
export function whyNotFor(tree: Tree, from: Entry, other: Entry): string | undefined {
  if (!isFilled(tree, other.box)) {
    return `"${other.box.name}" is no field and no switch. ${fieldsBeside(tree, from)}`;
  }
  const [page = from.path] = from.path.split(".", 1);
  const isOne = !isIn(other.path, page) || rowOf(tree, from) === rowOf(tree, other);
  return isOne
    ? undefined
    : `"${from.box.name}" can't be for "${other.box.name}". Both have to stand in the same row of a list, or in none`;
}
