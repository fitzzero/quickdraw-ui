// What there is to choose from in a choice, and which one is chosen, as code gives it right now. That can come from a server. So all of
// it is read here, once for every player, and whatever is no option is left out. Only the word `choice` brings this along.
import { type Box, examplesOf, type Facts, isSearchChoice } from "#bones/tree";
import type { Each, Press } from "#draw/needs";
import { handsOf, isObject, isOff, isWrong, type Part } from "#engine/given";
import type { Cell } from "#engine/page";

export { isSearchChoice } from "#bones/tree";
export type { Hands, Part, Spot } from "#engine/given";
export { handsOf, isOff, isOn, rectOf } from "#engine/given";
export { heardName } from "#engine/heard";
export { isLong } from "#engine/list";
export { type Cell, isChoice } from "#engine/page";

/** One of those that somebody can choose: what code calls it, and what one reads. */
export interface OptionNow {
  readonly id: string | number;
  readonly says: string;
}
function givenIn(given: unknown): readonly unknown[] {
  const options: unknown = handsOf(given).options;
  return Array.isArray(options) ? options : [];
}
/** What code calls one of them. Whatever has no such name is none. */
function idOf(one: unknown): OptionNow["id"] | undefined {
  const id = isObject(one) ? one["id"] : one;
  return typeof id === "string" || typeof id === "number" ? id : undefined;
}
/** A page can have thousands of them, and nearly all have words that need nothing of what comes below. */
const ODD = /[\t\n\f\r]|^ | $| {2}/;
/** Without words that are text, one is called by its id. A browser joins blanks and leaves out those at both ends, and so does this. */
function optionNow(one: unknown): OptionNow | undefined {
  const id = idOf(one);
  if (id === undefined) {
    return undefined;
  }
  const tidy = (text: unknown): string => {
    const words = typeof text === "string" ? text : "";
    return ODD.test(words)
      ? words.replaceAll(/[\t\n\f\r ]+/g, " ").replaceAll(/^ | $/g, "")
      : words;
  };
  return { id, says: (isObject(one) && tidy(one["says"])) || tidy(String(id)) };
}
const NONE: readonly OptionNow[] = [];
const knownOptions = new WeakMap<readonly unknown[], readonly OptionNow[]>();
/** Whether there is anything to choose from. */
export const hasOptions = (given: unknown): boolean =>
  givenIn(given).some((one) => idOf(one) !== undefined);
/** All of them, in their order. */
export function optionsIn(given: unknown): readonly OptionNow[] {
  const raw = givenIn(given);
  if (raw.length === 0) {
    return NONE;
  }
  const known = knownOptions.get(raw);
  if (known) {
    return known;
  }
  const all = raw.flatMap((one) => optionNow(one) ?? []);
  knownOptions.set(raw, all);
  return all;
}
/** The one that is chosen, by its number among them. It's -1 as long as none is, or when code calls none of them so. */
export function chosenAt(given: unknown): number {
  const { value } = handsOf(given);
  let at = -1;
  for (const one of givenIn(given)) {
    const id = idOf(one);
    at += id === undefined ? 0 : 1;
    if (id !== undefined && id === value) {
      return at;
    }
  }
  return -1;
}

/** What a choice shows on a board when the drawing gives it no example options of its own. */
export const BOARD_OPTIONS = ["First", "Second", "Third"] as const;
export function boardOptionsOf(box: Pick<Facts, "words" | "moreWords">): readonly OptionNow[] {
  const said = examplesOf(box);
  const words = said.length > 0 ? said : BOARD_OPTIONS;
  return words.map((says, id) => ({ id, says }));
}

/** All option ids that are chosen right now in a choice for several, in the order of its options. */
export function chosenIdsIn(given: unknown): readonly (string | number)[] {
  const { value } = handsOf(given);
  if (!Array.isArray(value) || value.length === 0) {
    return [];
  }
  const wanted = new Set<unknown>(value);
  return optionsIn(given)
    .filter(({ id }) => wanted.has(id))
    .map(({ id }) => id);
}
/** The list of chosen ids after somebody has turned this option on or off. */
export function toggledIds(given: unknown, id: string | number): readonly (string | number)[] {
  const before = chosenIdsIn(given);
  if (before.includes(id)) {
    return before.filter((one) => one !== id);
  }
  const wanted = new Set([...before, id]);
  const ordered = optionsIn(given)
    .filter((one) => wanted.has(one.id))
    .map((one) => one.id);
  return ordered.includes(id) ? ordered : [...ordered, id];
}

export interface OptionRow {
  readonly says: string;
  readonly on: boolean;
  readonly onToggle: ((on: boolean) => void) | null | undefined;
  readonly wrong: boolean;
}
const knownRows = new WeakMap<object, { readonly box: Box; readonly each: Each<OptionRow> }>();
/** What an open choice gives to its repeated `Option` box, as `each(...)` would. */
export function openRowsOf(box: Box, given: unknown): Each<OptionRow> {
  if (isObject(given)) {
    const known = knownRows.get(given);
    if (known?.box === box) {
      return known.each;
    }
  }
  const items = optionsIn(given);
  const { onChoose } = handsOf(given);
  const isDead = onChoose === null || (box.disabled === true && onChoose === undefined);
  const wrong = isWrong(given);
  let each: Each<OptionRow>;
  if (box.several) {
    const chosen = chosenIdsIn(given);
    const chosenSet = new Set(chosen);
    const shared = `${wrong}:${isDead}:${chosen.map((id) => `${typeof id}:${JSON.stringify(id)}`).join(",")}`;
    each = {
      items,
      shared,
      row: (item: OptionNow) => ({
        says: item.says,
        on: chosenSet.has(item.id),
        onToggle: isDead
          ? null
          : typeof onChoose === "function"
            ? (on: boolean) => {
                if (on !== chosenSet.has(item.id)) {
                  (onChoose as (values: readonly (string | number)[]) => void)(
                    toggledIds(given, item.id),
                  );
                }
              }
            : undefined,
        wrong,
      }),
    };
  } else {
    const at = chosenAt(given);
    const shared = `${wrong}:${isDead}:${at}`;
    each = {
      items,
      shared,
      row: (item: OptionNow) => ({
        says: item.says,
        on: at >= 0 && item === items[at],
        onToggle: isDead
          ? null
          : typeof onChoose === "function"
            ? () => (onChoose as (value: string | number) => void)(item.id)
            : undefined,
        wrong,
      }),
    };
  }
  if (isObject(given)) {
    knownRows.set(given, { box, each });
  }
  return each;
}

// --- searchable choices and the `<Choice>.Options` popup

export const DEFAULT_EMPTY = "Nothing fits";
export const DEFAULT_WAITING = "One moment…";

const DIACRITICS = /\p{M}+/gu;
const fold = (text: string): string => text.normalize("NFKD").replace(DIACRITICS, "").toLowerCase();
const foldedCache = new WeakMap<readonly OptionNow[], readonly string[]>();
function foldedOf(options: readonly OptionNow[]): readonly string[] {
  const cached = foldedCache.get(options);
  if (cached) {
    return cached;
  }
  const folded = options.map(({ says }) => fold(says));
  foldedCache.set(options, folded);
  return folded;
}

/**
 * Filters `options` by `query` without diacritics or case, ranking prefix matches before
 * substring matches while keeping their relative order, and skipping `excludedIds`.
 */
export function filterOptions(
  options: readonly OptionNow[],
  query: string,
  excludedIds?: ReadonlySet<string | number>,
): readonly OptionNow[] {
  const trimmed = fold(query.trim());
  const hasExcluded = excludedIds !== undefined && excludedIds.size > 0;
  if (trimmed === "") {
    return hasExcluded ? options.filter(({ id }) => !excludedIds.has(id)) : options;
  }
  const folded = foldedOf(options);
  const prefixes: OptionNow[] = [];
  const substrings: OptionNow[] = [];
  for (let k = 0; k < options.length; k++) {
    const option = options[k] as OptionNow;
    if (hasExcluded && excludedIds.has(option.id)) {
      continue;
    }
    const text = folded[k] ?? "";
    const index = text.indexOf(trimmed);
    if (index === 0) {
      prefixes.push(option);
    } else if (index > 0) {
      substrings.push(option);
    }
  }
  return prefixes.length === 0
    ? substrings
    : substrings.length === 0
      ? prefixes
      : [...prefixes, ...substrings];
}

/** All chosen option ids in a `several` search choice, kept in their chosen order even when `options` only holds search results. */
export function searchChosenIds(given: unknown): readonly (string | number)[] {
  const { value } = handsOf(given);
  if (!Array.isArray(value) || value.length === 0) {
    return [];
  }
  const seen = new Set<string | number>();
  const out: (string | number)[] = [];
  for (const one of value) {
    if ((typeof one === "string" || typeof one === "number") && !seen.has(one)) {
      seen.add(one);
      out.push(one);
    }
  }
  return out;
}

/** The chosen ids of a `several` search choice after adding or removing `id`. */
export function toggledSearchIds(
  given: unknown,
  id: string | number,
): readonly (string | number)[] {
  const before = searchChosenIds(given);
  return before.includes(id) ? before.filter((one) => one !== id) : [...before, id];
}

const labelCaches = new WeakMap<object, Map<number, Map<string | number, string>>>();
/** Remembers option labels seen for a choice so chips and chosen values keep their words when `options` changes. */
export function labelsForChoice(
  part: object,
  at: number,
  given: unknown,
): ReadonlyMap<string | number, string> {
  let byCell = labelCaches.get(part);
  if (!byCell) {
    byCell = new Map();
    labelCaches.set(part, byCell);
  }
  let cache = byCell.get(at);
  if (!cache) {
    cache = new Map();
    byCell.set(at, cache);
  }
  for (const { id, says } of optionsIn(given)) {
    cache.set(id, says);
  }
  return cache;
}

/** Chosen `{ id, says }` items for a `several` search choice, preserving labels from earlier `options`. */
export function chosenChipsOf(part: object, at: number, given: unknown): readonly OptionNow[] {
  const cache = labelsForChoice(part, at, given);
  return searchChosenIds(given).map((id) => ({ id, says: cache.get(id) ?? String(id) }));
}

/** Display text of the chosen option in a single choice, preserving its label even if `options` changes. */
export function chosenLabelOf(part: object, at: number, given: unknown): string {
  const cache = labelsForChoice(part, at, given);
  const { value } = handsOf(given);
  if (typeof value === "string" || typeof value === "number") {
    const index = chosenAt(given);
    return index >= 0
      ? (optionsIn(given)[index]?.says ?? String(value))
      : (cache.get(value) ?? String(value));
  }
  return "";
}

const OPEN_SAMPLE = Symbol.for("quickdraw.choice-open");
/** Marks a sample or trial choice value as initially open so `<Choice>.Options` renders in static HTML and Trial. */
export function openChoiceSample<T extends object>(given: T): T {
  return Object.defineProperty({ ...given }, OPEN_SAMPLE, { value: true, enumerable: false });
}
export const isChoiceSampleOpen = (given: unknown): boolean =>
  isObject(given) && OPEN_SAMPLE in given;

const customSelects = new WeakMap<Part, Set<number>>();
export function markCustomSelect(part: Part, choiceAt: number): void {
  let set = customSelects.get(part);
  if (!set) {
    set = new Set();
    customSelects.set(part, set);
  }
  set.add(choiceAt);
}
export const isCustomSelect = (part: Part, choiceAt: number): boolean =>
  customSelects.get(part)?.has(choiceAt) === true;

export const optionRowId = (listId: number, index: number): string => `qd-${listId}-${index}`;

export interface LiveChoice {
  readonly isOpen: boolean;
  readonly query: string;
  readonly markedIndex: number;
  /** True while an async `onSearch` request is in flight and the previous `options` array is stale. */
  readonly isWaiting: boolean;
  readonly onPick?: ((option: OptionNow) => void) | undefined;
}
const liveChoices = new WeakMap<Part, Map<number, LiveChoice>>();
export function setLiveChoice(part: Part, choiceAt: number, state: LiveChoice | undefined): void {
  let byCell = liveChoices.get(part);
  if (!byCell) {
    if (!state) {
      return;
    }
    byCell = new Map();
    liveChoices.set(part, byCell);
  }
  if (state) {
    byCell.set(choiceAt, state);
  } else {
    byCell.delete(choiceAt);
  }
}
export const liveChoiceOf = (part: Part, choiceAt: number): LiveChoice | undefined =>
  liveChoices.get(part)?.get(choiceAt);

export interface PopupState {
  readonly isOpen: boolean;
  readonly isWaiting: boolean;
  readonly items: readonly OptionNow[];
  readonly markedIndex: number;
  readonly statusWords: string;
}
function filteredPopupItems(box: Box, given: unknown, query: string): readonly OptionNow[] {
  const all = optionsIn(given);
  if (!isSearchChoice(box)) {
    return all;
  }
  const excluded = box.several ? new Set(searchChosenIds(given)) : undefined;
  if (handsOf(given).onSearch === undefined) {
    return filterOptions(all, query, excluded);
  }
  return excluded && excluded.size > 0 ? all.filter(({ id }) => !excluded.has(id)) : all;
}

const CLOSED_POPUP: PopupState = {
  isOpen: false,
  isWaiting: false,
  items: NONE,
  markedIndex: -1,
  statusWords: "",
};

function markedPopupIndex(
  choiceCell: Cell,
  given: unknown,
  live: LiveChoice | undefined,
  count: number,
): number {
  const rawMark = live
    ? live.markedIndex
    : choiceCell.box.several
      ? 0
      : Math.max(0, chosenAt(given));
  return rawMark < 0 ? -1 : Math.min(rawMark, count - 1);
}

export function popupStateOf(part: Part, choiceCell: Cell, given: unknown): PopupState {
  const live = liveChoiceOf(part, choiceCell.at);
  const wantsOpen = live ? live.isOpen : isChoiceSampleOpen(given);
  if (!wantsOpen || isOff(choiceCell, given)) {
    return CLOSED_POPUP;
  }
  const { options, empty, waiting } = handsOf(given);
  if (live?.isWaiting === true || options === undefined) {
    return {
      ...CLOSED_POPUP,
      isOpen: true,
      isWaiting: true,
      statusWords: waiting ?? DEFAULT_WAITING,
    };
  }
  const items = filteredPopupItems(choiceCell.box, given, live?.query ?? "");
  if (items.length === 0) {
    const statusWords = isSearchChoice(choiceCell.box) ? (empty ?? DEFAULT_EMPTY) : "";
    return { ...CLOSED_POPUP, isOpen: true, statusWords };
  }
  const markedIndex = markedPopupIndex(choiceCell, given, live, items.length);
  return { isOpen: true, isWaiting: false, items, markedIndex, statusWords: "" };
}

export const isOptionsShown = (part: Part, choiceCell: Cell, given: unknown): boolean =>
  popupStateOf(part, choiceCell, given).isOpen &&
  (popupStateOf(part, choiceCell, given).items.length > 0 ||
    popupStateOf(part, choiceCell, given).statusWords !== "");

export const optionsStatusOf = (part: Part, choiceCell: Cell, given: unknown): string =>
  popupStateOf(part, choiceCell, given).statusWords;

export function isOptionsPartGiven(part: Part, cell: Cell, given: unknown): boolean {
  const choice = cell.choiceAt === undefined ? undefined : part.list.cells[cell.choiceAt];
  if (!choice) {
    return false;
  }
  if (cell.isOptions) {
    return isOptionsShown(part, choice, given);
  }
  if (cell.isOptionsStatus) {
    return optionsStatusOf(part, choice, given) !== "";
  }
  return Boolean(
    cell.rows && cell.isListOption && popupStateOf(part, choice, given).items.length > 0,
  );
}

export interface ListOptionRow {
  readonly says: string;
  readonly on: boolean;
  readonly onPress: Press;
}
export function listRowsOf(part: Part, choiceCell: Cell, given: unknown): Each<ListOptionRow> {
  const state = popupStateOf(part, choiceCell, given);
  const { items, markedIndex } = state;
  const live = liveChoiceOf(part, choiceCell.at);
  const { onChoose } = handsOf(given);
  const isDead = onChoose === null || (choiceCell.box.disabled === true && onChoose === undefined);
  const marked = markedIndex >= 0 ? items[markedIndex] : undefined;
  const markKey = marked ? `${typeof marked.id}:${marked.id}` : "";
  return {
    items,
    shared: `${isDead}:${markKey}`,
    row: (item: OptionNow) => ({
      says: item.says,
      on: marked !== undefined && item.id === marked.id,
      onPress: isDead
        ? null
        : () => {
            if (live?.onPick) {
              live.onPick(item);
              return;
            }
            if (typeof onChoose !== "function") {
              return;
            }
            if (choiceCell.box.several) {
              (onChoose as (values: readonly (string | number)[]) => void)(
                toggledSearchIds(given, item.id),
              );
            } else {
              (onChoose as (value: string | number) => void)(item.id);
            }
          },
    }),
  };
}
