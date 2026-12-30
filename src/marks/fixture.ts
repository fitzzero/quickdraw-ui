// For tests only: a text of which other words stand out each time.
import type { Words } from "#engine/marks";
import { bold, code, words } from "#marks/words";

/** Cuts a text anywhere but in the middle of a sign, and lets some of the pieces stand out. `next` gives random numbers below 1. */
export function cut(says: string, next: () => number): Words {
  const letters = [...says];
  const pieces: (string | Words)[] = [];
  for (let from = 0, to = 0; from < letters.length; from = to) {
    to = from + 1 + Math.floor(next() * 24);
    const one = letters.slice(from, to).join("");
    const ways = [one, one, bold(one), code(one), bold(code(one))];
    pieces.push(ways[Math.floor(next() * ways.length)] ?? one);
  }
  return words(...pieces);
}
