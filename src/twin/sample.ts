// What a page shows while no code fills it. A box says the example that the drawing has for it, or
// else its own name, and a list has three rows. Whoever shows a drawing can pick what else there is to
// see: a state, or what lies on top.
import { whole, writtenAt } from "#bones/address";
import { type Needed, needs } from "#bones/needs";
import { filesOf, type Takes } from "#bones/takes";
import type { Option } from "#draw/needs";
import { lostOn } from "#engine/lost";
import {
  type Box,
  examplesOf,
  isOpenChoice,
  isSearchChoice,
  packedStates,
  statesOf,
  statesTogether,
  type Tree,
  WRONG,
} from "#bones/tree";

/** Something that a page can show in more than one way. */
export interface Choice {
  /** Where it is in the page: the keys of `fill`, with a slash between them. */
  readonly key: string;
  readonly name: string;
  /** The address of its box. */
  readonly path: string;
  /** Where one says in which states it is. `keptAt` has the rule. */
  readonly kept?: string;
  /** The states of a box. Without them, it's something that lies on top and can be there or not. */
  readonly states?: readonly string[];
  /** Everything in the box belongs to a state, so it's always in one, and only in one. */
  readonly isAlwaysInOne?: boolean;
}
/** What somebody picked: the states that a box is in, or `true` for what lies on top. */
export type Picked = Readonly<Record<string, readonly string[] | true>>;

/**
 * What there is to pick on a page. The rows of a list aren't in here, because each shows another state. And neither is a menu that nobody
 * can open there.
 */
export function choices(tree: Tree, screen: string): readonly Choice[] {
  const [page, lost] = [needs(tree, screen), lostOn(tree, screen)];
  return [
    ...stateOf(tree, page, page.entry.box.name, ""),
    ...page.inside.flatMap((one) => choicesOf(tree, one, "", lost)),
  ];
}
function choicesOf(
  tree: Tree,
  one: Needed,
  before: string,
  lost: ReadonlySet<Needed>,
): readonly Choice[] {
  if (one.group === "rows" || lost.has(one)) {
    return [];
  }
  const key = before + one.key;
  const inside = one.inside.flatMap((kid) => choicesOf(tree, kid, `${key}/`, lost));
  const states = stateOf(tree, one, one.key, key);
  // What a state shows needs no choice of its own.
  return one.group === "on top" && !isInState(tree, one.entry.box)
    ? [{ key, name: one.key, path: one.entry.path }, ...states, ...inside]
    : [...states, ...inside];
}
export const SEARCH_STATES = ["open", "empty", "on its way"] as const;
/** Whether a choice opens a searchable list that the lab and page trial can show open, empty, or waiting. */
export const hasSearchList = ({ box, own }: Pick<Needed, "box" | "own">): boolean =>
  isSearchChoice(box) && own.includes("onChoose");
const OPEN_SAMPLE = Symbol.for("quickdraw.choice-open");
function openSample<T extends object>(given: T): T {
  return Object.defineProperty({ ...given }, OPEN_SAMPLE, { value: true, enumerable: false });
}

function stateOf(tree: Tree, one: Needed, name: string, key: string): readonly Choice[] {
  const { states, entry, canBeWrong } = one;
  const state = { key: `${key}/is`, name, path: entry.path, states, kept: keptAt(tree, one) };
  return [
    ...(states.length === 0 ? [] : [{ ...state, isAlwaysInOne: isAlwaysInOne(tree, one) }]),
    ...(hasSearchList(one)
      ? [{ ...state, key: `${key}/search`, kept: `${state.kept}/search`, states: SEARCH_STATES }]
      : []),
    ...(canBeWrong ? [{ ...state, key: `${key}/wrong`, states: [WRONG] }] : []),
  ];
}
/** Whether a box is only there in a state of the one around it. A part that is used again has that from there. */
export const isInState = (tree: Tree, box: Box): boolean => whole(tree, box).onlyIn !== undefined;
const isAlwaysInOne = (tree: Tree, { box }: Needed): boolean =>
  (box.inside ?? []).every((one) => isInState(tree, one));
/** What is written in there, each with what it has from the part that it repeats. */
export const insideOf = (tree: Tree, { box }: Pick<Needed, "box">): readonly Box[] =>
  (box.inside ?? []).map((one) => whole(tree, one));
/**
 * Where one says in which states a box is: in the part that it repeats, so all of its places show the same. But what is wrong with a
 * field is said beside it, and not in the part that it can be. So a field that can be wrong has its own.
 */
export const keptAt = (tree: Tree, { entry: { path }, box, canBeWrong }: Needed): string =>
  canBeWrong || isSearchChoice(box) ? path : writtenAt(tree, path);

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
  /** The states that a box is in, also inside of a row. What somebody has picked counts more. */
  readonly inState?: (one: Needed, at?: string) => readonly string[] | undefined;
}
/** Values for a whole page, as code would give them to `fill`. */
export function sample(
  tree: Tree,
  screen: string,
  picked: Picked = {},
  { give = ownOf, rows = () => 3, shared, inState = unsaid }: Filling = {},
): unknown {
  const page = needs(tree, screen);
  const states = new Map<Box, readonly string[]>();
  const sampling = { tree, picked, states, give, rows, shared, inState };
  const is = stateNow(sampling, page, "", page.entry.path);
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
    const around = one.always ?? (parent && states.get(parent.box));
    const isEmpty = around?.includes("empty");
    const row = (number: number): Values => rowOf(sampling, one, me, number);
    return { items: isEmpty ? [] : ROWS.slice(0, sampling.rows(one)), shared, row };
  }
  const isThere = isInState(sampling.tree, box) || picked[me.key] === true;
  if (one.group === "on top" && !isThere) {
    return null;
  }
  const is = stateNow(sampling, one, me.key, me.at);
  const values = Object.assign(give(one, me.at), valuesIn(sampling, one.inside, within(me)), is);
  return withSearchState(sampling, one, me.key, me.at, values);
}
function withSearchState(
  { picked, inState }: Sampling,
  one: Needed,
  key: string,
  at: string,
  values: Values,
): Values {
  if (!hasSearchList(one)) {
    return values;
  }
  const pick = picked[`${key}/search`] ?? inState(one, at);
  const list = pick === undefined || pick === true ? undefined : pick;
  if (list?.includes("on its way")) {
    return openSample({ ...values, options: undefined });
  }
  if (list?.includes("empty")) {
    return openSample({ ...values, options: [] });
  }
  return list?.includes("open") ? openSample(values) : values;
}
/** No list has more of them. */
const ROWS: readonly number[] = Array.from({ length: 20 }, (_, row) => row);
/** Default states of a box or a row while nobody has chosen one yet. */
export function defaultStatesOf(inside: readonly Box[], row?: number): readonly string[] {
  const isAlways = inside.length > 0 && inside.every((kid) => kid.onlyIn !== undefined);
  if (row !== undefined) {
    const states = statesTogether(inside);
    const all = isAlways ? states : [...states, []];
    return all[row % all.length] ?? [];
  }
  return isAlways ? (inside.map(statesOf).find((all) => all.length > 0) ?? []) : [];
}
/** Each row is in the next one of its states, or in two that it takes to see something in there, and one of them is in none. */
function rowOf(sampling: Sampling, one: Needed, { key, at }: Around, row: number): Values {
  // One that always shows a part in the same state has none of them.
  const inside = one.states.length === 0 ? [] : insideOf(sampling.tree, one);
  const states = statesTogether(inside).map(packedStates);
  const all = isAlwaysInOne(sampling.tree, one) ? states : [...states, null];
  const me = { key, at: `${at}/${row}` };
  const own = states.length > 0 ? sampling.inState(one, me.at) : undefined;
  const is = states.length > 0 && {
    is: own === undefined ? all[row % all.length] : (packedStates(own) ?? null),
  };
  return Object.assign(sampling.give(one, me.at), valuesIn(sampling, one.inside, within(me)), is);
}
function stateNow(sampling: Sampling, one: Needed, key: string, at: string): Values {
  const { tree, picked, states, inState } = sampling;
  if (one.states.length === 0) {
    return faultNow(sampling, one, key, at);
  }
  const pick = picked[`${key}/is`];
  const isPicked = pick !== undefined && pick !== true;
  const first = insideOf(tree, one)
    .map((kid) => statesOf(kid))
    .find((all) => all.length > 0);
  const own = isPicked ? pick : inState(one, at);
  const is = own ?? (isAlwaysInOne(tree, one) ? (first ?? []) : []);
  states.set(one.box, is);
  return { is, ...faultNow(sampling, one, key, at) };
}
/** Whether something is wrong with a field. Then one sees the words that the drawing has for that. */
function faultNow({ picked, inState }: Sampling, one: Needed, key: string, at: string): Values {
  const pick = one.canBeWrong ? (picked[`${key}/wrong`] ?? inState(one, at)) : undefined;
  return pick !== undefined && pick !== true && pick.includes(WRONG) ? { wrong: true } : {};
}

const HALF = 50;
const NUMBERS = [HALF, 0, null] as const;
/**
 * Where the knob of a slider stands while no code says it: in the middle, as on a board. In a list, one also sees it at its first number, and
 * that there is none yet. `at` says which row it's in.
 */
export function numberAt(at: string): number | null {
  // A part used again stands there as well, and can be called "Lamp 2".
  const [, row = "0"] = /\/(\d+)\/[^/]*$/.exec(at) ?? [];
  return NUMBERS[Number(row) % NUMBERS.length] ?? null;
}

/** What a box says while no code gives it any words. */
export const saysOf = ({ box, entry }: Needed): string => box.words ?? entry.box.name;
/** A sun over hills, for whoever wants to see a picture where code would give one. Everywhere it's the same. */
const HILLS =
  "<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><rect width='240' height='240' fill='#b9cbd8'/>" +
  "<circle cx='168' cy='76' r='26' fill='#f3ead2'/><path d='M0 176 70 96l62 74 40-42 68 66v46H0z' fill='#6d8a7d'/></svg>";
/** What there is to choose from while no code says it. */
export const OPTIONS: readonly string[] = ["First", "Second", "Third"];
export function optionsFor(box: Box): readonly string[] {
  if (box.moreWords !== undefined || isOpenChoice(box)) {
    const examples = examplesOf(box);
    return examples.length > 0 ? examples : OPTIONS;
  }
  return OPTIONS;
}
/** Whether a choice's example options are all rating stars (`★` / `☆`). */
export function isStarChoice(box: Box): boolean {
  if (!(box.moreWords !== undefined || isOpenChoice(box))) {
    return false;
  }
  const examples = examplesOf(box);
  return examples.length > 0 && examples.every((one) => one === "★" || one === "☆");
}
export const starCountOf = (box: Box): number =>
  examplesOf(box).filter((one) => one === "★").length;
export function starOptions(total: number, count: number): readonly Option[] {
  return Array.from({ length: total }, (_, k) => ({
    id: k + 1,
    says: k < count ? "★" : "☆",
    called: k === 0 ? "1 star" : `${k + 1} stars`,
  }));
}
export const optionId = (one: Option): string | number => (typeof one === "object" ? one.id : one);
/** Options for sample/trial choices, giving star ratings accessible names and avoiding duplicate `id` collisions. */
export function choiceOptionsFor(box: Box, chosen?: unknown): readonly Option[] {
  if (isStarChoice(box)) {
    const count = typeof chosen === "number" ? chosen : 0;
    return starOptions(examplesOf(box).length, count);
  }
  const raw = optionsFor(box);
  return new Set(raw).size < raw.length ? raw.map((says, id) => ({ id, says })) : raw;
}
/** No browser reads a day or a color out of words. So these are the ones that one sees where a field isn't empty. */
const CHOSEN: Readonly<Partial<Record<Takes, string>>> = {
  ...{ date: "2027-03-12", birthday: "1990-05-17", time: "18:30", color: "#2155c4" },
};
/**
 * What fields and pictures get where they aren't empty: a field its own words, a choice its first option, and a picture that one. A field
 * for files always looks the same, whatever somebody has given to it.
 */
export const filledOf = (one: Needed): Values => {
  const { kind, takes = "name" } = one.box;
  if (kind === "choice") {
    if (isStarChoice(one.box)) {
      const count = starCountOf(one.box) || 1;
      const options = starOptions(examplesOf(one.box).length, count);
      return { value: one.box.several ? [count] : count, options };
    }
    const options = choiceOptionsFor(one.box);
    const ids = options.map(optionId);
    const firstOption = ids[0] ?? OPTIONS[0] ?? "First";
    const severalValue = isSearchChoice(one.box) ? ids.slice(0, 2) : [firstOption];
    return { value: one.box.several ? severalValue : firstOption, options };
  }
  return {
    ...(kind === "field" && !filesOf(takes) && { value: CHOSEN[takes] ?? saysOf(one) }),
    ...(kind === "slider" && { value: HALF }),
    ...(kind === "picture" && {
      ...{ src: `data:image/svg+xml,${encodeURIComponent(HILLS)}`, says: one.entry.box.name },
    }),
  };
};
/** While no code says how many files somebody can give at once, "files" are several, and a picture is one. */
export const takesSeveral = ({ takes }: Box): boolean => filesOf(takes) === "any";
const nothing = (): void => undefined;
const unsaid = (): undefined => undefined;
const PLAIN = {
  onPress: nothing,
  to: "#",
  value: "",
  onType: nothing,
  onFiles: nothing,
  options: OPTIONS,
  onChoose: nothing,
  on: true,
  onToggle: nothing,
};
function choiceValuesOf(box: Box, values: Values, remember: (value: unknown) => void): Values {
  if (isStarChoice(box)) {
    const total = examplesOf(box).length;
    const initial = box.on ? starCountOf(box) || 1 : 0;
    const value = box.several ? (initial > 0 ? [initial] : []) : initial > 0 ? initial : null;
    const onChoose = (next: unknown): void => {
      values["value"] = next;
      values["options"] = starOptions(total, typeof next === "number" ? next : 0);
    };
    return { value, options: starOptions(total, initial), onChoose };
  }
  const options = choiceOptionsFor(box);
  const ids = options.map(optionId);
  const first = ids[0] ?? null;
  const chosenSeveral = isSearchChoice(box) ? ids.slice(0, 2) : [first];
  const value = box.several
    ? box.on && first !== null
      ? chosenSeveral
      : []
    : box.on
      ? first
      : null;
  return { value, options, onChoose: remember };
}
export function ownOf(one: Needed, at = ""): Values {
  const { own, box } = one;
  const values: Values = Object.fromEntries(
    own.map((name) => [name, name === "says" ? saysOf(one) : PLAIN[name]]),
  );
  if ("on" in values) {
    values["on"] = box.on === true;
  }
  if (box.kind === "button" && box.many && box.on) {
    const row = /\/(\d+)$/.exec(at);
    values["on"] = row ? Number(row[1]) === 0 : true;
  }
  // A field shows what code says. So it has to remember, or nobody could type into it. And so does a choice.
  const remember = (value: unknown): void => {
    values["value"] = value;
  };
  if ("onType" in values) {
    values["onType"] = remember;
  }
  if ("onFiles" in values) {
    values["several"] = takesSeveral(box);
  }
  if (box.kind === "slider") {
    // Where nobody can pull it, one still sees its knob.
    Object.assign(values, { value: numberAt(at) }, "onChoose" in values && { onChoose: remember });
  } else if ("onChoose" in values) {
    Object.assign(values, choiceValuesOf(box, values, remember));
  }
  return values;
}
