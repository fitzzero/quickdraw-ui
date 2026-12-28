// A hand deletes a box: all that changes then, and what the board says about it.
import { away } from "#board/away";
import { clear } from "#board/clear";
import type { Change, Did } from "#bones/act";
import { around, nameIn } from "#bones/address";
import { change } from "#bones/change";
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
/** Where each part of it is now that somebody else needs, by where it was. */
export type Given = ReadonlyMap<string, string>;
export function goes(tree: Tree, path: string): Omit<Gone, "says"> & { readonly given: Given } {
  const { changes, given } = away(tree, path);
  // With only one box left in it, a row that nobody drew goes, too.
  const left = clear(change(tree, changes).tree, around(path));
  const whole = changes.length > 1 ? true : undefined;
  return { changes: [...changes, ...left], whole, given };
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
export function whereTo(path: string, given: Given, whose = "Its"): string | undefined {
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
    ({ page, names }, k) =>
      `${k < more.length - 1 ? "," : ", and"} ${whose.toLowerCase()} ${listed(names)} on "${page}"`,
  );
  return `${whose} ${listed(first.names)} ${verb} on "${first.page}" now${others.join("")}.`;
}
function listed(names: readonly string[]): string {
  const more = names.length - FEW;
  const all = more > 1 ? [...names.slice(0, FEW), `${more} more`] : names;
  return all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`;
}
