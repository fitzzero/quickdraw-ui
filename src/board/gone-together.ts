// Several boxes or pages that a hand deletes at once. What one of them has given to another one goes along with that.
import { fit } from "#board/fit";
import { now } from "#board/follow";
import { type Given, goes, gone, type Gone, whereTo } from "#board/gone";
import { loosened, tiedAgain } from "#board/ties";
import type { Change } from "#bones/act";
import { entryAt, isIn, nameIn } from "#bones/address";
import { pointingInto } from "#bones/edit";
import type { Tree } from "#bones/tree";

/** The same for one or for several at once. A menu that stays stands at its button after that, if that one is still there. */
export function goneTogether(tree: Tree, paths: readonly string[]): Gone {
  const [only, ...more] = paths;
  const all = only !== undefined && more.length === 0 ? gone(tree, only) : inTurn(tree, paths);
  const changes = [...all.changes, ...tiedAgain(tree, all.changes, paths)];
  const says = [all.says, sayLoose(loosened(tree, changes))].filter((one) => one !== undefined);
  return { ...all, changes, says: says.length > 0 ? says.join(" ") : undefined };
}
/** A menu whose button came from a part that is gone. Its page still shows the button, so nobody would know why. */
function sayLoose([first, ...more]: readonly string[]): string | undefined {
  if (first === undefined) {
    return undefined;
  }
  const what = `"${nameIn(first)}" on "${first.split(".")[0]}"`;
  return more.length > 0
    ? `${what} and ${more.length} more stand at nothing any more.`
    : `${what} stands at nothing any more.`;
}
/** One after another. What only they need of each other goes along with them. */
function inTurn(tree: Tree, paths: readonly string[]): Gone {
  const changes: Change[] = [];
  let whole: true | undefined;
  let [here, left] = [tree, usersFirst(tree, paths)];
  let all: readonly { readonly path: string; readonly given: Given }[] = [];
  for (let [path] = left; path !== undefined; [path] = left) {
    const one = goes(here, path);
    // What is left of a row that nobody drew comes out of it, and another box out there can have its name already.
    const { tree: next, moved, changes: fitted } = fit(here, one.changes);
    // What had gone into this one from another one of them has gone on from there.
    const further = (to: string): string =>
      one.given.has(to) ? now(to, one.given) : now(to, moved);
    all = [...all, { path, given: one.given }].map(({ given, ...own }) => ({
      ...own,
      given: new Map([...given].map(([part, to]) => [part, further(to)])),
    }));
    changes.push(...fitted);
    whole = one.whole ?? whole;
    // What is wrong with a field goes along with it, and maybe to a page that still needs both. There, nobody deletes it.
    const others = left.slice(1).filter((other) => !one.given.has(other));
    [here, left] = [next, others.map((other) => now(other, moved))];
  }
  const stays = all.map(({ path, given }) => ({
    path,
    given: new Map([...given].filter(([, to]) => entryAt(here, to))),
  }));
  return { changes, whole, says: whereAll(stays) };
}
/**
 * Whoever repeats a part of another one of them goes before that one. So the part goes to somebody who stays, if there is
 * anybody who needs it.
 */
function usersFirst(tree: Tree, paths: readonly string[]): readonly string[] {
  const usersOf = new Map(
    paths.map((path) => {
      const all = pointingInto(tree, path).filter(({ box }) => isIn(box.same ?? "", path));
      const isUser = (one: string): boolean => all.some((user) => isIn(user.path, one));
      return [path, paths.filter((one) => one !== path && isUser(one))] as const;
    }),
  );
  const [left, order]: [Set<string>, string[]] = [new Set(paths), []];
  for (const _ of paths) {
    const all = [...left];
    // Two can need something of each other. Then it's the same which one goes first.
    const next = all.find((path) => !usersOf.get(path)?.some((one) => left.has(one))) ?? all[0];
    if (next !== undefined) {
      left.delete(next);
      order.push(next);
    }
  }
  return order;
}
/** The same for several. Something that is still needed as a whole has a sentence of its own. */
function whereAll(
  all: readonly { readonly path: string; readonly given: Given }[],
): string | undefined {
  const whole = all.flatMap(({ path, given }) => (given.has(path) ? [whereTo(path, given)] : []));
  const parts = all.flatMap(({ path, given }) => (given.has(path) ? [] : [...given]));
  const says = [...whole, whereTo("", new Map(parts), "Their")].filter((one) => one !== undefined);
  return says.length > 0 ? says.join(" ") : undefined;
}

/** Says which boxes these changes take away, by where they were before. */
export function goneBy(tree: Tree, changes: readonly Change[]): (path: string) => boolean {
  const { tree: after, moved } = fit(tree, changes);
  return (path) => entryAt(tree, path) !== undefined && !entryAt(after, now(path, moved));
}
