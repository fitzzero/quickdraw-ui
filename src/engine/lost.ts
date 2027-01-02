// A page can show a part always in one of its states. When the button of a menu is never there in that one, nobody can open the menu on
// that page. So the page is drawn without it, and whoever says what there is to open asks here. Code is still asked for it: no type
// could say at which button a menu stands.
import type { Box, Tree } from "#bones/tree";
import { type Needed, needs } from "#bones/needs";
import { showsInState } from "#bones/shown-as";
import { isList, read } from "#engine/nodes";

const known = new WeakMap<Needed, ReadonlySet<Needed>>();
/** What one never sees on a page for that reason, as `needs` has it, also in the rows of its lists. Worked out once a drawing. */
export function lostOn(tree: Tree, page: string): ReadonlySet<Needed> {
  const code = needs(tree, page);
  const before = known.get(code);
  if (before) {
    return before;
  }
  const lost = new Set<Needed>();
  const look = (box: Box, given: Needed | undefined, as?: readonly string[]): void => {
    const list = read(tree, box, given, as);
    list.lost.forEach(({ needed }) => needed && lost.add(needed));
    const [, ...others] = list.nodes;
    others.filter(isList).forEach((one) => look(one.box, one.needed, one.as));
  };
  if (showsInState(tree, code.entry.box)) {
    look(code.entry.box, code);
  }
  known.set(code, lost);
  return lost;
}
