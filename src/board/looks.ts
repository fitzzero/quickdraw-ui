// For tests only: what one sees of a page, so that two drawings can be compared.
import { MEANS } from "#board/fixture";
import { layPage } from "#board/lay";
import { find, whole } from "#bones/address";
import { type Box, entriesOf, type Tree } from "#bones/tree";

interface Look {
  /** The boxes of other pages that this one shows. As long as those are the same, it looks the same. */
  readonly parts: readonly Box[];
  /** By the name of what lies on top right now. */
  readonly seen: ReadonlyMap<string, string>;
}
const known = new WeakMap<Box, Look>();
/** What one sees of a page, also of what lies on top of it once somebody has to do with that. */
export function lookOf(tree: Tree, page: Box): Look["seen"] {
  const parts = partsIn(tree, page);
  const before = known.get(page);
  if (before && before.parts.every((one, k) => one === parts[k])) {
    return before.seen;
  }
  const isOnTop = (box: Box): boolean => whole(tree, box).over !== undefined;
  const tops = entriesOf(page).filter(({ box, parent }) => parent && isOnTop(box));
  const all = [undefined, ...tops.map(({ path }) => path)].map((over) => {
    const laid = layPage(tree, page.name, { ...MEANS, over });
    const { isThere, x, y, w, h, words } = laid.part;
    const cells = laid.page.cells.map(({ look, box, named }) => [look, box.name, box.kind, named]);
    return [over ?? "", JSON.stringify([isThere, x, y, w, h, words, cells])] as const;
  });
  const seen = new Map(all);
  known.set(page, { parts, seen });
  return seen;
}
/** Every part that a page repeats, and those that they repeat themselves. */
export function partsIn(tree: Tree, page: Box): readonly Box[] {
  const found = new Set<Box>();
  const walk = (box: Box): void => {
    const part = box.same === undefined ? undefined : find(tree, box.same).box;
    if (part && !found.has(part)) {
      found.add(part);
      walk(part);
    }
    box.inside?.forEach(walk);
  };
  walk(page);
  return [...found];
}
