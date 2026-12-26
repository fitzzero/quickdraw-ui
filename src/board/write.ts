// What it means to type into a box. A plain box takes the words as its name, and whatever speaks says them.
// Nobody is ever told about names: one that the language can't have becomes the nearest one that it can.
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";
import { isUndrawn, wrongName } from "#bones/names";
import type { Kind, Tree } from "#bones/tree";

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

/** The changes, or none when the box says that already. */
export function write(tree: Tree, box: string, words: string): readonly Change[] {
  const there = entryAt(tree, box)?.box;
  const says = words.trim();
  if (there && speaks(there.kind)) {
    const isOld = says === (there.words ?? "");
    const facts = says === "" ? {} : { words: says };
    return isOld ? [] : [{ do: "set", box, facts, ...(says === "" && { not: ["words"] }) }];
  }
  const name = nameFor(says);
  return !there || name === undefined || name === there.name ? [] : [{ do: "rename", box, name }];
}
