// What a line about a step calls a box, a state or an arrow, and back. The step itself keeps whole addresses.
import { ALL, boxNamed, endsOf, isArrow } from "#board/walk";
import { resolveBox } from "#board/which-box";
import { around, arrowAt, arrowName, fits, join, nameIn, seek, short } from "#bones/address";
import { saidAs } from "#bones/names";
import { readArrow } from "#bones/text";
import { type Arrow, isSame, type Tree } from "#bones/tree";
import { bare } from "#bones/words";

/** The second one is for a board with a box that is called like the first one. */
const EVERYTHING = ["everything", "the whole board"] as const;
export const isAll = (said: string): boolean =>
  /^(?:everything|all|(?:the )?(?:whole )?board)$/i.test(said);

/** A box or a state by any address that means just one. No arrow has such a name. */
export function boxBy(tree: Tree, said: string): string | undefined {
  for (const name of [bare(said), bare(said).replaceAll(" > ", ".")]) {
    // What one sees in a part has an address on its page, too, and there it's another one.
    if (name !== "" && boxNamed(tree, name)) {
      return name;
    }
    const [own, home] = [seek(tree, name), seek(tree, around(name))];
    if (typeof own === "object") {
      return own.path;
    }
    const state = typeof home === "object" ? join(home.path, nameIn(name)) : "";
    if (state !== "" && boxNamed(tree, state)) {
      return state;
    }
  }
  return undefined;
}
/** The arrow between two boxes. When a name fits several, there is mostly only one of them with such an arrow. */
function arrowBy(tree: Tree, { from, to, does }: Arrow): readonly [string] | string {
  const pathsOf = (end: string): ReadonlySet<string> =>
    new Set(
      [end, end.replaceAll(" > ", ".")].flatMap((one) =>
        [...fits(tree, one)].map(({ path }) => path),
      ),
    );
  const [starts, ends] = [pathsOf(from), pathsOf(to)];
  const all = tree.arrows.filter((one) => starts.has(one.from) && ends.has(one.to));
  const isMeant = (one: Arrow): boolean =>
    one.from === boxBy(tree, from) && one.to === boxBy(tree, to);
  const own = all.length === 1 ? all[0] : (all.find(isMeant) ?? onlyOne(all, does));
  if (own) {
    return [arrowName(own)];
  }
  if (all.length > 1) {
    return `"${from} -> ${to}" fits ${all.length} arrows: ${all.map(arrowName).join(", ")}`;
  }
  const lost = [from, to]
    .map((end) => resolveBox(tree, end))
    .find((one) => typeof one === "string");
  return lost ?? `no arrow goes from ${from} to ${to}. Draw it with \`add ${from} -> ${to}\``;
}
function onlyOne(all: readonly Arrow[], does: string): Arrow | undefined {
  const [one, ...more] = all.filter((arrow) => does !== "" && arrow.does === does);
  return more.length === 0 ? one : undefined;
}
/** What is meant, by its whole address, or why nothing is. */
export function namedBy(tree: Tree, said: string): readonly [string] | string {
  const box = boxBy(tree, said);
  const arrow = box === undefined ? readArrow(said) : undefined;
  if (box !== undefined || arrow) {
    return box === undefined ? arrowBy(tree, arrow as Arrow) : [box];
  }
  const found = resolveBox(tree, said);
  return typeof found === "string" ? found : [found[0].path];
}

/** The shortest name that a line can have for it. Nothing comes back when it isn't on the board any more. */
export function sayNamed(tree: Tree, name: string): string | undefined {
  if (name === ALL) {
    return EVERYTHING.find((one) => boxBy(tree, one) === undefined);
  }
  if (isArrow(name)) {
    const ends = endsOf(name).map((end) => saidAs(short(tree, end)));
    return arrowAt(tree, name) && ends.join(" -> ");
  }
  const { path, is } = boxNamed(tree, name) ?? {};
  if (path === undefined) {
    return undefined;
  }
  const near = short(tree, path);
  return (
    [is === undefined ? near : `${near}.${is}`]
      .map(saidAs)
      .find((one) => isSame(namedBy(tree, one), [name])) ?? saidAs(name)
  );
}
