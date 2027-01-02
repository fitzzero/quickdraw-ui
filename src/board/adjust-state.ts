// The changes for what code decides in a page that runs: when a box is there, in which state a part is, and what it really says.
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";
import { isSame, packedStates } from "#bones/tree";
import { statesAround } from "#board/about";
import { wordFor } from "#board/labels";
import type { Laid } from "#board/lay";
import { alwaysThere, pressedIn, showsAs, stateNamed } from "#board/states";
import { call, follows, nameFor } from "#board/write";

/** Somebody has typed what that state is called. Without a word, the box is always there. */
export function onlyIn(laid: Laid, path: string, words = ""): readonly Change[] {
  const known = statesAround(laid, path);
  const state = packedStates(words.split(",").flatMap((part) => stateNamed(part, known) ?? []));
  if (isSame(state, entryAt(laid.tree, path)?.box.onlyIn)) {
    return [];
  }
  return state === undefined
    ? alwaysThere(path)
    : [{ do: "set", box: path, facts: { onlyIn: state } }];
}
/** Somebody has pressed on a state in which one always sees the part here, or doesn't yet. With "", the app says it again. */
export function shownAs({ tree }: Laid, path: string, state: string): readonly Change[] {
  const box = entryAt(tree, path)?.box;
  return box?.same === undefined
    ? []
    : showsAs(tree, path, state === "" ? undefined : pressedIn(tree, box, state));
}
/**
 * What it says is only an example from now on, or isn't one any more. A name that its words have made goes along: code
 * gives the real words under the name of the box, and nobody wants that to be "Ada".
 */
export function asExample({ tree }: Laid, path: string): readonly Change[] {
  const box = entryAt(tree, path)?.box;
  if (box?.words === undefined) {
    return [];
  }
  const { kind, words, example } = box;
  const name = (example && nameFor(words)) || wordFor(kind);
  return [
    {
      do: "set",
      box: path,
      ...(example ? { facts: {}, not: ["example"] } : { facts: { example: true } }),
    },
    ...(follows(box) ? call(tree, path, name) : []),
  ];
}
