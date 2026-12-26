// The same box once more, with all that is in it, right behind the first one.
import type { Change } from "#bones/act";
import { around, entryAt, isIn, join } from "#bones/address";
import { listIn } from "#bones/edit";
import type { Tree } from "#bones/tree";
import { freeName } from "#board/fit";
import { mapBox, now } from "#board/follow";

export interface Copied {
  readonly changes: readonly Change[];
  /** The address of the new one. */
  readonly box: string;
}
/** Nothing comes back when there is no box at this address. */
export function copyOf(tree: Tree, path: string): Copied | undefined {
  const box = entryAt(tree, path)?.box;
  if (!box) {
    return undefined;
  }
  const into = around(path);
  const name = freeName(box.name, listIn(tree, into));
  const to = join(into, name);
  // What points to something in the box points to the same thing in the copy, such as a dialog to its page.
  const moved = new Map([[path, to]]);
  const anew = (address: string): string => now(address, moved);
  // And whatever leads somewhere from the box leads there from the copy.
  const arrows = tree.arrows
    .filter(({ from }) => isIn(from, path))
    .map((arrow) => ({ ...arrow, from: anew(arrow.from), to: anew(arrow.to) }));
  return {
    box: to,
    changes: [
      { do: "add", into, box: { ...mapBox(box, anew), name }, place: { after: path } },
      ...arrows.map((arrow) => ({ do: "connect", arrow }) as const),
    ],
  };
}
