// What there is to choose from in a choice, and which one is chosen, as code gives it right now. That can come from a server. So all of
// it is read here, once for every player, and whatever is no option is left out. Only the word `choice` brings this along.
import { handsOf, isObject } from "#engine/given";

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
/** Whether there is anything to choose from. */
export const hasOptions = (given: unknown): boolean =>
  givenIn(given).some((one) => idOf(one) !== undefined);
/** All of them, in their order. */
export const optionsIn = (given: unknown): readonly OptionNow[] =>
  givenIn(given).flatMap((one) => optionNow(one) ?? []);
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
