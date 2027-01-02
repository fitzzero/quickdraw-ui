// All looks of the parts that lie on a board: as usual, signed out, loading. They are the same as in the lab.
import { type Laid, layPage } from "#board/lay";
import { followed, NO_STATES, type States } from "#board/states";
import { isIn } from "#bones/address";
import { isForPages, type Tree } from "#bones/tree";
import { type Look, looksOf } from "#lab/looks";

/** What stands in there and is a part of its own has its looks there. */
export function looksOn(tree: Tree, part: string): readonly Look[] {
  const parts = new Set(tree.boxes.filter(isForPages).map(({ name }) => name));
  const isElsewhere = (path: string): boolean => {
    const [first = ""] = path.split(".", 1);
    return first !== part && parts.has(first);
  };
  return looksOf(tree, part, isElsewhere, true);
}
/**
 * One of them, laid out like the part itself, which can be one that a hand only thinks about. Another part in there is in the
 * state that one looks at, as on every page.
 */
export function layLook(
  { tree, page, means }: Laid,
  look: Look,
  to: (path: string) => string = (path) => path,
): Laid {
  const [states, over] = [followed(look.states, to), look.open.at(-1)];
  return layPage(tree, page.screen, {
    ...means,
    states: statesFor(means.states ?? NO_STATES, page.screen, { states }),
    over: over && to(over),
  });
}
/** Whether the part itself shows this one right now: in both, the same boxes are there. */
export function isLikeThis({ part }: Laid, look: Laid): boolean {
  const [one, two] = [part.isThere, look.part.isThere];
  return one.length === two.length && one.every((is, k) => is === two[k]);
}
/** The states that show it in the part, and all others as they are. */
export const statesFor = (now: States, part: string, { states }: Pick<Look, "states">): States =>
  new Map([...[...now].filter(([path]) => !isIn(path, part)), ...states]);
