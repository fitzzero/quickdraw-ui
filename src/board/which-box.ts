// The one box that a line on a board names, by any address that means only that one, or the name that somebody meant instead.
import { fits, nameIn, seek, short } from "#bones/address";
import { entries, type Entry, type Tree } from "#bones/tree";
import { bare, nearestOf } from "#bones/words";

export function resolveBox(tree: Tree, raw: string): readonly [Entry, string] | string {
  const clean = bare(raw).replaceAll(" > ", ".");
  const direct = seek(tree, clean);
  if (typeof direct === "object") {
    return [direct, short(tree, direct.path)];
  }
  const plain = seek(tree, bare(raw));
  if (typeof plain === "object") {
    return [plain, short(tree, plain.path)];
  }
  if (direct.includes(" fits ")) {
    return direct;
  }
  const all = entries(tree);
  const nearPath = nearestOf(
    clean,
    all.flatMap((e) => [e.path, short(tree, e.path)]),
  );
  if (nearPath !== undefined) {
    return `no box is called "${clean}". Did you mean "${nearPath}"?`;
  }
  const nearLeaf = nearestOf(nameIn(clean), [...new Set(all.map((e) => e.box.name))]);
  const [one, ...more] = nearLeaf === undefined ? [] : fits(tree, nearLeaf);
  const hint = one && more.length === 0 ? short(tree, one.path) : nearLeaf;
  return `no box is called "${clean}"${hint === undefined ? "" : `. Did you mean "${hint}"?`}`;
}
