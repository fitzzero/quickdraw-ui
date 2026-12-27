// The changes for when a box is there: always, or only in one state of the box around it.
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";
import { statesAround } from "#board/about";
import type { Laid } from "#board/lay";
import { alwaysThere, stateNamed } from "#board/states";

/** Somebody has typed what that state is called. Without a word, the box is always there. */
export function onlyIn(laid: Laid, path: string, words = ""): readonly Change[] {
  const state = stateNamed(words, statesAround(laid, path));
  if (state === entryAt(laid.tree, path)?.box.onlyIn) {
    return [];
  }
  return state === undefined
    ? alwaysThere(path)
    : [{ do: "set", box: path, facts: { onlyIn: state } }];
}
