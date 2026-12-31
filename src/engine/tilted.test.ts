// Boxes that the drawing says are turned. Their middle rises, and whatever is over them or in front of them stands clear.
import { expect, it } from "vitest";
import { MEANS } from "#board/fixture";
import { frontsOn } from "#board/in-front";
import { type Laid, layPage, numberOf, pathOf } from "#board/lay";
import { Dice } from "#board/robot";
import { heightsOn } from "#board/stands-out";
import { standing } from "#board/turn";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { APART, heightsOf, STEP } from "#engine/heights";
import { type Cell, isLifted } from "#engine/page";

const layed = (text: string, page = text.slice(0, text.indexOf(":"))): Laid =>
  layPage((readText(text) as { tree: Tree }).tree, page, MEANS);
/** What stands turned there: how far it's turned, how far its edges come out, and on which other one it stands. */
function turnedIn(laid: Laid): Readonly<Record<string, readonly unknown[]>> {
  const { tilted = [] } = heightsOn(laid);
  return Object.fromEntries(
    tilted.map(({ at, degrees, out, on }) => {
      const outer = tilted[on - 1];
      return [
        pathOf(laid.page, at),
        [degrees, out, outer ? pathOf(laid.page, outer.at) : undefined],
      ];
    }),
  );
}
const footOf = (laid: Laid, path: string): number =>
  heightsOn(laid).foot[numberOf(laid.page, path)] ?? -1;
/** The turned box on which this one stands, or which it is. */
function baseOf(laid: Laid, path: string): string | undefined {
  const { tilted = [], on = [] } = heightsOn(laid);
  const base = tilted[(on[numberOf(laid.page, path)] ?? 0) - 1];
  return base && pathOf(laid.page, base.at);
}

it("lets a turned box rise until its lower edge is where it would lie flat", () => {
  const text = (words: string): string => `Home: screen, 390 x 844
  Card: 200 x 90${words}
    Go: button "Go"
  Next: 200 x 90
`;
  const [flat, turned] = [layed(text("")), layed(text(", turned 30 left"))];
  expect(turnedIn(flat)).toEqual({});
  // Half of it is 100 wide, and half of that is how far its edges come out.
  expect(turnedIn(turned)).toEqual({ "Home.Card": [30, 50, undefined] });
  expect(footOf(flat, "Home.Card")).toBe(STEP);
  expect(footOf(turned, "Home.Card")).toBe(STEP + 50);
  // What is in it goes along, and what is beside it stays.
  expect(footOf(turned, "Home.Card.Go") - footOf(flat, "Home.Card.Go")).toBe(50);
  expect(footOf(turned, "Home.Next")).toBe(footOf(flat, "Home.Next"));
  // The button is the highest one, wherever on the card it is. So the page is as high as its higher edge with that.
  expect(heightsOn(turned).top - heightsOn(flat).top).toBe(100);
});

it("knows how far it's turned, however often it has gone around", () => {
  for (const [words, degrees] of [
    ["30 right", -30],
    ["390 left", 30],
    ["200 left", -160],
    ["270 right", 90],
    ["90 left", 90],
  ] as const) {
    const [found] = Object.values(turnedIn(layed(`Home: 400 x 300, turned ${words}\n`)));
    expect(found?.[0], words).toBe(degrees);
  }
  expect(turnedIn(layed("Home: 400 x 300, turned 360 left\n"))).toEqual({});
  // One that shows its back rises by how thick it is as well, because its upper face is the lower one.
  for (const [words, lift] of [
    ["90 left", 200],
    ["120 left", 174 + 8],
    ["180 left", 8],
  ] as const) {
    expect(footOf(layed(`Home: 400 x 300, turned ${words}\n`), "Home"), words).toBe(lift);
  }
});

it("turns whatever is written in a box along with it, also a dialog, but not what only lies over it", () => {
  const laid = layed(`Home: screen, 800 x 844
  Card: 400 x 400, turned 30 left
    Go: button "Go"
    Inner: 200 x 200, turned 90 right
      Deep: 40 high
    Ask: over Home.Card, 100 x 100
      Yes: button "Yes"
  Tip: over Home.Card, 100 x 40
  Menu: over Home.Card.Inner.Deep, 100 x 40
`);
  const [card, inner] = ["Home.Card", "Home.Card.Inner"];
  expect(turnedIn(laid)).toEqual({
    "Home.Card": [30, 100, undefined],
    "Home.Card.Inner": [-90, 100, card],
  });
  const bases = Object.fromEntries(
    ["", ".Go", ".Inner", ".Inner.Deep", ".Ask", ".Ask.Yes"].map((name) => [
      name,
      baseOf(laid, `Home.Card${name}`),
    ]),
  );
  expect(bases).toEqual({
    ...{ "": card, ".Go": card, ".Inner": inner, ".Inner.Deep": inner },
    ...{ ".Ask": card, ".Ask.Yes": card },
  });
  // The other two lie flat on the page, and clear of the higher edges.
  expect([baseOf(laid, "Home.Tip"), baseOf(laid, "Home.Menu")]).toEqual([undefined, undefined]);
  const [deep, tip, menu] = ["Home.Card.Inner.Deep", "Home.Tip", "Home.Menu"].map((path) =>
    footOf(laid, path),
  ) as [number, number, number];
  expect(menu).toBe(deep + 8 + 100 + 100 + APART);
  expect(tip).toBeGreaterThanOrEqual(deep + 8 + 100 + 100 + APART);
});

it("lifts nothing for something that has no height yet, when two boxes are in front of each other", () => {
  const { page } = layed(`Home: screen, 390 x 844
  First: 200 x 90
  Card: 200 x 90
    In: 60 high
`);
  const [first, card, inner] = ["Home.First", "Home.Card", "Home.Card.In"].map((path) =>
    numberOf(page, path),
  ) as [number, number, number];
  // No drawing gets here with such a circle, but it must not matter either.
  const both = [
    { front: first, back: inner, by: 40 },
    { front: inner, back: first, by: 40 },
  ];
  const turned = [{ at: card, degrees: 60, wide: 200 }];
  for (const askew of [[], turned]) {
    expect(heightsOf(page, new Set(), both, askew).foot[first]).toBe(STEP);
  }
});

it("stays the same object until something else is turned", () => {
  const laid = layed("Home: 400 x 300, turned 30 left\n  Go: 90 high\n\nHome.Go -> Home: closes\n");
  const before = heightsOn(laid);
  expect(heightsOn({ ...laid, tree: { ...laid.tree, boxes: [...laid.tree.boxes] } })).toBe(before);
  const less = heightsOn({ ...laid, tree: { ...laid.tree, arrows: [] } });
  expect(less).not.toBe(before);
  expect(less.tilted).toEqual(before.tilted);
});

/** Rows and boxes in boxes, many of them turned, in front of others, or over them. All of them have enough room. */
function anyPage(dice: Dice): string {
  const names: string[] = [];
  const box = (deep: number, path: string, name: string): string => {
    const [own, others] = [`${path}.${name}`, [...names]];
    names.push(own);
    const count = deep < 3 ? dice.below(4) : 0;
    // From behind, nobody sees what is on a box. So there, nothing can be in front of anything.
    const degrees = 1 + dice.below(count > 0 ? 35 : 170);
    const words = [
      count > 0 ? dice.pick(["", "row"]) : dice.pick(["40 x 20", 'button "Go"']),
      dice.next() < 0.4 ? `turned ${degrees} ${dice.pick(["left", "right"])}` : "",
      others.length > 0 && dice.next() < 0.1 ? `in front of ${dice.pick(others)}` : "",
      others.length > 0 && dice.next() < 0.1 ? `over ${dice.pick(others)}` : "",
    ].filter(Boolean);
    const kids = Array.from({ length: count }, (_, k) => box(deep + 1, own, `${name}${k}`));
    return `${"  ".repeat(deep)}${name}: ${words.join(", ")}\n${kids.join("")}`;
  };
  return `Home: screen, 900 x 900\n${["A", "B", "C"].map((name) => box(1, "Home", name)).join("")}`;
}
type Reach = readonly [low: number, high: number];
/** The turned boxes on which a box stands, by their numbers, from the nearest one on. */
function basesOf(laid: Laid, at: number): readonly number[] {
  const { tilted = [], on = [] } = heightsOn(laid);
  const all: number[] = [];
  for (let tag = on[at] ?? 0; tag > 0; tag = tilted[tag - 1]?.on ?? 0) {
    all.push(tag);
  }
  return all;
}
/** How high one end of a box really is, at one of its two sides: above the page, or on the turned box with this number. */
function heightAt(
  laid: Laid,
  { at }: Cell,
  side: 0 | 1,
  { isFace, base: last }: { readonly isFace: boolean; readonly base: number },
): number {
  const { foot, thick, tilted = [] } = heightsOn(laid);
  const { x, w } = laid.part;
  const numberIn = (all: readonly number[], k: number): number => all[k] ?? 0;
  let across = numberIn(x, at) + side * numberIn(w, at);
  let up = numberIn(foot, at) + (isFace ? numberIn(thick, at) : 0);
  for (const tag of basesOf(laid, at).filter((one) => one > last)) {
    const own = tilted[tag - 1] as (typeof tilted)[number];
    const base = numberIn(foot, own.at);
    const middle = numberIn(x, own.at) + numberIn(w, own.at) / 2;
    const tilt = { middle, foot: base, thick: 0, degrees: own.degrees };
    [across, up] = standing(tilt, 1, across, up - base);
  }
  return up;
}
/** How low the first one gets, and how high the others do. On the same turned box, only how they stand there counts. */
function between(laid: Laid, cell: Cell, others: readonly Cell[]): Reach {
  const other = basesOf(laid, others[0]?.at ?? 0);
  const base = basesOf(laid, cell.at).find((tag) => other.includes(tag)) ?? 0;
  const heightsIn = (all: readonly Cell[]): readonly number[] =>
    all.flatMap((one) =>
      ([0, 1] as const).flatMap((side) =>
        [false, true].map((isFace) => heightAt(laid, one, side, { isFace, base })),
      ),
    );
  return [Math.min(...heightsIn([cell])), Math.max(...heightsIn(others))];
}
/** A box with all that is in it, but without what lies over something in there. */
function insideOf({ cells }: Laid["page"], { at, end }: Cell): readonly Cell[] {
  const own = new Set([at]);
  return cells.slice(at, end).filter((cell) => {
    const isIn = cell.at === at || (own.has(cell.up) && !isLifted(cell));
    return isIn && own.add(cell.at);
  });
}
it("keeps all that is in front of a box or over it clear of that, on 500 pages with turned boxes", () => {
  const dice = new Dice(53);
  const count = { fronts: 0, over: 0, flat: 0 };
  for (let k = 0; k < 500; k++) {
    const { tree } = readText(anyPage(dice)) as { tree: Tree };
    const laid = layPage(tree, "Home", MEANS);
    const { page } = laid;
    const cellAt = (at: number): Cell => page.cells[at] as Cell;
    const fronts = frontsOn(tree, page);
    // Two can say of each other that they're in front, and then only one of them is right.
    for (const { front, back, by } of fronts.length === 1 ? fronts : []) {
      const own = basesOf(laid, front).filter(
        (tag) => heightsOn(laid).tilted?.[tag - 1]?.at !== front,
      );
      if (own.every((tag) => basesOf(laid, back).includes(tag))) {
        const [low, high] = between(laid, cellAt(front), insideOf(page, cellAt(back)));
        expect(low, `page ${k}`).toBeGreaterThanOrEqual(high + by - 1);
        count.fronts++;
      }
    }
    for (const cell of page.cells.filter((one) => isLifted(one))) {
      const [low, high] = between(laid, cell, [cellAt(cell.up)]);
      expect(low, `page ${k}`).toBeGreaterThan(high);
      count.over++;
    }
    // Nothing of a turned box is below what it lies on, whatever that is.
    for (const { at, on } of heightsOn(laid).tilted ?? []) {
      if (on === 0 && at > 0) {
        const [low, high] = between(laid, cellAt(at), [cellAt(cellAt(at).up)]);
        expect(low, `page ${k}`).toBeGreaterThanOrEqual(high - 1);
        count.flat++;
      }
    }
  }
  expect(Math.min(...Object.values(count))).toBeGreaterThan(20);
});

it("lets something on a turned box rise as well until it's clear of a box beside that", () => {
  const laid = layed(`Home: screen, 390 x 844
  Name: 300 x 60
    Go: button "Go"
  Card: 300 x 200, turned 30 left
    Tip: 60 x 40, in front of Home.Name
`);
  const [tip, name] = ["Home.Card.Tip", "Home.Name"].map((path) => {
    return laid.page.cells[numberOf(laid.page, path)] as Cell;
  }) as [Cell, Cell];
  // On there, it rises to the side, so a bit is lost of what it'd be away from that.
  const [low, high] = between(laid, tip, insideOf(laid.page, name));
  expect(low - high).toBeGreaterThan(APART / 2);
});

it("takes no longer for thousands of turned boxes, also when they stand in each other", () => {
  const many = Array.from({ length: 3000 }, (_, k) => `  B${k}: 40 x 20, turned 30 left\n`).join(
    "",
  );
  const started = performance.now();
  const { tilted = [], top } = heightsOn(layed(`Home: 400 x 300\n${many}`));
  expect(tilted).toHaveLength(3000);
  expect(top).toBe(STEP + 8 + 10 * 2);
  expect(performance.now() - started).toBeLessThan(4000);
});
