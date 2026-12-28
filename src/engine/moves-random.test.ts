// Whatever comes, goes or moves, and whenever that is: the picture right after it looks like the one right before. And once
// everybody has arrived, the page is the same as one that has always been like that.
import { expect, it } from "vitest";
import type { Tree } from "#bones/tree";
import { Dice } from "#board/robot";
import { column, drawing, each, screen, text, title } from "#draw/index";
import { MOST } from "#engine/list";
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
/** Two lists in one box, such as the messages of a chat and those that one has just sent. */
const Two = drawing({
  Home: screen({
    List: column.rest.scrolls({ Row: text.many.high(50), Coming: text.many.high(50) }),
  }),
});
/** The first of several messages from the same person says who that is. So the others are lower, at their beginning. */
const Runs = drawing({
  Home: screen({
    List: column.rest.scrolls({
      Row: column.many({ Who: text.high(20).onlyIn("first"), Says: text.high(30) }),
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

const whoOf = (name = ""): string => ["Ada", "Ben"][Number(name) % 2] ?? "";
const inRuns = (names: readonly string[]): object => ({
  Row: each(
    names.map((id, k) => ({ id, isFirst: k === 0 || whoOf(names[k - 1]) !== whoOf(id) })),
    ({ id, isFirst }) => ({ is: isFirst ? "first" : null, Who: whoOf(id), Says: id }),
  ),
});
/** What stands behind this one is in the second list. So when anything goes past it, that changes its list. */
const NEXT = "|";
const listsIn = (names: readonly string[]): readonly (readonly string[])[] => {
  const at = names.includes(NEXT) ? names.indexOf(NEXT) : names.length;
  return [names.slice(0, at), names.slice(at + 1)];
};
const inTwo = (names: readonly string[]): object => {
  const [first = [], second = []] = listsIn(names);
  return { ...rows(first), Coming: each(second, (name) => name) };
};

/** The same drawing, but its list opens at its end. */
const fromTheEnd = (tree: Tree): Tree =>
  JSON.parse(JSON.stringify(tree).replaceAll('"scrolls":true', '"scrolls":"from the end"')) as Tree;

interface Case {
  readonly tree: Tree;
  readonly fill: (names: readonly string[]) => object;
  /** So many rows there are at the beginning. From 200 on, only those exist that one sees. */
  readonly count: number;
  /** The names of all rows that share a list with this one. */
  readonly listOf?: (name: string) => string;
  /** There are two lists in one box, and this says what is in each of them. */
  readonly listsIn?: typeof listsIn;
  /** What somebody reads in each row. That has to stay where one saw it, and not the edge of the row. */
  readonly reads?: string;
}
const CASES: Readonly<Record<string, Case>> = {
  "a list": { tree: List, fill: rows, count: 14 },
  "rows with more than one line": { tree: Uneven, fill: uneven, count: 16 },
  "groups with rows in them": { tree: Groups, fill: inGroups, count: 15, listOf: homeOf },
  "a long list": { tree: List, fill: rows, count: 300 },
  "rows with a line above their words": { tree: Runs, fill: inRuns, count: 16, reads: "Says" },
  "two lists in one box": { tree: Two, fill: inTwo, count: 14, listsIn },
  "a long list with a short one beside it": { tree: Two, fill: inTwo, count: 300, listsIn },
};
const EACH = Object.entries(CASES).flatMap(([name, one]) => [
  [name, one, 1] as const,
  [`${name}, from its end`, { ...one, tree: fromTheEnd(one.tree) }, -1] as const,
]);

/**
 * Someone goes elsewhere, comes or goes, or several of that at once. Sometimes all of them turn round. One of those that were
 * there `before` can come back.
 */
function changed(
  names: readonly string[],
  before: readonly string[],
  dice: Dice,
): readonly string[] {
  const all = [...names];
  for (let k = 1 + dice.below(4); k > 0; k--) {
    const [one] = dice.next() < 0.7 ? all.splice(dice.below(all.length), 1) : [];
    const again = before.length > 0 && dice.next() < 0.5 ? dice.pick(before) : undefined;
    const name = one ?? again ?? String(1000 + dice.below(9000));
    if (dice.next() < 0.75 && !all.includes(name)) {
      all.splice(dice.below(all.length + 1), 0, name);
    }
  }
  return dice.next() < 0.05 ? all.reverse() : all;
}
/** Whether every list still has one of its rows. Otherwise it's another one, and that is there at once. */
function isSame(before: readonly string[], now: readonly string[], one: Case): boolean {
  const { listOf } = one;
  if (one.listsIn) {
    // Those in one box belong together. So a row can as well be in the other one by now, as long as one of them has stayed.
    const isStill = (had: readonly string[], k: number): boolean =>
      had.some((name) => listsIn(now)[k]?.includes(name));
    const lists = listsIn(before);
    return (
      lists.some(isStill) &&
      lists.every((had) => had.length === 0 || had.some((name) => now.includes(name)))
    );
  }
  const lists = new Set(before.map((name) => listOf?.(name)));
  return [...lists].every((list) => {
    const [had, has] = [before, now].map((all) => all.filter((name) => listOf?.(name) === list));
    return has?.length === 0 ? listOf !== undefined : had?.some((name) => has?.includes(name));
  });
}
/**
 * Whether any of these is still in the list that it was in. In the other one, a long list has no row for it when it's out of
 * sight there, and then nobody knows how far it went.
 */
const isAnyHere = (
  before: readonly string[],
  now: readonly string[],
  all: readonly Seen[],
): boolean =>
  all.some(({ says }) =>
    listsIn(before).some((had, k) => had.includes(says) && listsIn(now)[k]?.includes(says)),
  );
/** Whether one of its lists has no row any more. Then nobody can show what is still on its way out in there. */
const isEmptied = (before: readonly string[], now: readonly string[], one: Case): boolean =>
  one.listsIn?.(before).some(({ length }, k) => length > 0 && listsIn(now)[k]?.length === 0) ===
  true;
/** Which of them aren't in the other picture. Less than a pixel and a half of the page counts for nothing. */
const missing = (all: readonly Seen[], others: readonly Seen[], scale: number): readonly string[] =>
  all
    .filter(
      ({ says, at, much }) =>
        !others.some(
          (one) =>
            one.says === says &&
            Math.abs(one.at - at) < 1.5 * scale &&
            Math.abs(one.much - much) <= 0.02,
        ),
    )
    .map(({ says, at, much }) => `${says} at ${at}, ${much} of it`);

/** How far one can scroll when these lists stand below each other. */
function endOf(page: Page, ...lists: readonly string[]): number {
  const highs = lists.map((name) => {
    const { rows: all, isLong, count, pitch } = page.listOf(name);
    return isLong ? count * pitch : Math.max(0, ...all.map(({ top, h }) => top + (h[0] ?? 0)));
  });
  return highs.reduce((sum, high) => sum + high, -HIGH);
}
const namesIn = (all: readonly Seen[], names: readonly string[]): readonly Seen[] =>
  all.filter(({ says }) => names.includes(says));
/** Whether one sees any of them in both pictures. */
const isAnyIn = (all: readonly Seen[], others: readonly Seen[]): boolean =>
  all.some(({ says }) => others.some((one) => one.says === says));
/** So far, a change alone can bring the rows. When the page is scrolled as well, that comes on top of it. */
const MORE = 500;

it.each(EACH)("looks the same right after any change of %s", (_, one, side) => {
  const { tree, fill, count, listOf, reads = "" } = one;
  const boxes = listOf ? ["Group"] : one.listsIn ? ["Row", "Coming"] : ["Row"];
  let [moments, jumps, between] = [0, 0, 0];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const dice = new Dice(seed);
    const scale = dice.pick([1, 1.5, 2, 3]);
    let names: readonly string[] = Array.from({ length: count }, (__, k) =>
      one.listsIn && k === count - 3 ? NEXT : String(k + 1),
    );
    const page = new Page(tree, fill(names), { scale, reads });
    const always = (all: readonly string[]): Page => {
      const same = new Page(tree, fill(all), { scale, reads });
      same.scrolled = page.scrolled;
      same.show(fill(all));
      return same;
    };
    const somewhere = (): number =>
      dice.next() < 0.4 ? page.scrolled : side * dice.below(Math.max(1, endOf(page, ...boxes)));
    let time = 0;
    let gone: readonly string[] = [];
    for (let k = 0; k < 8; k++) {
      time += dice.below(130);
      // Somebody scrolls, and then something comes in. It can bring the page elsewhere, too, so that nobody gets pushed.
      page.scrolled = somewhere();
      page.show(fill(names));
      page.at(time);
      const next = changed(names, gone, dice);
      const [before, sawBefore, from] = [page.seen(), page.inSight(), page.scrolled];
      page.show(fill(next), somewhere());
      // One that comes isn't there yet. And one that goes can come into sight with its group, or it's missing above.
      const [after, seesNow] = [page.seen(), page.inSight().filter(({ much }) => much === 1)];
      const says = `${seed}.${k}, ${names.slice(0, 20)} → ${next.slice(0, 20)}`;
      const [ends, far] = [always(next).inSight(), Math.abs(page.scrolled - from)];
      const onWay = missing(namesIn(ends, names), after, scale);
      const stays = isEmptied(names, next, one) ? namesIn(sawBefore, next) : sawBefore;
      const atOnce = [...missing(stays, after, scale), ...missing(seesNow, before, scale)];
      const twice = after.filter(
        (row, nth) => after.findIndex((other) => other.says === row.says) < nth,
      );
      expect(twice, `there twice in ${says}`).toEqual([]);
      const hasGoneFar = far > HIGH + MORE && !isAnyIn(sawBefore, ends);
      if (hasGoneFar && isAnyHere(names, next, sawBefore)) {
        // Nobody can follow that. So all who were there before are at their places.
        jumps++;
        expect(onWay, `on its way in ${says}`).toEqual([]);
      } else if (!hasGoneFar && isSame(names, next, one)) {
        moments++;
        // Somewhere in between, either is right. But it's never a bit of both.
        const isEither = far >= HIGH && onWay.length === 0;
        between += isEither ? 1 : 0;
        expect(isEither ? [] : atOnce, `gone or there at once in ${says}`).toEqual([]);
      }
      gone = names.filter((name) => !next.includes(name));
      names = next;
    }
    page.at(time + 1);
    page.at(time + 300);
    expect(page.moves.isAny).toBe(false);
    expect(page.seen()).toEqual(always(names).seen());
  }
  expect(moments + jumps).toBeGreaterThan(SEEDS * 6);
  expect(between).toBeLessThan(SEEDS / 2);
  // Only a long list has room for that.
  expect(jumps > SEEDS / 2).toBe(count > MOST);
});
