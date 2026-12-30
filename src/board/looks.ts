// For tests only: what one sees of a page, so that two drawings can be compared.
import { partsOn } from "#board/as-shown";
import { MEANS } from "#board/fixture";
import { layPage } from "#board/lay";
import { whole } from "#bones/address";
import { type Box, entriesOf, isMistake, type Tree } from "#bones/tree";

interface Look {
  /** The boxes of other pages that this one shows. As long as those are the same, it looks the same. */
  readonly parts: readonly Box[];
  /** By the name of what lies on top right now. */
  readonly seen: ReadonlyMap<string, string>;
}
const known = new WeakMap<Box, Look>();
/** What one sees of a page, also of what lies on top of it once somebody has to do with that. */
export function lookOf(tree: Tree, page: Box): Look["seen"] {
  const parts = partsOn(tree, page);
  const before = known.get(page);
  if (before && before.parts.every((one, k) => one === parts[k])) {
    return before.seen;
  }
  const isOnTop = (box: Box): boolean => whole(tree, box).over !== undefined;
  const tops = entriesOf(page).filter(({ box, parent }) => parent && isOnTop(box));
  const all = ["", ...tops.map(({ path }) => path)];
  const seen = new Map(all.map((over) => [over, lookAt(tree, page.name, over)] as const));
  known.set(page, { parts, seen });
  return seen;
}
/** What one sees of a page while this lies on top. */
export function lookAt(tree: Tree, page: string, over = ""): string {
  const laid = layPage(tree, page, { ...MEANS, ...(over !== "" && { over }) });
  const { isThere, x, y, w, h, words } = laid.part;
  // A text stays that of its field, and what says that something is wrong with it goes on saying that.
  const cells = laid.page.cells.map(({ look, box, named, field = -1 }) => [
    ...[look, box.name, box.kind, named, box.takes],
    ...(field < 0 ? [] : [laid.page.cells[field]?.box.name, isMistake(box)]),
  ]);
  return JSON.stringify([isThere, x, y, w, h, words, cells]);
}
