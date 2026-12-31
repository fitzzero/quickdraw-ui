// What a drawing says about depth. "A behind B" is the same as "B in front of A". On one page, that's an order: whatever is in
// front rises. And a page itself floats above the board like that, or lies below it.
import { entryAt, join } from "#bones/address";
import type { Box, Near, Tree } from "#bones/tree";
import { APART, type Front } from "#engine/heights";
import { oneByOne } from "#engine/one-by-one";
import type { Cell, Page } from "#engine/page";

/** Nobody sees further than this. And whoever draws has no larger numbers (src/web/letters/stack.ts). */
const FAR = 12_000;
const deepOf = ({ near = [] }: Box): readonly Near[] =>
  near.filter(({ side }) => side === "behind" || side === "in front of");

/** All addresses that mean this box: the one where it's written, and those of the parts that it repeats. */
export function namesOf(tree: Tree, path: string, { same }: Box): readonly [string, ...string[]] {
  const all: [string, ...string[]] = [path];
  for (let part = same; part !== undefined; part = entryAt(tree, part)?.box.same) {
    all.push(part);
  }
  return all;
}

/** Which boxes of a page are in front of which. One that has the other one in it says nothing. */
export function frontsOn(tree: Tree, page: Page): readonly Front[] {
  const { cells } = page;
  const all = cells.filter(({ up, box }) => up >= 0 && deepOf(box).length > 0);
  // Hardly any page says that, and then nobody looks any further.
  const find = all.length > 0 ? finderOn(tree, page) : () => undefined;
  return all.flatMap((cell) =>
    deepOf(cell.box).flatMap(({ side, to, by = APART }) => {
      const other = find(cell, to);
      if (!other || isIn(cell, other) || isIn(other, cell)) {
        return [];
      }
      const [front, back] = side === "behind" ? [other.at, cell.at] : [cell.at, other.at];
      return [{ front, back, by }];
    }),
  );
}
const isIn = ({ at }: Cell, outer: Cell): boolean => at >= outer.at && at < outer.end;
/** Finds a box by its address. When a page shows a part twice, it's the one that is nearest to whoever asks. */
function finderOn(
  tree: Tree,
  { screen, cells }: Page,
): (from: Cell, to: string) => Cell | undefined {
  /** The box that is written there, and those that repeat it. All of them in their order. */
  const [is, shows] = [new Map<string, Cell[]>(), new Map<string, Cell[]>()];
  /** Where what is in a box is written. */
  const inside: string[] = [];
  const add = (all: Map<string, Cell[]>, name: string, cell: Cell): void => {
    const others = all.get(name);
    if (others) {
      others.push(cell);
    } else {
      all.set(name, [cell]);
    }
  };
  for (const cell of cells) {
    const { at, within, box } = cell;
    const path = within < 0 ? screen : join(inside[within] ?? "", box.name);
    const [name, ...parts] = namesOf(tree, path, box);
    add(is, name, cell);
    parts.forEach((part) => add(shows, part, cell));
    inside[at] = parts.at(-1) ?? name;
  }
  return (from, to) => {
    for (let around: Cell | undefined = from; around; around = cells[around.up]) {
      const found = firstIn(is.get(to), around) ?? firstIn(shows.get(to), around);
      if (found) {
        return found;
      }
    }
    return undefined;
  };
}
/** The first of them that is in this box. There can be thousands. */
function firstIn(all: readonly Cell[] = [], outer: Cell): Cell | undefined {
  let [from, to] = [0, all.length];
  while (from < to) {
    const middle = (from + to) >> 1;
    [from, to] = (all[middle] as Cell).at < outer.at ? [middle + 1, to] : [from, middle];
  }
  const found = all[from];
  return found && isIn(found, outer) ? found : undefined;
}

/**
 * How far above the board a page begins, by its name. Below zero, it's below the board. Those that lie right on it aren't in
 * here, and those are most. `topOf` says how high everything on a page is.
 */
export function floorsOn(
  { boxes }: Tree,
  topOf: (page: string) => number,
): ReadonlyMap<string, number> {
  const numbers = new Map(boxes.map(({ name }, k) => [name, k]));
  const says = boxes.flatMap((box, own) =>
    deepOf(box).flatMap(({ side, to, by }) => {
      const other = numbers.get(to.split(".", 1)[0] ?? "");
      const [front, back] = side === "behind" ? [other, own] : [own, other];
      return front === undefined || back === undefined || front === back
        ? []
        : [{ own, front, back, by: by ?? APART, isSaid: by !== undefined }];
    }),
  );
  const floors: number[] = [];
  const tops: number[] = [];
  const floorOf = (page: number): number => floors[page] ?? 0;
  const topAt = (page: number): number => {
    tops[page] ??= topOf(boxes[page]?.name ?? "");
    return floorOf(page) + (tops[page] ?? 0);
  };
  // First each gets the place that it asks for. One that is between two others can only have one of them, and rather with the
  // number that somebody has said.
  const wishes: (typeof says)[number][] = [];
  for (const one of [...says].sort((a, b) => Number(b.isSaid) - Number(a.isSaid))) {
    wishes[one.own] ??= one;
  }
  const asks = says.map(({ own, front, back }) => ({
    first: own === front ? back : front,
    then: own,
  }));
  for (const page of says.length > 0 ? oneByOne(boxes.length, asks) : []) {
    const wish = wishes[page];
    if (wish) {
      const { front, back, by } = wish;
      floors[page] = page === front ? topAt(back) + by : floorOf(front) - by - topAt(page);
    }
  }
  // Whatever still isn't clear above something that is behind it rises.
  const behind: (typeof says)[number][][] = [];
  says.forEach((one) => (behind[one.front] ??= []).push(one));
  const pairs = says.map(({ front, back }) => ({ first: back, then: front }));
  for (const page of says.length > 0 ? oneByOne(boxes.length, pairs) : []) {
    for (const { back, by } of behind[page] ?? []) {
      floors[page] = Math.max(floorOf(page), topAt(back) + by);
    }
  }
  return new Map(
    boxes.flatMap(({ name }, page) => {
      const floor = Math.max(-FAR, Math.min(FAR, floorOf(page)));
      return floor === 0 ? [] : [[name, floor] as const];
    }),
  );
}
