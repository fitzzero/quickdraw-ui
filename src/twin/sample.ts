// What a page shows while no code fills it. A box says the example that the drawing has for it, or
// else its own name, and a list has three rows. Whoever shows a drawing can pick what else there is to
// see: a state, or what lies on top.
import { whole } from "#bones/address";
import { type Needed, needs } from "#bones/needs";
import { type Box, statesOf, type Tree } from "#bones/tree";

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
/** Whether a box is only there in a state of the one around it. A part that is used again has that from there. */
export const isInState = (tree: Tree, box: Box): boolean => whole(tree, box).onlyIn !== undefined;
const isAlwaysInOne = (tree: Tree, { box }: Needed): boolean =>
  (box.inside ?? []).every((one) => isInState(tree, one));

/** What a box gets besides the state that it's in. By their names, those are what `fill` asks for. */
export type Values = Record<string, unknown>;
/** For whoever does more with a page than to show it. */
export interface Filling {
  /**
   * What one box gets. `at` says which one it is: its address. Before that, with slashes between them, come the
   * addresses of what it stands in that is used again or lies on top, and the number of its row.
   */
  readonly give?: (one: Needed, at: string) => Values;
  /** How many rows a list has. */
  readonly rows?: (list: Needed) => number;
  /** What all rows share. With another one, they run again. */
  readonly shared?: unknown;
}
/** Values for a whole page, as code would give them to `fill`. */
export function sample(
  tree: Tree,
  screen: string,
  picked: Picked = {},
  { give = ownOf, rows = () => 3, shared }: Filling = {},
): unknown {
  const page = needs(tree, screen);
  const states = new Map<Box, readonly string[]>();
  const sampling = { tree, picked, states, give, rows, shared };
  const is = stateNow(sampling, page, "");
  return { ...valuesIn(sampling, page.inside, NOWHERE), ...is };
}
interface Sampling extends Required<Filling> {
  readonly tree: Tree;
  readonly picked: Picked;
  /** The states that each box is in, as far as the page is made. */
  readonly states: Map<Box, readonly string[]>;
}
/** What stands before the key of a box, and before its address. */
interface Around {
  readonly key: string;
  readonly at: string;
}
const NOWHERE: Around = { key: "", at: "" };
const within = ({ key, at }: Around): Around => ({ key: `${key}/`, at: `${at}/` });

const valuesIn = (sampling: Sampling, list: readonly Needed[], { key, at }: Around): Values =>
  Object.fromEntries(
    list.map((one) => [
      one.key,
      valueOf(sampling, one, { key: key + one.key, at: at + one.entry.path }),
    ]),
  );

function valueOf(sampling: Sampling, one: Needed, me: Around): unknown {
  const { box, parent } = one.entry;
  const { picked, states, give, shared } = sampling;
  if (one.group === "rows") {
    const isEmpty = parent && states.get(parent.box)?.includes("empty");
    const row = (number: number): Values => rowOf(sampling, one, me, number);
    return { items: isEmpty ? [] : ROWS.slice(0, sampling.rows(one)), shared, row };
  }
  const isThere = isInState(sampling.tree, box) || picked[me.key] === true;
  if (one.group === "on top" && !isThere) {
    return null;
  }
  const is = stateNow(sampling, one, me.key);
  return Object.assign(give(one, me.at), valuesIn(sampling, one.inside, within(me)), is);
}
/** No list has more of them. */
const ROWS: readonly number[] = Array.from({ length: 20 }, (_, row) => row);
/** Each row is in the next one of its states, and one of them is in none. */
function rowOf(sampling: Sampling, one: Needed, { key, at }: Around, row: number): Values {
  const { states } = one;
  const all = isAlwaysInOne(sampling.tree, one) ? states : [...states, null];
  const is = states.length > 0 && { is: all[row % all.length] };
  const me = { key, at: `${at}/${row}` };
  return Object.assign(sampling.give(one, me.at), valuesIn(sampling, one.inside, within(me)), is);
}
function stateNow({ tree, picked, states }: Sampling, one: Needed, key: string): Values {
  if (one.states.length === 0) {
    return {};
  }
  const pick = picked[`${key}/is`];
  const isPicked = pick !== undefined && pick !== true;
  const first = (one.box.inside ?? [])
    .map((kid) => statesOf(whole(tree, kid)))
    .find((all) => all.length > 0);
  const is = isPicked ? pick : isAlwaysInOne(tree, one) ? (first ?? []) : [];
  states.set(one.box, is);
  return { is };
}

/** What a box says while no code gives it any words. */
export const saysOf = ({ box, entry }: Needed): string => box.words ?? entry.box.name;
const nothing = (): void => undefined;
const PLAIN = {
  onPress: nothing,
  to: "#",
  value: "",
  onType: nothing,
  on: true,
  onToggle: nothing,
};
function ownOf(one: Needed): Values {
  const { own, box } = one;
  const values: Values = Object.fromEntries(
    own.map((name) => [name, name === "says" ? saysOf(one) : PLAIN[name]]),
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
