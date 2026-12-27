// Whatever comes, goes or moves, and whenever that is: the picture right after it looks like the one right before. And once
// everybody has arrived, the page is the same as one that has always been like that.
import { expect, it } from "vitest";
import type { Tree } from "#bones/tree";
import { Dice } from "#board/robot";
import { column, drawing, each, screen, text, title } from "#draw/index";
import { HIGH, Page, type Seen } from "#engine/moves-fixture";

const List = drawing({
  Home: screen({ List: column.rest.scrolls({ Row: text.many.high(50) }) }),
});
/** Some of its rows have more than one line. */
const Uneven = drawing({
  Home: screen({ List: column.rest.scrolls({ Row: text.many }) }),
});
const Groups = drawing({
  Home: screen({
    All: column.rest.scrolls({
      Group: column.many({ Name: title, Who: text.many.high(50) }),
    }),
  }),
});
/** So many pages, and each of them changes eight times. */
const SEEDS = 50;
const HOMES = ["K", "G", "M"];
const homeOf = (name: string): string => HOMES[Number(name) % HOMES.length] as string;
const rows = (names: readonly string[]): object => ({ Row: each(names, (name) => name) });
const uneven = (names: readonly string[]): object => ({
  Row: each(names, (name) => (Number(name) % 3 === 0 ? `${name} ${"far ".repeat(20)}` : name)),
});
const inGroups = (names: readonly string[]): object => ({
  Group: each(
    [...new Set(names.map(homeOf))].map((id) => ({ id })),
    ({ id }) => ({
      Name: id,
      Who: each(
        names.filter((name) => homeOf(name) === id),
        (name) => name,
      ),
    }),
  ),
});

interface Case {
  readonly tree: Tree;
  readonly fill: (names: readonly string[]) => object;
  /** So many rows there are at the beginning. From 200 on, only those exist that one sees. */
  readonly count: number;
  /** The names of all rows that share a list with this one. */
  readonly listOf?: (name: string) => string;
}
const CASES: Readonly<Record<string, Case>> = {
  "a list": { tree: List, fill: rows, count: 14 },
  "rows with more than one line": { tree: Uneven, fill: uneven, count: 16 },
  "groups with rows in them": { tree: Groups, fill: inGroups, count: 15, listOf: homeOf },
  "a long list": { tree: List, fill: rows, count: 300 },
};

/** Someone goes elsewhere, comes or goes, or several of that at once. Sometimes all of them turn round. */
function changed(names: readonly string[], dice: Dice): readonly string[] {
  const all = [...names];
  for (let k = 1 + dice.below(4); k > 0; k--) {
    const [one] = dice.next() < 0.7 ? all.splice(dice.below(all.length), 1) : [];
    const name = one ?? String(1000 + dice.below(9000));
    if (dice.next() < 0.75 && !all.includes(name)) {
      all.splice(dice.below(all.length + 1), 0, name);
    }
  }
  return dice.next() < 0.05 ? all.reverse() : all;
}
/** Whether every list still has one of its rows. Otherwise it's another one, and that is there at once. */
function isSame(before: readonly string[], now: readonly string[], { listOf }: Case): boolean {
  const lists = new Set(before.map((name) => listOf?.(name)));
  return [...lists].every((list) => {
    const [had, has] = [before, now].map((all) => all.filter((name) => listOf?.(name) === list));
    return has?.length === 0 ? listOf !== undefined : had?.some((name) => has?.includes(name));
  });
}
/** Which of them aren't in the other picture, within a pixel of the page. */
const missing = (all: readonly Seen[], others: readonly Seen[], scale: number): readonly string[] =>
  all
    .filter(
      ({ says, at, much }) =>
        !others.some(
          (one) =>
            one.says === says &&
            Math.abs(one.at - at) <= scale + 0.01 &&
            Math.abs(one.much - much) <= 0.02,
        ),
    )
    .map(({ says, at, much }) => `${says} at ${at}, ${much} of it`);

const endOf = (page: Page, name: string): number =>
  Math.max(0, ...page.listOf(name).rows.map(({ top, h }) => top + (h[0] ?? 0))) - HIGH;

it.each(Object.entries(CASES))("looks the same right after any change of %s", (_, one) => {
  const { tree, fill, count, listOf } = one;
  let moments = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const dice = new Dice(seed);
    const scale = dice.pick([1, 1.5, 2, 3]);
    let names: readonly string[] = Array.from({ length: count }, (__, k) => String(k + 1));
    const page = new Page(tree, fill(names), { scale });
    const somewhere = (): number =>
      dice.next() < 0.4
        ? page.scrolled
        : dice.below(Math.max(1, endOf(page, listOf ? "Group" : "Row")));
    let time = 0;
    for (let k = 0; k < 8; k++) {
      time += dice.below(130);
      // Somebody scrolls, and then something comes in. It can bring the page elsewhere, too, so that nobody gets pushed.
      page.scrolled = somewhere();
      page.show(fill(names));
      page.at(time);
      const next = changed(names, dice);
      const [before, sawBefore] = [page.seen(), page.inSight()];
      page.show(fill(next), somewhere());
      // One that comes isn't there yet. And one that goes can come into sight with its group, or it's missing above.
      const [after, seesNow] = [page.seen(), page.inSight().filter(({ much }) => much === 1)];
      if (isSame(names, next, one)) {
        moments++;
        const says = `${seed}.${k}, ${names.slice(0, 20)} → ${next.slice(0, 20)}`;
        expect(missing(sawBefore, after, scale), `gone at once in ${says}`).toEqual([]);
        expect(missing(seesNow, before, scale), `there at once in ${says}`).toEqual([]);
      }
      names = next;
    }
    page.at(time + 1);
    page.at(time + 300);
    expect(page.moves.isAny).toBe(false);
    const fresh = new Page(tree, fill(names), { scale });
    fresh.scrolled = page.scrolled;
    fresh.show(fill(names));
    expect(page.seen()).toEqual(fresh.seen());
  }
  expect(moments).toBeGreaterThan(SEEDS * 6);
});
