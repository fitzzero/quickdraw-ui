// When a part goes that everybody always sees in the same state, only what they see of it stays. All that one never sees then goes
// along with it.
import { join } from "#bones/address";
import { insideAs, statesWithin } from "#bones/shown-as";
import { packedStates } from "#bones/tree";
import type { Work } from "#board/work";

/** Of what is in the box at this address, only that stays, and it's always there. `goes` takes a box away, whatever others need of it. */
export function keepOnly(
  work: Work,
  path: string,
  as: readonly string[],
  goes: (path: string) => void,
): void {
  const box = work.boxAt(path);
  if (box.same !== undefined) {
    // What it shows itself is somewhere else, and others can see that in another state.
    const known = statesWithin(work.tree, box);
    const own = packedStates(as.filter((state) => known.has(state)));
    work.set(path, own !== undefined && box.as === undefined ? { as: own } : {});
    return;
  }
  const { all } = insideAs(work.tree, box, as);
  for (const kid of box.inside ?? []) {
    const [at, there] = [join(path, kid.name), all.find((one) => one.box === kid)];
    if (!there) {
      goes(at);
      continue;
    }
    if (there.always) {
      work.always(at);
    }
    keepOnly(work, at, as, goes);
  }
}
