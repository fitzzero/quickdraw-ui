// What a word says, in parts: letters, links that one can press, and [2], which means the second pin of its thread.
import type { Pin } from "#board/wire";

/** The most that somebody says in one go, in letters, and points at. */
export const [MOST_LETTERS, MOST_PINS] = [2000, 20];
/** The longest name of a thread. */
export const MOST_TITLE = 120;

export type Part =
  | { readonly text: string }
  /** It begins with https://, and nothing else is a link. */
  | { readonly link: string }
  | { readonly pin: Pin };

/** An address, up to the mark that ends the sentence around it. */
const LINKED = /https:\/\/[^\s<>"'`]*[^\s<>"'`.,;:!?)\]}]/;
const PARTS = new RegExp(`(${LINKED.source}|\\[\\d{1,4}\\])`);

export function partsOf(says: string, pins: readonly Pin[]): readonly Part[] {
  const parts: Part[] = [];
  for (const one of says.split(PARTS)) {
    const pin = /^\[\d+\]$/.test(one) ? pins.find(({ n }) => `[${n}]` === one) : undefined;
    const last = parts.at(-1);
    if (pin) {
      parts.push({ pin });
    } else if (LINKED.test(one)) {
      parts.push({ link: one });
    } else if (last && "text" in last) {
      // A number in brackets that is no pin.
      parts[parts.length - 1] = { text: last.text + one };
    } else if (one !== "") {
      parts.push({ text: one });
    }
  }
  return parts;
}

/** The name of a box is the last part of its address. */
const nameOf = ({ n, on }: Pin): string => on?.slice(on.lastIndexOf(".") + 1) ?? `[${n}]`;
/** The same as one line without any signs. A pin is the name of its box there. */
export const lineOf = (says: string, pins: readonly Pin[] = []): string =>
  partsOf(says, pins)
    .map((one) => ("pin" in one ? nameOf(one.pin) : "link" in one ? one.link : one.text))
    .join("")
    .replaceAll(/\s+/g, " ")
    .trim();

/** So long the first words are that a thread is called by, in letters. */
const LONG = 60;
/** What a thread is called until somebody gives it a name. */
export function firstWords(says: string): string {
  const line = lineOf(says.trim().split("\n")[0] ?? "");
  const letters = [...line];
  if (letters.length <= LONG) {
    return line;
  }
  const cut = letters.slice(0, LONG).join("");
  // Some languages have no room between words.
  const at = cut.lastIndexOf(" ");
  return `${(at > LONG / 2 ? cut.slice(0, at) : cut).trimEnd()}…`;
}
