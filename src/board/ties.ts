// What lies over another box of its page or stands at it, such as a menu at its button, and which text is for which field. When
// somebody deletes boxes, or copies several at once, that stays so. A page that has borrowed both of them doesn't say it, and then
// this does, if it has to.
import type { Change } from "#bones/act";
import { entryAt, isIn } from "#bones/address";
import { change } from "#bones/change";
import { writtenIn } from "#bones/shown-as";
import {
  type Box,
  entries,
  type Facts,
  isMistake,
  isSame,
  type Near,
  type Tree,
} from "#bones/tree";
import { nodeAt, pathOf, read } from "#engine/nodes";
import { doneOf, type Moved, now } from "#board/follow";

/** `onlyIn` stands there for a text that says what is wrong with its field. */
type Tie = readonly [path: string, facts: Pick<Facts, "over" | "near" | "for" | "onlyIn">];
const isTied = ({ over, near, for: field }: Box): boolean => (over ?? near ?? field) !== undefined;

/** A text is for this field once more. And when it says what is wrong with that, it's there for that again. */
const forAgain = (field: string, { onlyIn }: Tie[1]): Tie[1] => ({
  ...{ for: field, ...(onlyIn !== undefined && { onlyIn }) },
});

/** Whatever is tied to another box of its page, as one sees it there. */
const tiesOn = (tree: Tree, pages: readonly Box[]): readonly Tie[] =>
  pages.flatMap((page) => {
    const { nodes } = read(tree, page, undefined);
    return nodes.flatMap((node): readonly Tie[] => {
      const { carrier, whole, field } = node;
      const near = (whole.near ?? []).flatMap((one): readonly Near[] => {
        const to = nodeAt(tree, nodes, node, one.to);
        return to ? [{ ...one, to: pathOf(to.node) }] : [];
      });
      const facts = {
        ...(carrier && { over: pathOf(carrier) }),
        ...(near.length > 0 && { near }),
        ...(field && forAgain(pathOf(field), isMistake(whole) ? whole : {})),
      };
      return Object.keys(facts).length > 0 ? [[pathOf(node), facts]] : [];
    });
  });

/**
 * What is to be done after these changes. They delete the boxes at `paths`, and then all others are tied as they were. Or with
 * `copies`, they copy them, and then the copies are tied to each other as the first ones are.
 */
export function tiedAgain(
  before: Tree,
  changes: readonly Change[],
  paths: readonly string[],
  copies?: Moved,
): readonly Change[] {
  if (!entries(before).some(({ box }) => isTied(box))) {
    return [];
  }
  const { tree: after, moved } = change(before, changes);
  const has = new Map(tiesOn(after, after.boxes));
  const isOne = (path: string): boolean => paths.some((one) => isIn(path, one));
  // What others have got of a deleted box is on their page, and not on this one any more.
  const nowAt = (path: string): string =>
    copies || !isOne(path) ? now(path, copies ?? moved) : "";
  /** When only a text is copied, the copy is for nobody: that field has one already. */
  const fieldNow = (field = ""): string =>
    copies && now(field, copies) === field ? "" : nowAt(field);
  /**
   * Nothing can be wrong any more with a field that is gone. So nobody would ever see what others lend to the page for that. Whoever
   * has repeated such a text themselves can have it now, and then it stands in their place.
   */
  const isOver = (path: string, { for: field, onlyIn }: Tie[1]): boolean => {
    const box = nowAt(path);
    const isGiven = box !== path && entryAt(before, box) !== undefined;
    return !copies && onlyIn !== undefined && fieldNow(field) === "" && !isGiven;
  };
  const all = tiesOn(before, before.boxes).filter(([path]) => isOne(path) === Boolean(copies));
  const says = all.flatMap(([path, was]): readonly Change[] => {
    const box = nowAt(path);
    if (isOver(path, was)) {
      return [{ do: "remove", box }];
    }
    const is = has.get(box) ?? {};
    const [over, field] = [nowAt(was.over ?? ""), fieldNow(was.for)];
    const near = (was.near ?? []).map((one) => ({ ...one, to: nowAt(one.to) }));
    const still = near.filter((one) => is.near?.some((other) => isSame(one, other)));
    const known = near.filter(({ to }) => entryAt(after, to));
    const facts = {
      ...(over !== is.over && entryAt(after, over) && { over }),
      ...(field !== is.for && entryAt(after, field) && forAgain(field, was)),
      // Whoever says one of them says all of them.
      ...(known.length > still.length && { near: known }),
    };
    return Object.keys(facts).length > 0 ? [{ do: "set", box, facts }] : [];
  });
  return doneOf(change(after, says));
}

/**
 * What stands at nothing any more after these changes, although its page still shows what it stood at. A part has gone to one
 * of its pages, and no other page can say where something is that stands on that one.
 */
export function loosened(before: Tree, changes: readonly Change[]): readonly string[] {
  if (!entries(before).some(({ box }) => box.near)) {
    return [];
  }
  const { tree: after, moved } = change(before, changes);
  const has = new Map(tiesOn(after, after.boxes));
  const seen = new Set(
    after.boxes.flatMap((page) => read(after, page, undefined).nodes.map(pathOf)),
  );
  return tiesOn(before, before.boxes).flatMap(([path, { near = [] }]) => {
    const at = now(path, moved);
    const isLoose = entryAt(after, at) && near.length > 0 && !has.get(at)?.near;
    return isLoose && near.some(({ to }) => seen.has(now(to, moved))) ? [at] : [];
  });
}

/**
 * What is to be said after boxes have gone into parts, and their old places show them from there. On each page, one sees
 * everything under the same names as before, and tied to the same.
 */
export function tiedAsSeen(before: Tree, after: Tree): readonly Change[] {
  const pages = after.boxes.filter(({ name }) => before.boxes.some((one) => one.name === name));
  const has = new Map(tiesOn(after, pages));
  return tiesOn(before, before.boxes).flatMap(([path, was]): readonly Change[] => {
    const is = has.get(path) ?? {};
    const near = was.near?.map((one) => ({ ...one, to: writtenIn(after, one.to) ?? one.to }));
    const facts = {
      ...(was.over !== is.over &&
        was.over !== undefined && { over: writtenIn(after, was.over) ?? was.over }),
      ...(near && !isSame(was.near, is.near) && { near }),
      ...(was.for !== is.for &&
        was.for !== undefined &&
        forAgain(writtenIn(after, was.for) ?? was.for, was)),
    };
    return Object.keys(facts).length > 0 ? [{ do: "set", box: path, facts }] : [];
  });
}

/**
 * The same drawing for the clipboard, when several boxes of a page go there. One of them that is tied to another one of them
 * says that itself in here. Or a borrowed menu would open at the button that was there before.
 */
export function tiedAmong(tree: Tree, paths: readonly string[]): Tree {
  const among = (path: string): string | undefined => paths.find((one) => isIn(path, one));
  const pages = tree.boxes.filter(({ name }) => paths.some((path) => path.startsWith(`${name}.`)));
  const says = tiesOn(tree, pages).flatMap(([box, facts]): readonly Change[] => {
    const near = (facts.near ?? []).map(({ to }) => to);
    const all = [box, facts.over ?? box, facts.for ?? box, ...near];
    const [own, ...others] = all.map(among);
    const isApart = others.some((one) => one !== undefined && one !== own);
    const canSay = own !== undefined && isApart && all.every((path) => entryAt(tree, path));
    return canSay ? [{ do: "set", box, facts }] : [];
  });
  return says.length > 0 ? change(tree, says).tree : tree;
}
