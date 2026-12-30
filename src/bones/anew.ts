// Boxes and trees made anew. Only what is on the way to a change becomes a new object, and
// everything else is shared. So whoever compares sees at once what has stayed.
import { renewed } from "#bones/remembered";
import type { Box, Tree } from "#bones/tree";

/** The old list when the new one holds the same things. */
export const keep = <T>(next: readonly T[], old: readonly T[]): readonly T[] =>
  next.length === old.length && next.every((one, k) => one === old[k]) ? old : next;

/** Facts to change. `undefined` takes one away. */
export type Changed = { readonly [F in keyof Box]?: Box[F] | undefined };
/** These facts, taken away. */
export const none = (names: readonly string[]): Changed =>
  Object.fromEntries(names.map((name) => [name, undefined]));
/** The box with other facts, or the same object when none changes. */
export function withFacts(box: Box, facts: Changed): Box {
  const names = Object.keys(facts) as (keyof Box)[];
  if (names.every((name) => box[name] === facts[name])) {
    return box;
  }
  const next: { -readonly [F in keyof Box]?: Box[F] | undefined } = { ...box, ...facts };
  for (const name of names) {
    if (next[name] === undefined) {
      delete next[name];
    }
  }
  return next as Box;
}
/** The box with other boxes in it. */
export const withInside = (box: Box, inside: readonly Box[]): Box =>
  withFacts(box, { inside: inside.length === 0 ? undefined : inside });
/** The box with every address in it written anew. `isField` says that a text is for that one. */
export const withAddresses = (
  box: Box,
  anew: (address: string, isField?: boolean) => string,
): Box =>
  withFacts(box, {
    ...(box.over !== undefined && { over: anew(box.over) }),
    ...(box.near && { near: box.near.map((one) => ({ ...one, to: anew(one.to) })) }),
    ...(box.same !== undefined && { same: anew(box.same) }),
    ...(box.for !== undefined && { for: anew(box.for, true) }),
  });

type Boxes = readonly Box[];
/** The tree with another list in one box. "" is the top level. */
export function within(tree: Tree, into: string, anew: (list: Boxes) => Boxes): Tree {
  const go = (list: Boxes, [first, ...names]: readonly string[]): Boxes =>
    first === undefined
      ? anew(list)
      : list.map((box) =>
          box.name === first ? withInside(box, go(box.inside ?? [], names)) : box,
        );
  const boxes = go(tree.boxes, into === "" ? [] : into.split("."));
  return { ...tree, boxes: renewed(boxes, tree.boxes) };
}
