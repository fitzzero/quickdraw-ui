// What there is to choose from in a choice, and which one is chosen, as code gives it right now. That can come from a server. So all of
// it is read here, once for every player, and whatever is no option is left out. Only the word `choice` brings this along.
import { type Box, examplesOf, type Facts } from "#bones/tree";
import type { Each } from "#draw/needs";
import { handsOf, isObject, isWrong } from "#engine/given";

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
