// Option parsing, chosen-id tracking, diacritic-insensitive search filtering, and label caching for
// `choice`. Imported and re-exported by `#engine/options` so there are no circular imports.
import { type Box, examplesOf, type Facts } from "#bones/tree";
import type { Each } from "#draw/needs";
import { handsOf, isObject, isWrong, type Part } from "#engine/given";

export interface OptionNow {
  readonly id: string | number;
  readonly says: string;
  readonly called?: string | undefined;
}
function givenIn(given: unknown): readonly unknown[] {
  const options: unknown = handsOf(given).options;
  return Array.isArray(options) ? options : [];
}
function idOf(one: unknown): OptionNow["id"] | undefined {
  const id = isObject(one) ? one["id"] : one;
  return typeof id === "string" || typeof id === "number" ? id : undefined;
}
const ODD = /[\t\n\f\r]|^ | $| {2}/;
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
  const called =
    isObject(one) && typeof one["called"] === "string" ? tidy(one["called"]) : undefined;
  return {
    id,
    says: (isObject(one) && tidy(one["says"])) || tidy(String(id)),
    ...(called !== undefined && called !== "" && { called }),
  };
}
export const NO_OPTIONS: readonly OptionNow[] = [];
const knownOptions = new WeakMap<readonly unknown[], readonly OptionNow[]>();
export const hasOptions = (given: unknown): boolean =>
  givenIn(given).some((one) => idOf(one) !== undefined);
export function optionsIn(given: unknown): readonly OptionNow[] {
  const raw = givenIn(given);
  if (raw.length === 0) {
    return NO_OPTIONS;
  }
  const known = knownOptions.get(raw);
  if (known) {
    return known;
  }
  const all = raw.flatMap((one) => optionNow(one) ?? []);
  knownOptions.set(raw, all);
  return all;
}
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

export const BOARD_OPTIONS = ["First", "Second", "Third"] as const;
export function boardOptionsOf(box: Pick<Facts, "words" | "moreWords">): readonly OptionNow[] {
  const said = examplesOf(box);
  const words = said.length > 0 ? said : BOARD_OPTIONS;
  return words.map((says, id) => ({ id, says }));
}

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
  readonly called?: string | undefined;
  readonly on: boolean;
  readonly onToggle: ((on: boolean) => void) | null | undefined;
  readonly wrong: boolean;
}
const knownRows = new WeakMap<object, { readonly box: Box; readonly each: Each<OptionRow> }>();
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
        ...(item.called !== undefined && { called: item.called }),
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
        ...(item.called !== undefined && { called: item.called }),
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

export function toggledSearchIds(
  given: unknown,
  id: string | number,
): readonly (string | number)[] {
  const before = searchChosenIds(given);
  return before.includes(id) ? before.filter((one) => one !== id) : [...before, id];
}

const labelCaches = new WeakMap<object, Map<number, Map<string | number, string>>>();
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

export function chosenChipsOf(part: object, at: number, given: unknown): readonly OptionNow[] {
  const cache = labelsForChoice(part, at, given);
  return searchChosenIds(given).map((id) => ({ id, says: cache.get(id) ?? String(id) }));
}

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
