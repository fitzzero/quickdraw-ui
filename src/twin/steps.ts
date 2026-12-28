// What an arrow does on a page that no code fills: whoever presses a box follows it. This is the only place that knows.
import { entryAt, find, isIn, nameIn, partAt, partOf, whole, writtenAt } from "#bones/address";
import { isClosing, leadOn } from "#bones/leads";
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
  /** The address of the box. An arrow can begin at the part that it shows. */
  readonly box: string;
  /** The same, with the addresses of all that it stands in, as `sample` tells it. */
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
    : arrows.flatMap((arrow) => stepAlong({ tree, screen, box: from.path, at }, arrow) ?? []);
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
  const { path, page } = leadOn(tree, screen, { from, to });
  const target = find(tree, path);
  const says = (what: string): Step | undefined =>
    what === "" ? undefined : { does: "say", says: `${readOn(tree, press.box)} ${what}` };
  if (isBehind(tree, target)) {
    return says(`${does || "leads to"} ${nameIn(path)}`);
  }
  const top = topAt(tree, screen, path);
  if (top) {
    const isWhole = [top.path, writtenAt(tree, top.path)].includes(path);
    const isInside = standsIn(press, top);
    if (isInside ? isWhole : isClosing(does)) {
      return { does: "hide", key: top.key };
    }
    return isInside ? says(does) : { does: "show", key: top.key };
  }
  if (page !== screen) {
    const { key } = topAt(tree, page, path) ?? {};
    return { does: "go", screen: page, ...(key !== undefined && { key }) };
  }
  if (target.parent || (target.box.kind !== "screen" && path !== screen)) {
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
/**
 * The one that a box belongs to, if there is any. On a page for a phone, it's often the same part as on the page for a desk,
 * and only that one has arrows.
 */
function topAt(tree: Tree, screen: string, path: string): Choice | undefined {
  const [all, written] = [topsOn(tree, screen), writtenAt(tree, path)];
  const own = all.filter((one) => isIn(path, one.path));
  // It stands in the part that one of them shows, or it shows that part itself.
  const same = (one: Choice): boolean => {
    const part = writtenAt(tree, one.path);
    return isIn(path, part) || isIn(written, part);
  };
  return (own.length > 0 ? own : all.filter(same)).at(-1);
}
/** Whether somebody presses in there. */
const standsIn = ({ at }: Press, { path }: Choice): boolean =>
  at.split("/").some((one) => isIn(one, path));
