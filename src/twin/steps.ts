// What an arrow does on a page that no code fills: whoever presses a box follows it. This is the only place that knows.
import { entryAt, find, isIn, nameIn, partAt, partOf, whole, writtenAt } from "#bones/address";
import { isClosing, isFold, leadOn } from "#bones/leads";
import { insideAs } from "#bones/shown-as";
import {
  type Arrow,
  type Box,
  type Entry,
  isMistake,
  isPart,
  packedStates,
  statesOf,
  type Tree,
} from "#bones/tree";
import { wayTo } from "#engine/nodes";
import { type Choice, choices } from "#twin/sample";

export type Step =
  /** Something that lies on top comes, or goes. `key` is what `choices` calls it. */
  | { readonly does: "show" | "hide"; readonly key: string }
  /** A box shows one of its states, or unfolds and folds it in its place. */
  | {
      readonly does: "state" | "fold";
      readonly box: string;
      readonly state: string | readonly string[] | undefined;
    }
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

function topStepOf(
  press: Press,
  top: Choice,
  path: string,
  target: Entry,
  does: string,
  says: (what: string) => Step | undefined,
): Step | undefined {
  const isWhole = [top.path, writtenAt(press.tree, top.path)].includes(path);
  const isInside = standsIn(press, top);
  if (isInside ? isWhole : isClosing(does)) {
    return { does: "hide", key: top.key };
  }
  return isInside
    ? (stateStepOf(press, target, does, top.path) ?? says(does))
    : { does: "show", key: top.key };
}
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
    return topStepOf(press, top, path, target, does, says);
  }
  if (page !== screen) {
    const { key } = topAt(tree, page, path) ?? {};
    return { does: "go", screen: page, ...(key !== undefined && { key }) };
  }
  const stateStep = stateStepOf(press, target, does);
  if (stateStep) {
    return stateStep;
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

function stateStepOf(
  press: Press,
  target: Entry,
  does: string,
  stopAt = press.screen,
): Step | undefined {
  const { tree } = press;
  const stopWritten = writtenAt(tree, stopAt);
  for (
    let entry: Entry | undefined = target;
    entry && entry.path !== stopAt && entry.path !== stopWritten;
    entry = entry.parent
  ) {
    const own = whole(tree, entry.box);
    if (own.over !== undefined) {
      return undefined;
    }
    const states = statesOf(own);
    if (!isMistake(own) && states.length > 0 && entry.parent) {
      const closes = isClosing(does);
      if (!closes && isIn(press.box, entry.path)) {
        return undefined;
      }
      const box = scopedBoxOf(press, entry.parent);
      const state = closes ? undefined : packedStates(states);
      return { does: !closes && isFold(does) ? "fold" : "state", box, state };
    }
  }
  return undefined;
}
function rowScopeOf(
  tree: Tree,
  parts: readonly string[],
  containerPath: string,
): string | undefined {
  for (let k = parts.length - 1; k >= 1; k--) {
    if (!/^\d+$/.test(parts[k] ?? "")) {
      continue;
    }
    const [listPath, listWritten] = [parts[k - 1] ?? "", writtenAt(tree, parts[k - 1] ?? "")];
    if (isIn(containerPath, listPath) || isIn(containerPath, listWritten)) {
      const rowPrefix = parts.slice(0, k + 1).join("/");
      return containerPath === listPath || containerPath === listWritten
        ? rowPrefix
        : `${rowPrefix}/${containerPath}`;
    }
  }
  return undefined;
}
function scopedBoxOf({ tree, screen, at }: Press, container: Entry): string {
  const parts = at.split("/");
  const rowScope = rowScopeOf(tree, parts, container.path);
  if (rowScope !== undefined) {
    return rowScope;
  }
  for (let k = parts.length - 2; k >= 0; k--) {
    const instPath = parts[k] ?? "";
    const instBox = entryAt(tree, instPath)?.box;
    const instWritten = instBox ? writtenAt(tree, instPath) : "";
    if (
      instBox &&
      (isIn(container.path, instPath) || isIn(container.path, instWritten)) &&
      countOnScreen(tree, screen, partOf(tree, instBox)) > 1
    ) {
      const scopePrefix = parts.slice(0, k + 1).join("/");
      return container.path === instPath || container.path === instWritten
        ? scopePrefix
        : `${scopePrefix}/${container.path}`;
    }
  }
  return writtenAt(tree, container.path);
}
function countOnScreen(tree: Tree, screen: string, target: Box): number {
  const root = entryAt(tree, screen)?.box;
  if (!root) {
    return 0;
  }
  let count = 0;
  const walk = (box: Box, as: readonly string[]): void => {
    if (partOf(tree, box) === target) {
      count += 1;
    }
    if (!whole(tree, box).many) {
      insideAs(tree, box, as).all.forEach((kid) => walk(kid.box, kid.as));
    }
  };
  walk(root, []);
  return count;
}
