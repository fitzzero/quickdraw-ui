// The same box once more, with all that is in it, right behind the first one. Or several at once.
import type { Change } from "#bones/act";
import { around, isIn, join, nameIn } from "#bones/address";
import { withInside } from "#bones/anew";
import { listIn } from "#bones/edit";
import { forNobody } from "#bones/fields";
import { type Box, entries, type Tree } from "#bones/tree";
import { freeName } from "#board/fit";
import { mapBox, now } from "#board/follow";
import { withoutLater } from "#board/paste-settle";
import { tiedAgain } from "#board/ties";

export interface Copies {
  readonly changes: readonly Change[];
  /** The address of each new one, by that of the box that it's a copy of, and in the order of the drawing. */
  readonly boxes: ReadonlyMap<string, string>;
}
/** Those that stand side by side stay together: their copies come behind the last one of them, in the same order. */
export function copiesOf(tree: Tree, paths: readonly string[]): Copies {
  const all = entries(tree).filter(({ path }) => paths.includes(path));
  const boxes = new Map<string, string>();
  const given = new Map<string, readonly Box[]>();
  for (const { path, box } of all) {
    const [into, others] = [around(path), given.get(around(path)) ?? []];
    const name = freeName(box.name, listIn(tree, into), others);
    given.set(into, [...others, { name }]);
    boxes.set(path, join(into, name));
  }
  // What points to something in one of them points to the same thing in its copy, such as a dialog to its page.
  const anew = (address: string): string => now(address, boxes);
  const [first, later]: [Change[], Change[]] = [[], []];
  const names = [...boxes.values()];
  all.forEach(({ path, box }, k) => {
    const [into, to] = [around(path), names[k] ?? ""];
    const own = { ...mapBox(alone(box, boxes), anew), name: nameIn(to) };
    const { box: next, rest } = withoutLater(own, to, names.slice(k + 1));
    first.push({ do: "add", into, box: next, place: { after: behind(tree, path, boxes) } });
    later.push(...rest);
  });
  // And whatever leads somewhere from one of them leads there from the copy.
  const arrows = tree.arrows
    .filter(({ from }) => all.some(({ path }) => isIn(from, path)))
    .map((arrow) => ({ ...arrow, from: anew(arrow.from), to: anew(arrow.to) }));
  const connects = arrows.map((arrow) => ({ do: "connect", arrow }) as const);
  const changes = [...first, ...later, ...connects];
  // A borrowed menu says nothing about its button. So it would open at the first one.
  return { boxes, changes: [...changes, ...tiedAgain(tree, changes, paths, boxes)] };
}
/**
 * A text is for its field in the copy as well, when both are copied. Alone, it's for nobody: that field has one already, and would
 * be called the same twice.
 */
function alone(box: Box, boxes: ReadonlyMap<string, string>): Box {
  const { for: field, inside = [] } = box;
  const isLost = field !== undefined && now(field, boxes) === field;
  return withInside(
    isLost ? forNobody(box) : box,
    inside.map((one) => alone(one, boxes)),
  );
}
/** The copy of the one before it, or else the last one of all that stand side by side here and get a copy. */
function behind(tree: Tree, path: string, boxes: ReadonlyMap<string, string>): string {
  const into = around(path);
  const list = listIn(tree, into).map(({ name }) => join(into, name));
  const at = list.indexOf(path);
  const before = boxes.get(list[at - 1] ?? "");
  const next = list.slice(at).findIndex((one) => !boxes.has(one));
  return before ?? list[next === -1 ? list.length - 1 : at + next - 1] ?? path;
}
