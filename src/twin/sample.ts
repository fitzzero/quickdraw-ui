// What a page shows while no code fills it. A box says the example that the drawing has for it, or
// else its own name, and a list has three rows. Whoever shows a drawing can pick what else there is to
// see: a state, or what lies on top.
import { whole } from "#bones/address";
import { type Needed, needs } from "#bones/needs";
import type { Box, Tree } from "#bones/tree";

/** Something that a page can show in more than one way. */
export interface Choice {
  /** Where it is in the page: the keys of `fill`, with a slash between them. */
  readonly key: string;
  readonly name: string;
  /** The address of its box. */
  readonly path: string;
  /** The states of a box. Without them, it's something that lies on top and can be there or not. */
  readonly states?: readonly string[];
  /** Everything in the box belongs to a state, so it's always in one, and only in one. */
  readonly isAlwaysInOne?: boolean;
}
/** What somebody picked: the states that a box is in, or `true` for what lies on top. */
export type Picked = Readonly<Record<string, readonly string[] | true>>;

/** What there is to pick on a page. The rows of a list aren't in here, because each shows another state. */
export function choices(tree: Tree, screen: string): readonly Choice[] {
  const page = needs(tree, screen);
  return [
    ...stateOf(tree, page, page.entry.box.name, ""),
    ...page.inside.flatMap((one) => choicesOf(tree, one, "")),
  ];
}
function choicesOf(tree: Tree, one: Needed, before: string): readonly Choice[] {
  if (one.group === "rows") {
    return [];
  }
  const key = before + one.key;
  const inside = one.inside.flatMap((kid) => choicesOf(tree, kid, `${key}/`));
  const states = stateOf(tree, one, one.key, key);
  // What a state shows needs no choice of its own.
  return one.group === "on top" && !isInState(tree, one.entry.box)
    ? [{ key, name: one.key, path: one.entry.path }, ...states, ...inside]
    : [...states, ...inside];
}
function stateOf(tree: Tree, one: Needed, name: string, key: string): readonly Choice[] {
  const { states, entry } = one;
  const state = { key: `${key}/is`, name, path: entry.path, states };
  return states.length === 0 ? [] : [{ ...state, isAlwaysInOne: isAlwaysInOne(tree, one) }];
}
const isInState = (tree: Tree, box: Box): boolean => whole(tree, box).onlyIn !== undefined;
const isAlwaysInOne = (tree: Tree, { box }: Needed): boolean =>
  (box.inside ?? []).every((one) => isInState(tree, one));

/** Values for a whole page, as code would give them to `fill`. */
export function sample(tree: Tree, screen: string, picked: Picked = {}): unknown {
  const page = needs(tree, screen);
  const sampling = { tree, picked, states: new Map<Box, readonly string[]>() };
  const is = stateNow(sampling, page, "");
  return { ...valuesIn(sampling, page.inside, ""), ...is };
}
interface Sampling {
  readonly tree: Tree;
  readonly picked: Picked;
  /** The states that each box is in, as far as the page is made. */
  readonly states: Map<Box, readonly string[]>;
}
type Values = Readonly<Record<string, unknown>>;

const valuesIn = (sampling: Sampling, list: readonly Needed[], before: string): Values =>
  Object.fromEntries(list.map((one) => [one.key, valueOf(sampling, one, before + one.key)]));

function valueOf(sampling: Sampling, one: Needed, key: string): unknown {
  const { box, parent } = one.entry;
  if (one.group === "rows") {
    const isEmpty = parent && sampling.states.get(parent.box)?.includes("empty");
    const row = (at: number): Values => rowOf(sampling, one, key, at);
    return { items: isEmpty ? [] : ROWS, shared: undefined, row };
  }
  const isIn = isInState(sampling.tree, box);
  if (one.group === "on top" && !isIn && sampling.picked[key] !== true) {
    return null;
  }
  const is = stateNow(sampling, one, key);
  return Object.assign(ownOf(one), valuesIn(sampling, one.inside, `${key}/`), is);
}
const ROWS = [0, 1, 2] as const;
/** Each row is in the next one of its states, and one of them is in none. */
function rowOf(sampling: Sampling, one: Needed, key: string, row: number): Values {
  const { states } = one;
  const all = isAlwaysInOne(sampling.tree, one) ? states : [...states, null];
  const is = states.length > 0 && { is: all[row % all.length] };
  return Object.assign(ownOf(one), valuesIn(sampling, one.inside, `${key}/`), is);
}
function stateNow({ tree, picked, states }: Sampling, one: Needed, key: string): Values {
  const [first] = one.states;
  if (first === undefined) {
    return {};
  }
  const pick = picked[`${key}/is`];
  const isPicked = pick !== undefined && pick !== true;
  const is = isPicked ? pick : isAlwaysInOne(tree, one) ? [first] : [];
  states.set(one.box, is);
  return { is };
}

const nothing = (): void => undefined;
const PLAIN = {
  onPress: nothing,
  to: "#",
  value: "",
  onType: nothing,
  on: true,
  onToggle: nothing,
};
function ownOf({ own, entry, box }: Needed): Record<string, unknown> {
  const says = box.words ?? entry.box.name;
  const values: Record<string, unknown> = Object.fromEntries(
    own.map((name) => [name, name === "says" ? says : PLAIN[name]]),
  );
  if ("on" in values) {
    values["on"] = box.on === true;
  }
  if ("onType" in values) {
    // A field shows what code says. So it has to remember, or nobody could type into it.
    values["onType"] = (text: string) => {
      values["value"] = text;
    };
  }
  return values;
}
