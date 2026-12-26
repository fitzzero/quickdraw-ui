// What it means to type into a box. A plain box takes the words as its name. Whatever speaks says them, and its
// name goes along until somebody has chosen one. Nobody is ever told about names: one that the language can't
// have becomes the nearest one that it can.
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";
import { isUndrawn, wrongName } from "#bones/names";
import type { Box, Kind, Tree } from "#bones/tree";
import { isGiven, withoutNumber, wordFor } from "#board/labels";

const SPEAKS = new Set<Kind | undefined>(["title", "text", "button", "link", "field", "toggle"]);
/** Whether a box shows words of its own, and not its name. */
export const speaks = (kind: Kind | undefined): boolean => SPEAKS.has(kind);

/** Nobody reads a longer one. */
const MOST = 60;
/** The name that comes nearest to these words. Nothing comes back when nothing of them can stay. */
export function nameFor(words: string): string | undefined {
  const clean = words
    .replaceAll(/->|[.:,/"`\\\p{Cc}\u2028\u2029]/gu, " ")
    .replaceAll(/\s+/g, " ")
    .trim()
    .slice(0, MOST)
    .trim();
  if (clean === "") {
    return undefined;
  }
  // A box called "Row" would show nothing itself.
  const name = isUndrawn({ name: clean }) ? `A ${clean.toLowerCase()}` : clean;
  const big = name.charAt(0).toUpperCase() + name.slice(1);
  return [name, big].find((one) => wrongName(one) === undefined) ?? `Box ${name}`;
}

/** Types what a box says. The changes, or none when it says that already. */
export function write(tree: Tree, box: string, words: string): readonly Change[] {
  const there = entryAt(tree, box)?.box;
  if (!there || !speaks(there.kind)) {
    return call(tree, box, words);
  }
  const says = words.trim();
  if (says === (there.words ?? "")) {
    return [];
  }
  if (says === "") {
    return [{ do: "set", box, facts: {}, not: ["words"] }];
  }
  // No name can be made of "...". Then it's called by what it is again, and not by what it said before.
  const name = nameFor(says) ?? wordFor(there.kind);
  return [
    { do: "set", box, facts: { words: says } },
    ...(follows(there) ? call(tree, box, name) : []),
  ];
}
/** Gives a box another name. No changes when it has that one already, or when nothing of it can stay. */
export function call(tree: Tree, box: string, words: string): readonly Change[] {
  const there = entryAt(tree, box)?.box;
  const name = nameFor(words);
  return !there || name === undefined || name === there.name ? [] : [{ do: "rename", box, name }];
}
/** Whether nobody has chosen its name: it's a given one, or the one that its words have made. */
const follows = (box: Box): boolean =>
  isGiven(box) || withoutNumber(box.name) === withoutNumber(nameFor(box.words ?? "") ?? "");
