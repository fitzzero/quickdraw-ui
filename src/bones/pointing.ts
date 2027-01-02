// Which boxes of a drawing point to others. Only whoever changes a drawing asks for that, so a page that just shows one doesn't load it.
import { isIn } from "#bones/address";
import { circlesOf, type InCircle, type Itself } from "#bones/circles";
import { onPage } from "#bones/on-page";
import { afterFew } from "#bones/remembered";
import type { Box, Entry, Tree } from "#bones/tree";

const isPointing = ({ over, same, near, for: field }: Box): boolean =>
  (over ?? same ?? near ?? field) !== undefined;
/** The boxes of a page that lie over, stand beside or repeat others, or are for them. */
const pointingOn = afterFew((page): readonly Entry[] => [...onPage(page).those(isPointing)]);
/** All boxes that point to another one and are like that. */
export const pointers = (tree: Tree, isIt: (box: Box) => boolean): readonly Entry[] =>
  tree.boxes.flatMap(
    (page) => pointingOn(page)?.filter(({ box }) => isIt(box)) ?? [...onPage(page).those(isIt)],
  );
/** The boxes that lie over, stand beside or repeat the one at this address, or one inside it, or are for it. */
export function pointingInto(tree: Tree, path: string): readonly Entry[] {
  // Each change asks all that point. So nobody makes a list here for each of them, as `pointsOf` does.
  const isIt = (to?: string): boolean => to !== undefined && isIn(to, path);
  return pointers(
    tree,
    ({ over, same, near, for: field }) =>
      isIt(same) || isIt(over) || isIt(field) || near?.some(({ to }) => isIt(to)) === true,
  );
}

/** The addresses of a box and of all that it stands in. */
function homesOf(entry: Entry): readonly string[] {
  const all: string[] = [];
  for (let one: Entry | undefined = entry; one; one = one.parent) {
    all.push(one.path);
  }
  return all;
}
/**
 * The same as `throughParts`, for a change: from the inside out. A box only gets into a part through somebody in there who shows it, or
 * one around it. Mostly nobody does, and then there is nothing to go through, however much there is in that part.
 */
export const fromInside =
  (tree: Tree): Itself =>
  (some, partOf) => {
    // Most changes are about boxes that repeat nothing. So it only looks once somebody asks.
    let found: InCircle<Entry> | undefined;
    return (entry, part) => {
      found ??= lookOutwards(
        tree,
        new Map(some.map((one) => [one, partOf(one)[0]?.path] as const)),
      );
      return found(entry, part);
    };
  };
/** `own` has these boxes, and the address of the part that each of them repeats. */
function lookOutwards(tree: Tree, own: ReadonlyMap<Entry, string | undefined>): InCircle<Entry> {
  const homes = new Set([...own.keys()].flatMap(homesOf));
  const isHome = (path = ""): boolean => homes.has(path);
  const isShown =
    [...own.values()].some((path) => isHome(path)) ||
    pointers(tree, ({ same }) => isHome(same)).length > 0;
  if (!isShown) {
    return () => false;
  }
  // Who shows each part. A new box isn't in the drawing yet, and can name its part by a short address. So for these, `own` counts.
  const users = new Map<string, Entry[]>();
  const others = pointers(tree, ({ same }) => same !== undefined);
  for (const one of new Set([...own.keys(), ...others])) {
    const part = own.has(one) ? own.get(one) : one.box.same;
    if (part !== undefined) {
      const those = users.get(part) ?? [];
      those.push(one);
      users.set(part, those);
    }
  }
  const shown = (entry: Entry): readonly string[] =>
    homesOf(entry).filter((path) => users.has(path));
  // From each part to those that somebody who shows it stands in.
  const circles = circlesOf([...own.keys()].flatMap(shown), (part) =>
    (users.get(part) ?? []).flatMap(shown),
  );
  return (entry, part) => shown(entry).some((path) => circles(path, part.path));
}
