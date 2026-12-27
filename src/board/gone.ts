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
  const { changes, given } = away(tree, path);
  // With only one box left in it, a row that nobody drew goes, too.
  const left = clear(change(tree, changes).tree, around(path));
  const whole = changes.length > 1 ? true : undefined;
  return { changes: [...changes, ...left], whole, says: whereTo(path, given) };
}

/** Summarizes a multi-step page deletion into one sentence when parts moved to other pages. */
export function onePageGone(before: Tree, after: Tree, did: readonly Did[]): readonly Did[] {
  if (did.length <= 1 || after.boxes.length !== before.boxes.length - 1) {
    return did;
  }
  const removed = before.boxes.filter((b) => !after.boxes.some((a) => a.name === b.name));
  const page = removed.length === 1 ? removed[0]?.name : undefined;
  if (page === undefined || !did.some(({ done }) => done.do === "remove" && done.box === page)) {
    return did;
  }
  const where = whereTo(page, away(before, page).given);
  if (where === undefined) {
    return did;
  }
  const says = `${page} is gone, and ${where[0]?.toLowerCase() ?? ""}${where.slice(1, -1)}`;
  return [
    { says, done: { do: "remove", box: page }, back: [...did].reverse().flatMap((d) => d.back) },
  ];
}

/** So many names one reads at a glance. */
const FEW = 3;
/**
 * Where the parts of a deleted box are now, in one sentence. `given` says which ones somebody else needs. Nothing
 * comes back when nobody needed any of it.
 */
function whereTo(path: string, given: ReadonlyMap<string, string>): string | undefined {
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
  const others = more.map(({ page, names }) => `, and its ${listed(names)} on "${page}"`);
  return `Its ${listed(first.names)} ${verb} on "${first.page}" now${others.join("")}.`;
}
function listed(names: readonly string[]): string {
  const more = names.length - FEW;
  const all = more > 1 ? [...names.slice(0, FEW), `${more} more`] : names;
  return all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`;
}
