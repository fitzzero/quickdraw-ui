// What a box is called on every page that shows it: its address in the drawing, and the ids of the rows that it stands in.
// Where a part is used again, that's the address of the part. So whatever two pages borrow is called the same on both.
import { entryAt, join, partAt } from "#bones/address";
import type { Tree } from "#bones/tree";
import type { Id } from "#engine/list";
import { type Cells, isScroller, type Page, scrollWay } from "#engine/page";
import type { Spot, Twin } from "#web/twin";

/** The address, and then the id of each row that is around the box or that it is itself, from the outside in. */
export type Name = readonly [address: string, ...rows: readonly (string | number)[]];

interface Known {
  /** The addresses of all boxes, by their numbers on the page. */
  readonly addresses: ReadonlyMap<number, string>;
  /** How one gets to a box: the numbers of the lists that it stands in, from the outside in, and last its own. */
  readonly ways: ReadonlyMap<string, readonly number[]>;
}
const known = new WeakMap<Page, Known>();
/** Worked out once for each page. */
function knownOn(tree: Tree, page: Page): Known {
  const found = known.get(page) ?? readNames(tree, page);
  known.set(page, found);
  return found;
}
function readNames(tree: Tree, page: Page): Known {
  const [addresses, ways] = [new Map<number, string>(), new Map<string, readonly number[]>()];
  const walk = ({ cells }: Cells, home: string, lists: readonly number[]): void => {
    const addressOf = (at: number): string => {
      const { within = -1, box = { name: "" } } = cells[at] ?? {};
      const path = within < 0 ? home : join(addressOf(within), box.name);
      const { box: own } = entryAt(tree, path) ?? {};
      return own ? partAt(tree, path, own) : path;
    };
    for (const { id, at, rows } of cells) {
      const address = addressOf(at);
      if (rows) {
        // Its rows have the same address, and each of them its id behind that.
        walk(rows, address, [...lists, at]);
      } else {
        // The same part can be there more than once.
        let name = address;
        for (let count = 2; ways.has(name); count++) {
          name = `${address} (${count})`;
        }
        addresses.set(id, name);
        ways.set(name, [...lists, at]);
      }
    }
  };
  walk(page, page.screen, []);
  return { addresses, ways };
}

/** What scrolls, by what it's called: the number of its box, and whether that goes to the side. */
export type Scrollers = Readonly<Record<string, readonly [id: number, isAcross: 0 | 1]>>;
/**
 * All that scrolls on a page, but for what stands in a row. A build says it in the HTML, so somebody who comes back is where they were before
 * any code has come (src/web/first.ts).
 */
export function scrollersOf(tree: Tree, page: Page): Scrollers {
  const { addresses } = knownOn(tree, page);
  return Object.fromEntries(
    page.cells.filter(isScroller).flatMap((cell) => {
      const name = addresses.get(cell.id);
      return name === undefined ? [] : [[name, [cell.id, scrollWay(cell) === 0 ? 1 : 0]]];
    }),
  );
}

/** Nothing comes back for a box that isn't on the page any more. */
export function nameOf(twin: Twin, tree: Tree, { part, at }: Spot): Name | undefined {
  const address = knownOn(tree, twin.page).addresses.get(part.list.cells[at]?.id ?? -1);
  const rows: Id[] = [];
  let row = part;
  for (let home = twin.homeOf(row); home; home = twin.homeOf(row)) {
    const id = twin.listAt(home.part, home.at)?.idOf(row);
    if (id === undefined) {
      return undefined;
    }
    rows.unshift(id);
    row = home.part;
  }
  return address === undefined ? undefined : [address, ...rows];
}
/** Whether this page has such a box at all. The row that it stands in may not have come yet. */
export const hasBox = (twin: Twin, tree: Tree, [address]: Name): boolean =>
  knownOn(tree, twin.page).ways.has(address);
/** The box of the same name on another screen of the same page, when one can't repeat the other. */
export function turnedOf(twin: Twin, tree: Tree, name: Name): Name | undefined {
  if (hasBox(twin, tree, name)) {
    return name;
  }
  const [address, ...rows] = name;
  const dot = address.indexOf(".");
  if (dot < 0) {
    return undefined;
  }
  const { ways } = knownOn(tree, twin.page);
  const direct = `${twin.page.screen}${address.slice(dot)}`;
  if (ways.has(direct)) {
    return [direct, ...rows];
  }
  const leaf = `.${address.slice(address.lastIndexOf(".") + 1)}`;
  const matches = [...ways.keys()].filter((key) => key.endsWith(leaf));
  return matches.length === 1 ? [matches[0] as string, ...rows] : undefined;
}
const choiceSpot = (part: Spot["part"], at: number | undefined): Spot | undefined =>
  at !== undefined && part.list.cells[at]?.box.kind === "choice" ? { part, at } : undefined;

/** The box that is called like that. In a long list, its row comes right now. */
export function spotOf(twin: Twin, tree: Tree, [address, ...rows]: Name): Spot | undefined {
  const way = knownOn(tree, twin.page).ways.get(address) ?? [];
  let { part } = twin;
  for (const [k, id] of rows.entries()) {
    const at = way[k];
    if (k === rows.length - 1 && way.length === rows.length) {
      return choiceSpot(part, at);
    }
    const row = at === undefined ? undefined : twin.rowWith({ part, at }, id);
    if (!row) {
      return choiceSpot(part, at);
    }
    part = row;
  }
  const at = way[rows.length];
  if (way.length === rows.length + 2) {
    return choiceSpot(part, at);
  }
  return at === undefined || way.length > rows.length + 1 ? undefined : { part, at };
}
