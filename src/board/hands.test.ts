// A robot draws pages that it knows, box by box, and looks each time whether the box landed where it was
// meant. The limits are a bit below what it reaches today.
import { expect, it, vi } from "vitest";
import { entriesIn, join, nameIn } from "#bones/address";
import { withFacts, withInside } from "#bones/anew";
import type { Way } from "#bones/place";
import type { Box, Facts, Tree } from "#bones/tree";
import { layFirst } from "#board/fixture";
import { land, type Last } from "#board/land";
import { kidsOf, type Laid, numberOf, rectOf } from "#board/lay";
import { PAGES, ROOMY } from "#board/pages";
import { between, type Rect, size } from "#board/rect";
import { Dice, type Hand, HANDS, type Miss, pullOver, right, shapeOf, treeOf } from "#board/robot";
import { sizeIn } from "#board/size";

// It takes a few seconds, and a good deal longer where a machine is slow or busy.
vi.setConfig({ testTimeout: 60_000 });

type Who = keyof typeof HANDS;
const rectAt = ({ page, part }: Laid, path: string): Rect => rectOf(part, numberOf(page, path));

it.each<[Who, number, number]>([
  ["exact", 99, 97],
  ["mouse", 96, 93],
  ["finger", 88, 85],
])("draws six pages with this hand: %s", (who, inOrder, inAnyOrder) => {
  expect(right(drawPages(PAGES, HANDS[who], false))).toBeGreaterThan(inOrder);
  expect(right(drawPages(PAGES, HANDS[who], true))).toBeGreaterThan(inAnyOrder);
});

it.each<[Who, number, number]>([
  ["exact", 99, 98],
  ["mouse", 98, 97],
  ["finger", 95, 90],
])(
  "draws bars at the bottom, things in the middle, and more around them: %s",
  (who, inOrder, inAnyOrder) => {
    expect(right(drawPages(ROOMY, HANDS[who], false))).toBeGreaterThan(inOrder);
    expect(right(drawPages(ROOMY, HANDS[who], true))).toBeGreaterThan(inAnyOrder);
  },
);

it.each<[Who, number]>([
  ["exact", 98],
  ["mouse", 91],
  ["finger", 74],
])("draws beside something that stands alone: %s", (who, limit) => {
  expect(right(drawBeside(PAGES, HANDS[who]))).toBeGreaterThan(limit);
});

it.each<[Who, number]>([
  ["exact", 87],
  ["mouse", 76],
  ["finger", 62],
])("draws around two or three: %s", (who, limit) => {
  expect(right(drawAround([...PAGES, ...ROOMY], HANDS[who]))).toBeGreaterThan(limit);
});

/**
 * From the outside in, and each box where it lies on the page with everything that is there by then. In any
 * order, a box can come before the one above it.
 */
function drawPages(pages: readonly Box[], hand: Hand, isInAnyOrder: boolean): readonly Miss[] {
  const misses: Miss[] = [];
  for (const page of pages) {
    const goal = layFirst(treeOf(page));
    for (let round = 1; round <= 6; round++) {
      const dice = new Dice(round * 7919);
      const done = new Set([page.name]);
      let last: Last | undefined;
      const mix = (kids: readonly Box[]): readonly Box[] =>
        isInAnyOrder ? dice.shuffle(kids) : kids;
      for (const path of orderOf(page, page.name, mix)) {
        const now = layFirst(treeOf(soFar(page, page.name, done, goal)));
        done.add(path);
        const meant = layFirst(treeOf(soFar(page, page.name, done, goal)));
        const pull = pullOver(rectAt(meant, path), hand, dice);
        const [best] = land(now, pull, { name: "New" }, last);
        const isRight = best && isAsMeant(best.after, meant, path, hand);
        last = best && { drawn: between(pull.from, pull.to), rect: best.rect };
        misses.push(isRight ? undefined : `${path}: ${JSON.stringify(best?.changes)}`);
      }
    }
  }
  return misses;
}
/** First all boxes in a box, and then what is in each of them. */
function orderOf(
  box: Box,
  path: string,
  mix: (kids: readonly Box[]) => readonly Box[],
): readonly string[] {
  const kids = mix(box.inside ?? []);
  return [
    ...kids.map(({ name }) => join(path, name)),
    ...kids.flatMap((kid) => orderOf(kid, join(path, kid.name), mix)),
  ];
}
/** The page with what is drawn already. A box that isn't full yet is plain, and as big as it was drawn. */
function soFar(box: Box, path: string, done: ReadonlySet<string>, goal: Laid, along?: Way): Box {
  const way = box.row ? 0 : 1;
  const inside = (box.inside ?? [])
    .filter(({ name }) => done.has(join(path, name)))
    .map((kid) => soFar(kid, join(path, kid.name), done, goal, way));
  const now = withInside(box, inside);
  if (along === undefined || entriesIn(goal.tree, path).every((entry) => done.has(entry.path))) {
    return now;
  }
  const rect = rectAt(goal, path);
  const isOpen = (one: Way): boolean => {
    const isKnown = (one === 0 ? box.wide : box.high) !== undefined;
    return !isKnown && !(one === along ? box.rest : box.at === undefined);
  };
  const sizes = ([0, 1] as const)
    .filter(isOpen)
    .map((one): Facts => sizeIn(one, Math.round(size(rect, one))));
  const row = inside.length > 0 ? box.row : undefined;
  return withFacts(now, Object.assign({ row, kind: undefined }, ...sizes));
}
/** Whether the page is as the robot has it in mind, with the new box in the place of this one. */
function isAsMeant(got: Laid, meant: Laid, path: string, { slack }: Hand): boolean {
  const named = (box: Box): Box => ({
    ...box,
    name: box.name === "New" ? nameIn(path) : box.name,
    inside: (box.inside ?? []).map(named),
  });
  const [is, was] = [got, meant].map(({ tree }) => tree.boxes[0]) as [Box, Box];
  if (shapeOf(named(is)) !== shapeOf(was)) {
    return false;
  }
  // A hand is off, and sizes come in steps. Apart from that, everything has to lie in its place.
  return meant.page.cells.every(({ at }) => {
    const [one, two] = [rectOf(got.part, at), rectOf(meant.part, at)];
    return Math.abs(one.x - two.x) + Math.abs(one.y - two.y) <= slack * 2 + 4;
  });
}

/** Takes a row, leaves only its first box in its place, and draws the second one beside that again. */
function drawBeside(pages: readonly Box[], hand: Hand): readonly Miss[] {
  return pages.flatMap((page) =>
    rowsIn(page, page.name).flatMap(({ path, row }) => {
      const [first, second] = row.inside as [Box, Box];
      const now = layFirst(swap(page, path, withFacts(first, { at: row.at, rest: row.rest })));
      // In the middle the two of them stand together. Anywhere else, the first one takes what is left.
      const isShort = first.wide !== undefined || row.at?.includes("middle");
      const inside = [
        withFacts(first, { rest: isShort ? undefined : true }),
        withFacts(second, second.rest ? { rest: undefined, wide: 120 } : {}),
      ];
      const meant = layFirst(swap(page, path, withFacts(row, { high: undefined, inside })));
      const aim = rectAt(meant, join(path, second.name));
      return Array.from({ length: 6 }, (_, k): Miss => {
        const dice = new Dice((k + 1) * 104_729);
        const [best] = land(now, pullOver(aim, hand, dice), { name: "New" });
        const names = best && namesBeside(best.after, best.box);
        return names === `${first.name},New` ? undefined : `${path}: ${names}`;
      });
    }),
  );
}
const namesBeside = (laid: Laid, path: string): string =>
  kidsOf(laid, numberOf(laid.page, path.slice(0, path.lastIndexOf("."))))
    .map(({ box }) => box.name)
    .join();
function swap(page: Box, path: string, by: Box): Tree {
  const go = (box: Box, at: string): Box => {
    const kids = (box.inside ?? []).map((kid) => go(kid, join(at, kid.name)));
    return at === path ? by : withInside(box, kids);
  };
  return treeOf(go(page, page.name));
}
/** The rows in a column in which something else stands as well. Behind one at the right there is no room. */
function rowsIn(box: Box, path: string): readonly { readonly path: string; readonly row: Box }[] {
  const { inside = [] } = box;
  return inside.flatMap((kid) => {
    const own = join(path, kid.name);
    const isRow = !box.row && kid.row && !kid.kind && kid.at !== "right";
    const isFull = (kid.inside?.length ?? 0) > 1 && inside.length > 1;
    return [...(isRow && isFull ? [{ path: own, row: kid }] : []), ...rowsIn(kid, own)];
  });
}

/** Draws a frame around two or three boxes that stand beside each other. */
function drawAround(pages: readonly Box[], hand: Hand): readonly Miss[] {
  const dice = new Dice(31);
  return pages.flatMap((page) => {
    const laid = layFirst(treeOf(page));
    const homes = laid.page.cells
      .filter(({ holds }) => holds)
      .map(({ at }) => kidsOf(laid, at))
      .filter(({ length }) => length > 2);
    return Array.from({ length: homes.length > 0 ? 30 : 0 }, (): Miss => {
      const kids = dice.pick(homes);
      const from = dice.below(kids.length - 1);
      const run = kids.slice(from, from + 2 + dice.below(2)).slice(0, kids.length - 1);
      const rects = run.map(({ rect }) => rect);
      const gap = (): number => 7 + dice.miss(hand);
      const [best] = land(laid, {
        from: [
          Math.min(...rects.map(({ x }) => x)) - gap(),
          Math.min(...rects.map(({ y }) => y)) - gap(),
        ],
        to: [
          Math.max(...rects.map(({ x, wide }) => x + wide)) + gap(),
          Math.max(...rects.map(({ y, high }) => y + high)) + gap(),
        ],
        slack: hand.slack,
      });
      const held = best ? kidsOf(best.after, numberOf(best.after.page, best.box)) : [];
      const [is, meant] = [held, run].map((some) => some.map(({ box }) => box.name).join());
      return is === meant ? undefined : `${meant}: ${best?.how} ${is}`;
    });
  });
}
