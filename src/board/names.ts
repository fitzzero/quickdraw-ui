// New names for the boxes that a hand draws or carries. Nobody has to think about them: where one is
// taken, the next number does.
import { around, join, nameIn } from "#bones/address";
import { listIn } from "#bones/edit";
import { COLUMN, ROW } from "#bones/names";
import type { Way } from "#bones/place";
import type { Box } from "#bones/tree";
import type { Draft } from "#board/draft";
import type { Kid, Laid } from "#board/lay";
import type { Page } from "#engine/page";

export class Names {
  private readonly taken: ReadonlySet<string>;
  /** Of all boxes on the page, and of some others. */
  constructor({ cells }: Page, others: readonly Box[] = []) {
    const all = [...cells.map(({ box }) => box), ...others];
    this.taken = new Set(all.map(({ name }) => name.toLowerCase()));
  }
  /** The name itself, or the name with the next number that is free. */
  free(name: string): string {
    let next = name;
    for (let k = 2; this.taken.has(next.toLowerCase()); k++) {
      next = `${name} ${k}`;
    }
    return next;
  }
  /** For a new row, or a new column. */
  row(way: Way): string {
    return this.free(way === 0 ? ROW : COLUMN);
  }
}

/**
 * Gives a box another name when somebody has its name in the box it goes into. Returns its address. `beside`
 * is a box that is going to stand in there as well.
 */
export function withFreeName(
  draft: Draft,
  { tree, page }: Laid,
  box: string,
  into: string,
  beside?: Kid,
): string {
  const own = nameIn(box);
  const others = listIn(tree, into).map(({ name }) => join(into, name));
  const isTaken = [...others, ...(beside ? [beside.path] : [])].some(
    (path) => path !== box && nameIn(path).toLowerCase() === own.toLowerCase(),
  );
  // It gets the new name where it stands now. So there it has to be free as well.
  const names = new Names(page, listIn(tree, around(box)));
  return isTaken ? draft.rename(box, names.free(own)) : box;
}
