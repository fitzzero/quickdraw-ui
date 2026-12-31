// What it means to type into a box. A plain box takes the words as its name. Whatever speaks says them, and its
// name goes along until somebody has chosen one. Nobody is ever told about names: one that the language can't
// have becomes the nearest one that it can.
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";
import { cleaned, isUndrawn, wrongName } from "#bones/names";
import { type Box, examplesOf, isOpenChoice, isSame, speaks, type Tree } from "#bones/tree";
import { isGiven, withoutNumber, wordFor } from "#board/labels";

/** The name that comes nearest to these words. Nothing comes back when nothing of them can stay. */
export function nameFor(words: string): string | undefined {
  const clean = cleaned(words);
  if (clean === "") {
    return undefined;
  }
  // A box called "Row" would show nothing itself.
  const name = isUndrawn({ name: clean }) ? `A ${clean.toLowerCase()}` : clean;
  const big = name.charAt(0).toUpperCase() + name.slice(1);
  return [name, big].find((one) => wrongName(one) === undefined) ?? `Box ${name}`;
}

function writeChoice(tree: Tree, box: string, there: Box, words: string): readonly Change[] {
  const lines = words
    .split("\n")
    .map((one) => one.trim())
    .filter(Boolean);
  if (isSame(lines, examplesOf(there))) {
    return [];
  }
  const [first, ...moreWords] = lines;
  if (first === undefined) {
    return [{ do: "set", box, facts: {}, not: ["words", "moreWords"] }];
  }
  const isNamedByWords =
    moreWords.length === 0 && !isOpenChoice(there) && follows(there) && !there.example;
  return [
    {
      do: "set",
      box,
      facts: { words: first, ...(moreWords.length > 0 && { moreWords }) },
      ...(moreWords.length === 0 && there.moreWords !== undefined && { not: ["moreWords"] }),
    },
    ...(isNamedByWords ? call(tree, box, nameFor(first) ?? wordFor(there.kind)) : []),
  ];
}
/** Types what a box says. The changes, or none when it says that already. */
export function write(tree: Tree, box: string, words: string): readonly Change[] {
  const there = entryAt(tree, box)?.box;
  if (!there || !speaks(there.kind)) {
    return call(tree, box, words);
  }
  if (there.kind === "choice") {
    return writeChoice(tree, box, there, words);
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
    ...(follows(there) && !there.example ? call(tree, box, name) : []),
  ];
}
/** Gives a box another name. No changes when it has that one already, or when nothing of it can stay. */
export function call(tree: Tree, box: string, words: string): readonly Change[] {
  const there = entryAt(tree, box)?.box;
  const name = nameFor(words);
  return !there || name === undefined || name === there.name ? [] : [{ do: "rename", box, name }];
}
/** Whether nobody has chosen its name: it's a given one, or the one that its words have made. */
export const follows = (box: Box): boolean =>
  isGiven(box) || withoutNumber(box.name) === withoutNumber(nameFor(box.words ?? "") ?? "");
