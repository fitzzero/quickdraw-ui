// Where an arrow leads, by the page that one is on. A part brings its arrows along to every page that shows it, and there
// they mean that page. A press follows them, and a board compares them. This is the only place that knows.
import { entryAt, isIn, writtenAt } from "#bones/address";
import { isPair } from "#bones/names";
import { isSeenOn, writtenIn } from "#bones/shown-as";
import { type Arrow, type Box, isForPages, type Tree } from "#bones/tree";

/** What an arrow leads to, and the page on which one finds it. */
export interface Lead {
  readonly path: string;
  readonly page: string;
}
/** Whether an arrow takes something away again. What stands behind the colon is free, so it goes by the word. */
export const isClosing = (does: string): boolean => /clos|hid/i.test(does);
/** Whether an arrow opens and closes a box in its place. */
export const isFold = (does: string): boolean => /\b(?:un)?folds?\b/i.test(does);

/** Whether a page shows the box that an arrow comes from. */
export type IsOn = (page: Box) => boolean;
/**
 * Where this arrow leads for whoever is on this page. Somebody can ask that for a part that isn't there yet: `isOn` says
 * which pages would show it.
 */
export function leadOn(
  tree: Tree,
  screen: string,
  { from, to }: Pick<Arrow, "from" | "to">,
  isOn?: IsOn,
): Lead {
  const isBrought = isOn !== undefined || !isIn(from, screen);
  const shows = isOn ?? ((page: Box): boolean => isSeenOn(tree, page, from));
  const here = (isBrought ? meantHere(tree, screen, to, shows) : undefined) ?? to;
  if (isInSight(tree, screen, here)) {
    return { path: here, page: screen };
  }
  const page = pageOf(tree, to);
  const beside = isBrought ? besideOf(tree, screen, page, shows) : page;
  const there = isIn(to, page) ? writtenIn(tree, beside + to.slice(page.length)) : undefined;
  return { path: there ?? to, page: beside };
}
const topOf = (tree: Tree, path: string): Box | undefined =>
  entryAt(tree, path.split(".", 1)[0] ?? path)?.box;

/** When a part leads to something on a page that shows it, like the menu there, it means the same on this one. */
function meantHere(tree: Tree, screen: string, to: string, isOn: IsOn): string | undefined {
  const page = topOf(tree, to);
  const isThere = page && to !== page.name && !isForPages(page) && isOn(page);
  return isThere ? writtenIn(tree, screen + to.slice(page.name.length)) : undefined;
}
/** Whether one sees this box here, or another one that shows the same part. A whole page is nothing that stands on one. */
function isInSight(tree: Tree, screen: string, path: string): boolean {
  const [here, top] = [entryAt(tree, screen)?.box, topOf(tree, path)];
  const isPart = top !== undefined && (path !== top.name || isForPages(top));
  return here !== undefined && isPart && isSeenOn(tree, here, writtenAt(tree, path));
}
/** The page on which it is. What stands in a part of its own is on the first page that shows it. */
function pageOf(tree: Tree, path: string): string {
  const top = topOf(tree, path);
  const isAlone = top !== undefined && isForPages(top);
  const first = isAlone
    ? tree.boxes.find((page) => !isForPages(page) && isSeenOn(tree, page, path))
    : undefined;
  return (first ?? top)?.name ?? path;
}
/**
 * A part that is on the page for a desk as well leads to where this page has another one beside it: from "Chats phone" to
 * "One chat phone", as from "Chats" to "One chat".
 */
function besideOf({ boxes }: Tree, screen: string, page: string, isOn: IsOn): string {
  const desk = boxes.find((one) => isPair(one.name, screen) && isOn(one));
  const other = desk && `${page}${screen.slice(desk.name.length)}`;
  return boxes.find(({ name }) => name === other)?.name ?? page;
}
