// A hand deletes a box: all that changes then, and what the board says about it.
import { away } from "#board/away";
import { clear } from "#board/clear";
import { now } from "#board/follow";
import type { Change, Did } from "#bones/act";
import { around, entryAt, isIn, nameIn } from "#bones/address";
import { change } from "#bones/change";
import { pointingInto } from "#bones/edit";
import type { Tree } from "#bones/tree";

export interface Gone {
  readonly changes: readonly Change[];
  /** When others need something of it, either they get that or it stays. */
  readonly whole: true | undefined;
  /** Where that is now. */
  readonly says: string | undefined;
}
export function gone(tree: Tree, path: string): Gone {
  const { given, ...all } = goes(tree, path);
  return { ...all, says: whereTo(path, given) };
}
/** What each part of it is now that somebody else needs, from where it was. */
type Given = ReadonlyMap<string, string>;
function goes(tree: Tree, path: string): Omit<Gone, "says"> & { readonly given: Given } {
  const { changes, given } = away(tree, path);
  // With only one box left in it, a row that nobody drew goes, too.
  const left = clear(change(tree, changes).tree, around(path));
  const whole = changes.length > 1 ? true : undefined;
  return { changes: [...changes, ...left], whole, given };
}

/** The same for several at once. What only they need of each other goes along with them. */
export function goneTogether(tree: Tree, paths: readonly string[]): Gone {
  const [only, ...more] = paths;
  if (only !== undefined && more.length === 0) {
    return gone(tree, only);
  }
  const changes: Change[] = [];
  let whole: true | undefined;
  let [here, left] = [tree, usersFirst(tree, paths)];
  let all: readonly { readonly path: string; readonly given: Given }[] = [];
  for (let [path] = left; path !== undefined; [path] = left) {
    const one = goes(here, path);
    const { tree: next, moved } = change(here, one.changes);
    // What had gone into this one from another one of them has gone on from there.
    const further = (to: string): string =>
      one.given.has(to) ? now(to, one.given) : now(to, moved);
    all = [...all, { path, given: one.given }].map(({ given, ...own }) => ({
      ...own,
      given: new Map([...given].map(([part, to]) => [part, further(to)])),
    }));
    changes.push(...one.changes);
    whole = one.whole ?? whole;
    [here, left] = [next, left.slice(1).map((other) => now(other, moved))];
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

/** Says which boxes these changes take away, by where they were before. */
export function goneBy(tree: Tree, changes: readonly Change[]): (path: string) => boolean {
  const { tree: after, moved } = change(tree, changes);
  return (path) => entryAt(tree, path) !== undefined && !entryAt(after, now(path, moved));
}

/** One sentence for a deleted page whose parts moved elsewhere, or `undefined` when its steps say enough. */
export function onePageGone(
  before: Tree,
  after: Tree,
  did: readonly Did[],
): readonly string[] | undefined {
  if (did.length <= 1 || after.boxes.length !== before.boxes.length - 1) {
    return undefined;
  }
  const removed = before.boxes.filter((b) => !after.boxes.some((a) => a.name === b.name));
  const page = removed.length === 1 ? removed[0]?.name : undefined;
  if (page === undefined || !did.some(({ done }) => done.do === "remove" && done.box === page)) {
    return undefined;
  }
  const where = whereTo(page, away(before, page).given);
  if (where === undefined) {
    return undefined;
  }
  return [`${page} is gone, and ${where[0]?.toLowerCase() ?? ""}${where.slice(1, -1)}`];
}

/** So many names one reads at a glance. */
const FEW = 3;
/**
 * Where the parts of a deleted box are now, in one sentence. `given` says which ones somebody else needs. Nothing
 * comes back when nobody needed any of it.
 */
function whereTo(path: string, given: Given, whose = "Its"): string | undefined {
  const pages = new Map<string, string[]>();
  for (const [part, to] of given) {
    const page = to.split(".")[0] ?? to;
    pages.set(page, [...(pages.get(page) ?? []), nameIn(part)]);
  }
  const [first, ...more] = [...pages].map(([page, names]) => ({ page, names }));
  if (!first) {
    return undefined;
  }
  if (given.has(path)) {
    const what = path.includes(".") ? `"${nameIn(path)}"` : `Everything on "${path}"`;
    return `${what} stands on "${first.page}" now, where it's still needed.`;
  }
  const verb = first.names.length === 1 ? "stands" : "stand";
  const others = more.map(
    ({ page, names }) => `, and ${whose.toLowerCase()} ${listed(names)} on "${page}"`,
  );
  return `${whose} ${listed(first.names)} ${verb} on "${first.page}" now${others.join("")}.`;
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
function listed(names: readonly string[]): string {
  const more = names.length - FEW;
  const all = more > 1 ? [...names.slice(0, FEW), `${more} more`] : names;
  return all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`;
}
