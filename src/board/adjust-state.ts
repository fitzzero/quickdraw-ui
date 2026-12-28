// The changes for what code decides in a page that runs: when a box is there, and what it really says.
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";
import { insteadOf } from "#bones/shown-as";
import { asOf, isSame, packedStates } from "#bones/tree";
import { statesAround } from "#board/about";
import { wordFor } from "#board/labels";
import type { Laid } from "#board/lay";
import { alwaysThere, stateNamed } from "#board/states";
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
/**
 * Somebody has chosen in which state one always sees the part here. That takes the place of those that one sees instead of it.
 * One that is chosen already goes, and without any the app says it again.
 */
export function shownAs({ tree }: Laid, path: string, state = ""): readonly Change[] {
  const box = entryAt(tree, path)?.box;
  if (box?.same === undefined) {
    return [];
  }
  const [now, instead] = [asOf(box), insteadOf(tree, box, state)];
  const others = now.filter((one) => state !== "" && one !== state && !instead.includes(one));
  const as = packedStates(state === "" || now.includes(state) ? others : [...others, state]);
  if (isSame(as, box.as)) {
    return [];
  }
  return [
    {
      do: "set",
      box: path,
      ...(as === undefined ? { facts: {}, not: ["as"] } : { facts: { as } }),
    },
  ];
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
