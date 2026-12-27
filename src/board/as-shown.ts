// How large a part on the board is. It only says what somebody has said about it. For the rest, it's as large there as on
// the first page that shows it: a sidebar as high as its page, and a card as wide as its column.
import { cellAt, type Laid, layPage, type Least, leastOf, type Means, rectOf } from "#board/lay";
import { NO_STATES, seeing } from "#board/states";
import { find, isIn } from "#bones/address";
import { pointingInto } from "#bones/edit";
import { type Box, isForPages, type Tree } from "#bones/tree";
import type { Part } from "#engine/given";
import { isLifted } from "#engine/page";

/** The parts that a page repeats, and those that they repeat. They can change without the page that shows them. */
export function partsOn(tree: Tree, page: Box): readonly Box[] {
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
/** The pages on which one sees a part, also inside of another one. `partsOf` is for whoever knows that already. */
export const pagesWith = (
  tree: Tree,
  part: Box,
  partsOf = (page: Box): readonly Box[] => partsOn(tree, page),
): readonly Box[] => tree.boxes.filter((one) => !isForPages(one) && partsOf(one).includes(part));

/** How large a part is where one sees it first. */
export interface Shown {
  readonly page: string;
  readonly wide: number;
  /** Only when something else than its content says that: a number there, or the room that it fills. */
  readonly high: number | undefined;
}
/** Lays out a page, and so that one sees the box at this address, if there is one: a dialog is only there once it's open. */
type Lay = (page: string, path?: string) => Pick<Laid, "page" | "part">;
/** On the first page that shows it. Without such a page, it's another part. */
export function shownIn(tree: Tree, part: Box, pages: readonly Box[], lay: Lay): Shown | undefined {
  for (const page of pages) {
    const found = placeOn(lay(page.name), part);
    if (found) {
      return found;
    }
  }
  const uses = pointingInto(tree, part.name).filter(
    (one) => one.box.same === part.name && one.parent,
  );
  const tops = [...pages, ...tree.boxes.filter(isForPages)];
  for (const { name } of tops) {
    const use = uses.find(({ path }) => isIn(path, name));
    const found = use && placeOn(lay(name, use.path), part);
    if (found) {
      return found;
    }
  }
  return undefined;
}
/** The first place where one sees the part there. */
function placeOn(
  { page, part }: Pick<Laid, "page" | "part">,
  { name, high: own }: Box,
): Shown | undefined {
  const cell = page.cells.find(
    ({ at, up, box }) => up >= 0 && box.same === name && part.isThere[at] === true,
  );
  if (!cell) {
    return undefined;
  }
  const { wide, high } = rectOf(part, cell.at);
  const isAlong = !isLifted(cell) && cellAt(page, cell.up).along === 1;
  const isNumber = cell.box.high !== undefined && cell.box.high !== own;
  const isHeld = isNumber || (isAlong ? cell.box.rest === true : cell.sits[1] === "fill");
  return { page: page.screen, wide, high: isHeld ? high : undefined };
}
/** What the box says itself counts more. One that is only as high as what is in it goes on being that. */
export function leastOn(box: Box, shown: Shown | undefined): Least {
  const own = leastOf(box);
  return shown
    ? {
        ...{ wide: box.wide ?? shown.wide, high: box.high ?? shown.high ?? own.high },
        page: [shown.page, shown.high === undefined ? undefined : shown.page],
      }
    : own;
}
/** A page on which one sees this box, also when it's only there in another state, or lies on top. */
export const laySeeing = (tree: Tree, page: string, means: Means, path?: string): Laid =>
  layPage(tree, page, {
    ...{ ...means, over: path },
    ...(path !== undefined && { states: seeing(tree, means.states ?? NO_STATES, path) }),
  });
const opened = new WeakMap<Part, Map<string, Laid>>();
/** The same for a page that is laid out already. It's worked out once. */
export function openedOn({ tree, page, part, means }: Laid, path: string): Laid {
  const known = opened.get(part) ?? new Map<string, Laid>();
  opened.set(part, known);
  const laid = known.get(path) ?? laySeeing(tree, page.screen, means, path);
  known.set(path, laid);
  return laid;
}
/** The same means for a drawing that nobody has laid out yet, such as one that somebody only thinks about. */
export function meansFor(tree: Tree, means: Means): Means {
  const known = new Map<string, Shown | undefined>();
  const lay: Lay = (page, path) => laySeeing(tree, page, all, path);
  const all: Means = {
    ...means,
    least: (box) => {
      const { name } = box;
      if (!known.has(name)) {
        const part = isForPages(box) ? tree.boxes.find((one) => one.name === name) : undefined;
        known.set(name, part && shownIn(tree, part, pagesWith(tree, part), lay));
      }
      return leastOn(box, known.get(name));
    },
  };
  return all;
}
