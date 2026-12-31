// What "behind" and "in front of" do from the side: in which order boxes stand on their page, and where whole pages are.
import { expect, it } from "vitest";
import lair from "../../drawings/lair";
import { MEANS } from "#board/fixture";
import { floorsOn } from "#board/in-front";
import { type Laid, layPage, numberOf, pathOf } from "#board/lay";
import { Dice } from "#board/robot";
import { heightsOn } from "#board/stands-out";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { APART, type Front, heightsOf, STEP } from "#engine/heights";
import { type Cell, isLifted } from "#engine/page";

const read = (text: string): Tree => {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
};
const lay = (tree: Tree, page = tree.boxes[0]?.name ?? ""): Laid => layPage(tree, page, MEANS);
/** Where a box begins, and how high everything in it is. */
function spanOf(laid: Laid, path: string): readonly [from: number, to: number] {
  const { foot, thick } = heightsOn(laid);
  const { at, end } = laid.page.cells[numberOf(laid.page, path)] as Cell;
  const faces = foot.map((from, k) => from + (thick[k] ?? 0)).slice(at, end);
  return [foot[at] ?? -1, Math.max(...faces)];
}
/** How far one of them is clear above everything in the other one. */
const clear = (laid: Laid, front: string, back: string): number =>
  spanOf(laid, front)[0] - spanOf(laid, back)[1];
const floors = (tree: Tree): Readonly<Record<string, number>> =>
  Object.fromEntries(floorsOn(tree, (page) => heightsOn(lay(tree, page)).top));

const PAGE = `Home: screen, 390 x 844
  Card: 120 high
    Save: button "Save"
  Other: 120 high
    Inner: 40 high
  Third: 120 high
`;
const withLine = (from: string, to: string): Tree => read(PAGE.replace(from, `${from}, ${to}`));

it("lets the dragon float between the boxes, and shows the map deep below its page", () => {
  const laid = lay(lair, "Lair");
  const [gold, ruby, dragon] = ["Lair.Hoard.Gold", "Lair.Hoard.Ruby", "Lair.Dragon"];
  expect(clear(laid, dragon ?? "", gold ?? "")).toBeGreaterThanOrEqual(APART);
  // Only the dragon says that it's behind this one, so this one rises.
  expect(clear(laid, ruby ?? "", dragon ?? "")).toBe(APART);
  // And the dragon is still clear above everything else that it lies over.
  expect(clear(laid, dragon ?? "", "Lair.Bar.Menu")).toBeGreaterThanOrEqual(APART);
  const { top } = heightsOn(lay(lair, "Map"));
  expect(floors(lair)).toEqual({ Map: -400 - top });
});

it("says the same with both words, and as far as somebody says", () => {
  const plain = lay(read(PAGE));
  expect(clear(plain, "Home.Other", "Home.Card")).toBeLessThan(0);
  const ways = [
    withLine("  Other: 120 high", "in front of Card"),
    withLine("  Card: 120 high", "behind Other"),
  ].map((tree) => lay(tree));
  for (const laid of ways) {
    // Above the button in there as well, and what is in the box goes along.
    expect(clear(laid, "Home.Other", "Home.Card")).toBe(APART);
    expect(heightsOn(laid).top).toBe(spanOf(laid, "Home.Other")[1]);
    expect(spanOf(laid, "Home.Other.Inner")[0]).toBe(spanOf(laid, "Home.Other")[0] + STEP);
    for (const same of ["Home.Card", "Home.Third"]) {
      expect(spanOf(laid, same)).toEqual(spanOf(plain, same));
    }
  }
  const far = lay(withLine("  Other: 120 high", "200 in front of Card, behind Third"));
  expect(clear(far, "Home.Other", "Home.Card")).toBe(200);
  expect(clear(far, "Home.Third", "Home.Other")).toBe(APART);
});

it("keeps what lies on top above whatever has risen", () => {
  const more = "  Ask: over Home, middle\n    Yes: button\n";
  const tree = read(
    `${PAGE.replace("  Other: 120 high", "  Other: 120 high, in front of Third")}${more}`,
  );
  const laid = lay(tree);
  expect(clear(laid, "Home.Ask", "Home.Other")).toBe(APART);
  expect(clear(laid, "Home.Ask", "Home.Card")).toBeGreaterThan(APART);
});

it("goes on when a page contradicts itself, and a dialog still stands above all of that", () => {
  // The reader refuses that. But it doesn't see that a page shows a part with this box in it.
  const contradicting = (tip: string, one: string, name: string): Laid =>
    lay(
      read(`Home: screen, 390 x 844
  Tip: 40 high${tip}
  One: same as Row${one}
  Ask: over Home, middle
  Foot: 40 high
Row: 390 x 72
  Name: 40 high${name}
`),
    );
  const plain = contradicting("", "", "");
  // The first one can't be above a box that has to be above it. So it stays where it was.
  const one = contradicting(", in front of Row.Name", ", in front of Tip", "");
  expect(spanOf(one, "Home.Tip")).toEqual(spanOf(plain, "Home.Tip"));
  expect(clear(one, "Home.One", "Home.Tip")).toBe(APART);
  // And here it's only above the other one itself.
  const two = contradicting(", in front of One", "", ", in front of Home.Tip");
  expect(spanOf(two, "Home.Tip")[0]).toBe(STEP + 8 + APART);
  expect(clear(two, "Home.One.Name", "Home.Tip")).toBe(APART);
  for (const laid of [one, two]) {
    expect(clear(laid, "Home.Ask", "Home.One")).toBe(APART);
    expect(heightsOn(laid).top).toBe(spanOf(laid, "Home.Ask")[1]);
  }
});

it("means the box in the same part, when a page shows that twice", () => {
  const tree = read(`Home: screen, 390 x 844
  One: same as Row
  Two: same as Line, in front of One
  Tip: 40 high, in front of Two
Row: 390 x 144
  Name: 40 high
  Face: 40 high, in front of Name, behind Foot
  Foot: 40 high
Line: same as Row
`);
  const laid = lay(tree);
  // The second one is the same as a part that is the same as the first one.
  for (const row of ["Home.One", "Home.Two"]) {
    expect(clear(laid, `${row}.Face`, `${row}.Name`), row).toBe(APART);
    expect(clear(laid, `${row}.Foot`, `${row}.Face`), row).toBe(APART);
  }
  expect(clear(laid, "Home.Two", "Home.One")).toBe(APART);
  expect(clear(laid, "Home.Tip", "Home.Two")).toBe(APART);
  // The part itself is a page of its own here.
  const own = lay(tree, "Row");
  expect(clear(own, "Row.Face", "Row.Name")).toBe(APART);
});

it("means what a page shows of a part, by the address in that part", () => {
  const tree = read(`Home: screen, 390 x 844
  Top: same as Bar
  Tip: 40 high, in front of Bar.More
  Hint: 40 high, in front of Bar
Bar: 390 x 200
  More: 40 high
    Go: button "Go"
  Row: same as Row
Row: 390 x 72
  Name: 40 high, in front of Bar
`);
  const laid = lay(tree);
  expect(clear(laid, "Home.Tip", "Home.Top.More")).toBe(APART);
  expect(clear(laid, "Home.Hint", "Home.Top")).toBe(APART);
  // This one is in that bar, so it can't be in front of it.
  expect(spanOf(laid, "Home.Top.Row.Name")[0]).toBe(spanOf(laid, "Home.Top.Row")[0] + STEP);
});

it("stays the same object as long as nobody says anything else", () => {
  const tree = withLine("  Other: 120 high", "in front of Card");
  const laid = lay(tree);
  const before = heightsOn(laid);
  expect(heightsOn({ ...laid, tree: { ...tree } })).toBe(before);
  // Now an arrow begins at a box, so that stands out more.
  const arrows = [{ from: "Home.Third", to: "Home.Card", does: "" }];
  const now = heightsOn({ ...laid, tree: { ...tree, arrows } });
  expect(now).not.toBe(before);
  const [card, other] = ["Home.Card", "Home.Other"].map((path) => numberOf(laid.page, path));
  expect([now.foot[card ?? 0], now.foot[other ?? 0]]).toEqual([
    before.foot[card ?? 0],
    before.foot[other ?? 0],
  ]);
});

const SCREENS = (...says: readonly string[]): Tree =>
  read(says.map((one, k) => `P${k}: screen, 390 x 844${one && `, ${one}`}\n`).join(""));
it("lets a page float above another one, and lie below the board behind it", () => {
  // Each page is as high as its own slab.
  const TOP = 8;
  expect(floors(SCREENS("", "in front of P0", "behind P0", ""))).toEqual({
    P1: TOP + APART,
    P2: -APART - TOP,
  });
  expect(floors(SCREENS("", "400 behind P0", "100 behind P1", "20 in front of P1"))).toEqual({
    P1: -400 - TOP,
    P2: -400 - TOP - 100 - TOP,
    P3: -400 + 20,
  });
  // One between two others that lie on the board: whatever is in front of it rises.
  expect(floors(SCREENS("", "", "in front of P0, behind P1"))).toEqual({
    P2: TOP + APART,
    P1: (TOP + APART) * 2,
  });
  // With a number for one side, that one counts exactly.
  expect(floors(SCREENS("", "1000 behind P0", "in front of P1, 400 behind P0"))).toEqual({
    P1: -1000 - TOP,
    P2: -400 - TOP,
  });
  // A box in there means its page.
  const tree = read(`${PAGE}Next: screen, 390 x 844, in front of Home.Third\n`);
  expect(floors(tree)).toEqual({ Next: heightsOn(lay(tree)).top + APART });
  expect(floors(read(PAGE))).toEqual({});
});

/** Whether the first of two waits for the second one, over however many others. */
function reaches(next: ReadonlyMap<string, readonly string[]>, from: string, to: string): boolean {
  const all = new Set([from]);
  for (const one of all) {
    (next.get(one) ?? []).forEach((other) => all.add(other));
  }
  return from === to ? (next.get(from) ?? []).some((one) => reaches(next, one, to)) : all.has(to);
}
/** A page with boxes in boxes, and some that lie over others. */
function anyPage(dice: Dice): { readonly laid: Laid; readonly fronts: readonly Front[] } {
  const lines: string[] = [];
  const names: string[] = [];
  const add = (deep: number): void => {
    const name = `B${names.length}`;
    const over = deep > 1 && dice.below(5) === 0 ? `, over ${dice.pick(["P", ...names])}` : "";
    names.push(name);
    lines.push(
      `${"  ".repeat(deep)}${name}: ${dice.pick(["40 high", "row", 'button "Go"'])}${over}`,
    );
    const isButton = lines.at(-1)?.includes("button") === true;
    for (let k = isButton || deep > 3 ? 0 : dice.below(4); k > 0; k--) {
      add(deep + 1);
    }
  };
  for (let k = 0; k < 4; k++) {
    add(1);
  }
  const { tree } = readText(`P: screen, 390 x 844\n${lines.join("\n")}\n`);
  const laid = lay(tree);
  const { cells } = laid.page;
  const isIn = (one: Cell, outer: Cell): boolean => one.at >= outer.at && one.at < outer.end;
  const fronts = Array.from({ length: 1 + dice.below(8) }, () => {
    const [front, back] = [dice.pick(cells), dice.pick(cells)];
    return isIn(front, back) || isIn(back, front)
      ? []
      : [{ front: front.at, back: back.at, by: 1 + dice.below(60) }];
  }).flat();
  return { laid, fronts };
}
it("does all that somebody says, unless it contradicts itself, and moves nothing else", () => {
  const dice = new Dice(41);
  const count = { kept: 0, circles: 0, over: 0, still: 0 };
  for (let round = 0; round < 400; round++) {
    const { laid, fronts } = anyPage(dice);
    const { cells } = laid.page;
    const [before, { foot, thick }] = [
      heightsOf(laid.page),
      heightsOf(laid.page, new Set(), fronts),
    ];
    const lifted = (cell: Cell): boolean => isLifted(cell);
    /** All boxes in one, but for what lies over something in there. */
    const inside = (outer: number): readonly Cell[] => {
      const found = [cells[outer] as Cell];
      for (const one of found) {
        found.push(...cells.filter((cell) => cell.up === one.at && !lifted(cell)));
      }
      return found;
    };
    const highest = (some: readonly Cell[]): number =>
      Math.max(0, ...some.map(({ at }) => (foot[at] ?? 0) + (thick[at] ?? 0)));
    // What each box needs: the one around it, and everything in those that it's in front of.
    const next = new Map<string, readonly string[]>();
    for (const { at, up } of cells) {
      const own = fronts.filter(({ front }) => front === at);
      const needs = own.flatMap(({ back }) => inside(back).map((one) => `${one.at}`));
      next.set(`${at}`, [...(up >= 0 ? [`${up}`] : []), ...needs]);
    }
    const isCircle = cells.some(({ at }) => reaches(next, `${at}`, `${at}`));
    count.circles += Number(isCircle);
    for (const cell of cells) {
      const { at, up } = cell;
      const from = foot[at] ?? 0;
      const where = `${pathOf(laid.page, at)} in round ${round}`;
      expect(from, where).toBeGreaterThanOrEqual((foot[up] ?? 0) + (thick[up] ?? 0));
      if (isCircle) {
        continue;
      }
      for (const { back, by } of fronts.filter(({ front }) => front === at)) {
        expect(from, where).toBeGreaterThanOrEqual(highest(inside(back)) + by);
        count.kept++;
      }
      if (lifted(cell)) {
        // Whatever has to be in front of it itself isn't below it.
        const others = inside(up).filter((one) => !reaches(next, `${one.at}`, `${at}`));
        const isAlone = cells.filter((one) => lifted(one) && one !== cell).length === 0;
        count.over += Number(isAlone);
        expect(!isAlone || from >= highest(others) + APART, where).toBe(true);
      }
      const isMoved = fronts.some(
        ({ front }) => reaches(next, `${at}`, `${front}`) || front === at,
      );
      if (!isMoved && !cells.some(lifted)) {
        expect(from, where).toBe(before.foot[at]);
        count.still++;
      }
    }
  }
  expect(Math.min(...Object.values(count))).toBeGreaterThan(20);
});

it("takes no longer for thousands of them, also in a circle, and never goes on for good", () => {
  const { page } = lay(
    read(`P: screen\n${Array.from({ length: 1900 }, (_, k) => `  B${k}: 40 high\n`).join("")}`),
  );
  const count = page.cells.length;
  const pair = (front: number, back: number): Front => ({ front, back, by: 1 });
  const all = Array.from({ length: count - 1 }, (_, k) => k + 1);
  const kinds: Readonly<Record<string, readonly Front[]>> = {
    "each in front of the next one": all.slice(1).map((k) => pair(k - 1, k)),
    "each in front of the one before": all.slice(1).map((k) => pair(k, k - 1)),
    "all in front of one": all.slice(1).map((k) => pair(k, 1)),
    "one in front of all": all.slice(1).map((k) => pair(1, k)),
    "in a circle": [...all.slice(1).map((k) => pair(k, k - 1)), pair(1, count - 1)],
    "thousands of circles": all.slice(1).flatMap((k) => [pair(k, k - 1), pair(k - 1, k)]),
  };
  for (const [name, fronts] of Object.entries(kinds)) {
    const began = performance.now();
    const { foot } = heightsOf(page, new Set(), fronts);
    expect(performance.now() - began, name).toBeLessThan(400);
    expect(foot, name).toHaveLength(count);
    expect(
      foot.every((one) => Number.isInteger(one) && one >= 0 && one < 4096),
      name,
    ).toBe(true);
    expect(heightsOf(page, new Set(), fronts).foot, name).toEqual(foot);
  }
  const pages = Array.from({ length: 3000 }, (_, k) => ({
    name: `P${k}`,
    near: [{ side: "in front of" as const, to: `P${(k + 1) % 3000}` }],
  }));
  const began = performance.now();
  const found = floorsOn({ boxes: pages, arrows: [] }, () => 8);
  expect(performance.now() - began).toBeLessThan(400);
  // Nothing is further away than a board shows.
  expect(Math.max(...found.values())).toBe(12_000);
});
