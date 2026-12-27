// What an arrow means on a page that no code fills: whoever presses a box follows it. This is the only place that knows.
import { entryAt, find, isIn, nameIn, partAt, partOf, whole } from "#bones/address";
import { isPair } from "#bones/names";
import { type Arrow, type Entry, isPart, type Tree } from "#bones/tree";
import { wayTo } from "#engine/nodes";
import { type Choice, choices } from "#twin/sample";

export type Step =
  /** Something that lies on top comes, or goes. `key` is what `choices` calls it. */
  | { readonly does: "show" | "hide"; readonly key: string }
  /** Another page opens. When the arrow leads to something on top of that one, it's there as well. */
  | { readonly does: "go"; readonly screen: string; readonly key?: string }
  /** A drawing can't do that alone. But it can say what would happen. */
  | { readonly does: "say"; readonly says: string };

/** Who presses, and on which page. */
interface Press {
  readonly tree: Tree;
  readonly screen: string;
  /** The box, with the addresses of all that it stands in, as `sample` tells it. */
  readonly at: string;
}
/**
 * What a press on this box does, in the order of its arrows. `at` counts for a box in something that is used again: its own
 * address is where that part stands, which mostly is another page.
 */
export function stepsFrom(
  tree: Tree,
  screen: string,
  from: Entry,
  at = from.path,
): readonly Step[] {
  // An arrow from a whole page is no press. The page goes on by itself then.
  if (from.box.kind === "screen") {
    return [];
  }
  const starts = startsOf(tree, from);
  const arrows = tree.arrows.filter((arrow) => starts.includes(arrow.from));
  const menu = arrows.length === 0 ? menuAt(tree, screen, starts) : undefined;
  return menu
    ? [{ does: "show", key: menu.key }]
    : arrows.flatMap((arrow) => stepAlong({ tree, screen, at }, arrow) ?? []);
}
/** Whether any arrow begins at this box, or at the part that it repeats. */
export function hasArrowFrom(tree: Tree, from: Entry): boolean {
  const starts = startsOf(tree, from);
  return tree.arrows.some((arrow) => starts.includes(arrow.from));
}
/** What stands at one of these boxes, such as a menu at its button. That says enough, and nobody has to draw an arrow. */
const menuAt = (tree: Tree, screen: string, boxes: readonly string[]): Choice | undefined =>
  topsOn(tree, screen).find(({ path }) =>
    whole(tree, find(tree, path).box).near?.some(
      ({ side, to }) => wayTo(side) && boxes.includes(to),
    ),
  );
/** A part used again has its own arrows and those of the part. */
const startsOf = (tree: Tree, { path, box }: Entry): readonly string[] => [
  path,
  ...(box.same === undefined ? [] : startsOf(tree, find(tree, box.same))),
];

function stepAlong(press: Press, { from, to, does }: Arrow): Step | undefined {
  const { tree, screen } = press;
  const target = find(tree, to);
  const says = (what: string): Step | undefined =>
    what === "" ? undefined : { does: "say", says: `${readOn(tree, from)} ${what}` };
  if (isBehind(tree, target)) {
    return says(`${does || "leads to"} ${nameIn(target.path)}`);
  }
  const top = topAt(tree, screen, target.path);
  if (top) {
    const isWhole = [top.path, writtenAt(tree, top.path)].includes(target.path);
    const isInside = standsIn(press, top);
    if (isInside ? isWhole : /clos|hid/i.test(does)) {
      return { does: "hide", key: top.key };
    }
    return isInside ? says(does) : { does: "show", key: top.key };
  }
  const page = pageFor(press, from, target.path);
  if (page !== screen) {
    const { key } = topAt(tree, page, target.path) ?? {};
    return { does: "go", screen: page, ...(key !== undefined && { key }) };
  }
  if (target.path.includes(".")) {
    return says(does);
  }
  // Whoever is there already stays. But what lies on top leads back to its own page by going away.
  const around = topsOn(tree, screen)
    .filter((one) => standsIn(press, one))
    .at(-1);
  return around && { does: "hide", key: around.key };
}

/** What one has just pressed, as one reads it there: its words, or else its name. */
export function readOn(tree: Tree, path: string): string {
  const found = entryAt(tree, path);
  const { words } = found ? partOf(tree, found.box) : { words: undefined };
  return words === undefined ? nameIn(path) : `"${words}"`;
}
/** Whether it's a part of a back end, or stands in one. */
const isBehind = (tree: Tree, { path, box, parent }: Entry): boolean =>
  isPart((entryAt(tree, partAt(tree, path, box))?.box ?? box).kind) ||
  (parent !== undefined && isBehind(tree, parent));

// --- what lies on top

/** What can lie on top of a page and needs something to bring it there. A state brings all others. */
export const topsOn = (tree: Tree, screen: string): readonly Choice[] =>
  choices(tree, screen).filter(({ states }) => !states);
export const writtenAt = (tree: Tree, path: string): string =>
  partAt(tree, path, find(tree, path).box);
/**
 * The one that a box belongs to, if there is any. On a page for a phone, it's often the same part as on the page for a desk,
 * and only that one has arrows.
 */
const topAt = (tree: Tree, screen: string, path: string): Choice | undefined =>
  topsOn(tree, screen)
    .filter((one) => isIn(path, one.path) || isIn(path, writtenAt(tree, one.path)))
    .at(-1);
/** Whether somebody presses in there. */
const standsIn = ({ at }: Press, { path }: Choice): boolean =>
  at.split("/").some((one) => isIn(one, path));

// --- other pages

/**
 * The page that an arrow leads to. A part of another page brings its arrows along, and those lead to where that page has
 * another one beside it: from "Chats phone" to "One chat phone", as from "Chats" to "One chat".
 */
function pageFor({ tree, screen }: Press, from: string, to: string): string {
  const [page = to] = to.split(".", 1);
  const isOwn = isIn(from, screen);
  const desk = isOwn ? undefined : tree.boxes.find(({ name }) => isPair(name, screen));
  const other = desk && `${page}${screen.slice(desk.name.length)}`;
  return tree.boxes.some(({ name }) => name === other) ? (other as string) : page;
}
