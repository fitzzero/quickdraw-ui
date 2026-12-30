// For tests only: a text of which other words stand out each time.
import { link } from "#draw/draw";
import type { Linked } from "#engine/linked";
import type { Words } from "#engine/marks";
import { bold, code, words } from "#marks/words";

const nothing = (): void => undefined;
/** Cuts a text anywhere but in the middle of a sign, and lets some of the pieces stand out. `next` gives random numbers below 1. */
export function cut(says: string, next: () => number): Words {
  const letters = [...says];
  const pieces: (string | Words | Linked)[] = [];
  for (let from = 0, to = 0; from < letters.length; from = to) {
    to = from + 1 + Math.floor(next() * 24);
    const one = letters.slice(from, to).join("");
    const half = one.length >> 1;
    const ways = [
      ...[one, one, one, bold(one), code(one), bold(code(one))],
      ...[link(one, "/plans/7"), bold(link(code(one), nothing))],
      // One in which only a part is bold.
      link(words(one.slice(0, half), bold(one.slice(half))), `/plans/${from}`),
    ];
    pieces.push(ways[Math.floor(next() * ways.length)] ?? one);
  }
  return words(...pieces);
}
