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
  if (showsInState(tree, code.entry.box)) {
    const queue: {
      readonly box: Box;
      readonly given: Needed | undefined;
      readonly as?: readonly string[];
    }[] = [{ box: code.entry.box, given: code }];
    for (let at = 0; at < queue.length; at += 1) {
      const { box, given, as } = queue[at] as (typeof queue)[number];
      const list = read(tree, box, given, as);
      for (const { needed } of list.lost) {
        if (needed) {
          lost.add(needed);
        }
      }
      for (let k = 1; k < list.nodes.length; k += 1) {
        const one = list.nodes[k];
        if (one && isList(one)) {
          queue.push({ box: one.box, given: one.needed, as: one.as });
        }
      }
    }
  }
  known.set(code, lost);
  return lost;
}
