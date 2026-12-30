// On a board, all rows of a table have the same columns, as in the page that runs. So whoever changes how wide a box in there is
// changes its column. That stands in the head, whichever row they have in their hand.
import { expect, it } from "vitest";
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";
import { change } from "#bones/change";
import { writeText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { aboutBox, saysBy } from "#board/about";
import { changesFor, type Want } from "#board/adjust";
import { sizesFor } from "#board/as-large";
import { columnOf, edgesOf } from "#board/columns";
import { drop } from "#board/drop";
import { layFirst, MEANS, pageOf } from "#board/fixture";
import { land } from "#board/land";
import { type Laid, layPage, numberOf, pathOf, rectOf } from "#board/lay";
import { gripsOf, resize } from "#board/resize";
import { whyIn } from "#board/why";
import type { Cell } from "#engine/page";
import { randomTable } from "../../demo/same/random";

const BOATS = `Page: screen, 390 x 844
  Boats: table
    Head: row
      "Boat": text
      "Length": text, right
      "Here": text, 60 wide
    Boat: row, many
      Name: text "Nordlys"
      Meters: text "12.4 m", right
      Days: 8 high
    Other: row
      Name: text "Marlene"
      Meters: text "9 m", right
      Flag: picture, 20 x 20
`;
const at = (laid: Laid, path: string): number => numberOf(laid.page, path);
const wideOf = (laid: Laid, path: string): number => rectOf(laid.part, at(laid, path)).wide;
/** The page after somebody has pulled a box so wide, or its column. */
const pulled = (laid: Laid, path: string, wide: number, slack = 10): Laid => {
  const rect = { ...edgesOf(laid, at(laid, path)), wide };
  return resize(laid, path, { rect, ways: [0], slack })?.after ?? laid;
};
/** The lines that aren't the same any more. */
function news(before: Tree, after: Tree): readonly string[] {
  const was = writeText(before).split("\n");
  return writeText(after)
    .split("\n")
    .filter((line) => !was.includes(line))
    .map((line) => line.trim());
}
const after = (laid: Laid, changes: readonly Change[]): Laid => {
  const { tree, wrong } = change(laid.tree, changes);
  expect(wrong).toEqual([]);
  return layFirst(tree);
};
const wants = (laid: Laid, path: string, want: Want): Laid =>
  after(laid, changesFor(laid, path, want));

it("makes the whole column wider, whichever row somebody has in their hand", () => {
  const laid = pageOf(BOATS);
  for (const path of ["Head.Boat", "Boat.Name", "Other.Name"]) {
    const next = pulled(laid, `Page.Boats.${path}`, 121);
    expect(news(laid.tree, next.tree), path).toEqual(['"Boat": text, 120 wide']);
    const all = ["Head.Boat", "Boat.Name", "Other.Name"].map((one) =>
      wideOf(next, `Page.Boats.${one}`),
    );
    expect(all, path).toEqual([120, 120, 120]);
  }
  // Those at the right go along with the edge of their column, and stay as wide as their words.
  const next = pulled(laid, "Page.Boats.Boat.Meters", 100);
  expect(news(laid.tree, next.tree)).toEqual(['"Length": text, 100 wide, right']);
  const ends = ["Head.Length", "Boat.Meters", "Other.Meters"].map((path) => {
    const { x, wide } = rectOf(next.part, at(next, `Page.Boats.${path}`));
    return x + wide;
  });
  expect(new Set(ends.map(Math.round)).size).toBe(1);
  expect(wideOf(next, "Page.Boats.Other.Meters")).toBeLessThan(40);
});

it("takes all the room that is left at the end of it, and gives it back", () => {
  const laid = pageOf(BOATS);
  const all = columnOf(laid, laid.page.cells[at(laid, "Page.Boats.Boat.Name")] as never)?.room;
  const rest = pulled(laid, "Page.Boats.Boat.Name", (all ?? 0) - 4);
  expect(news(laid.tree, rest.tree)).toEqual(['"Boat": text, rest']);
  expect(wideOf(rest, "Page.Boats.Other.Name")).toBeCloseTo(all ?? 0, 1);
  const back = pulled(rest, "Page.Boats.Other.Name", 90);
  expect(news(rest.tree, back.tree)).toEqual(['"Boat": text, 92 wide']);
  // What stands at the right can't take it. That word would say that it fills all of it.
  const right = pulled(laid, "Page.Boats.Head.Length", 400);
  expect(news(laid.tree, right.tree)).toEqual(['"Length": text, 400 wide, right']);
});

it("leaves alone what has a width of its own, and only that one gets wider", () => {
  const laid = pageOf(BOATS);
  const next = pulled(laid, "Page.Boats.Other.Flag", 40);
  expect(news(laid.tree, next.tree)).toEqual(["Flag: picture, 40 x 20"]);
  expect(aboutBox(laid, "Page.Boats.Other.Flag")?.sizes[0]).toEqual({
    ...{ now: 20, by: "number", could: ["number", "column"] },
  });
  const back = wants(laid, "Page.Boats.Other.Flag", { do: "size", way: 0, to: "column" });
  expect(news(laid.tree, back.tree)).toEqual(["Flag: picture, 20 high"]);
  expect(wideOf(back, "Page.Boats.Other.Flag")).toBe(60);
});

it("asks the first row that says something where there is no head, or the one in the hand", () => {
  const plain = pageOf(`Page: screen, 390 x 844
  Runs: table
    One: row, many
      Name: text "Ada"
      Best: text "1,204 m"
    All: row
      Who: text "In all"
      Sum: text "1,213 m", 80 wide
`);
  const own = pulled(plain, "Page.Runs.All.Who", 120);
  expect(news(plain.tree, own.tree)).toEqual(['Who: text "In all", 120 wide']);
  expect(wideOf(own, "Page.Runs.One.Name")).toBe(120);
  // Somebody has said it already, and only a bit further down.
  const said = pulled(plain, "Page.Runs.One.Best", 120);
  expect(news(plain.tree, said.tree)).toEqual(['Sum: text "1,213 m", 120 wide']);
  expect(wideOf(said, "Page.Runs.One.Best")).toBe(120);
});

it("knows which edge moves: a column behind the one that takes the rest gets wider to the left", () => {
  const laid = pageOf(BOATS.replace('"Boat": text', '"Boat": text, rest'));
  const grip = (path: string): unknown =>
    gripsOf(laid, path).flatMap(({ way, isEnd, share }) =>
      way === 0 ? [{ isEnd, share: Math.round(share * 100) / 100 }] : [],
    )[0];
  expect(grip("Page.Boats.Boat.Name")).toEqual({ isEnd: true, share: 1 });
  expect(grip("Page.Boats.Boat.Meters")).toEqual({ isEnd: false, share: 1 });
  expect(grip("Page.Boats.Other.Meters")).toEqual({ isEnd: false, share: 1 });
  // A row is as wide as its table. So one only pulls its lower edge.
  expect(gripsOf(laid, "Page.Boats.Other").map(({ way }) => way)).toEqual([1]);
  expect(
    resize(laid, "Page.Boats.Other", {
      ...{ rect: { x: 0, y: 0, wide: 100, high: 80 }, ways: [0, 1], slack: 4 },
    })?.changes,
  ).toEqual([{ do: "set", box: "Page.Boats.Other", facts: { high: 80 } }]);
});

it("gets as wide as another column, and says so", () => {
  const laid = pageOf(BOATS);
  const likes = sizesFor(laid, "Page.Boats.Boat.Name", 0).map(({ at: wide, says }) => [wide, says]);
  expect(likes).toContainEqual([60, "as Days"]);
  expect(likes).toContainEqual([Math.round(wideOf(laid, "Page.Boats.Head.Length")), "as 12.4 m"]);
});

it("has a table in the editor for whatever holds others, and says there what makes a column so wide", () => {
  const laid = pageOf(BOATS);
  const about = (one: Laid, path: string): ReturnType<typeof aboutBox> => aboutBox(one, path);
  expect(about(laid, "Page")).toMatchObject({ order: "column", orders: ["row", "column"] });
  expect(about(laid, "Page.Boats")).toMatchObject({ order: "table" });
  expect(about(laid, "Page.Boats.Head")?.orders).toEqual(["row", "column", "table"]);
  expect(about(laid, "Page.Boats.Boat.Days")?.order).toBe("column");
  expect(about(laid, "Page.Boats.Boat.Name")).toMatchObject({ order: undefined, orders: [] });
  // In a column, the rows go on their own again. And back in a table, they line up.
  const column = wants(laid, "Page.Boats", { do: "order", to: "column" });
  expect(news(laid.tree, column.tree)).toEqual(["Boats"]);
  expect(wideOf(column, "Page.Boats.Head.Boat")).toBeLessThan(
    wideOf(column, "Page.Boats.Boat.Name"),
  );
  expect(writeText(wants(column, "Page.Boats", { do: "order", to: "table" }).tree)).toBe(BOATS);
  const row = wants(laid, "Page.Boats", { do: "order", to: "row" });
  expect(news(laid.tree, row.tree)).toContain("Boats: row");
  // All boxes of a column say the same about how wide it is.
  const says = (one: Laid, path: string): string => {
    const { now, by } = about(one, `Page.Boats.${path}`)?.sizes[0] ?? { now: 0, by: "number" };
    return `${now} ${saysBy(by)}`.trim();
  };
  const length = Math.round(wideOf(laid, "Page.Boats.Head.Length"));
  expect(["Head.Length", "Boat.Meters", "Other.Meters"].map((path) => says(laid, path))).toEqual(
    Array.from({ length: 3 }, () => `${length} as its rows`),
  );
  expect(["Head.Here", "Boat.Days"].map((path) => says(laid, path))).toEqual(["60", "60"]);
  expect(says(laid, "Boat")).toMatch(/ fills$/);
  const rest = wants(laid, "Page.Boats.Boat.Name", { do: "size", way: 0, to: "rest" });
  expect(says(rest, "Other.Name")).toMatch(/ takes the rest$/);
  const typed = wants(laid, "Page.Boats.Other.Name", { do: "size", way: 0, to: 131 });
  expect(news(laid.tree, typed.tree)).toEqual(['"Boat": text, 131 wide']);
  expect(says(typed, "Boat.Name")).toBe("131");
  // Only the head says who takes the rest, so elsewhere there is nothing to switch.
  const rests = (path: string): unknown =>
    about(laid, `Page.Boats.${path}`)?.flags.find(({ flag }) => flag === "rest");
  expect(rests("Head.Boat")).toMatchObject({ isOn: false, isOff: false });
  expect(rests("Boat.Name")).toMatchObject({ isOn: false, isOff: true });
});

it("draws the same lines below every row, because they are about the columns", () => {
  const laid = pageOf(BOATS.replace('"Boat": text', '"Boat": text, rest'));
  const lines = (path: string): unknown =>
    whyIn(laid, path)?.ones.map(({ from, to, by }) => [Math.round(from), Math.round(to), by]);
  const head = lines("Page.Boats.Head");
  expect(head).toHaveLength(3);
  expect((head as readonly (readonly unknown[])[]).map(([, , by]) => by)).toEqual([
    ...["rest", "rows", "number"],
  ]);
  expect(lines("Page.Boats.Boat")).toEqual(head);
});

it("makes the box in the head wider that one sees, and not one in another state", () => {
  const { tree } = pageOf(
    BOATS.replace(
      '      "Boat": text\n',
      '      Short: text "Boat", only in short\n      Long: text "Boat", rest, only in long\n',
    ),
  );
  const laid = layPage(tree, "Page", {
    ...MEANS,
    states: new Map([["Page.Boats.Head", { is: "long" }]]),
  });
  const cell = laid.page.cells[at(laid, "Page.Boats.Boat.Name")] as Cell;
  expect(columnOf(laid, cell)).toMatchObject({
    says: "rest",
    teller: { path: "Page.Boats.Head.Long" },
  });
});

it("puts nothing beside a row, and lets a box keep its side when it gets another place in its row", () => {
  const laid = pageOf(BOATS);
  const row = rectOf(laid.part, at(laid, "Page.Boats.Boat"));
  // A new box over the end of a row is one more in it. It has a width, and no place in the free room.
  const from = [row.x + row.wide - 70, row.y + 4] as const;
  const [best] = land(laid, { from, to: [from[0] + 60, row.y + row.high - 4], slack: 6 });
  expect(best?.box).toBe("Page.Boats.Boat.Box");
  expect(news(laid.tree, best?.after.tree as Tree)).toEqual([
    expect.stringMatching(/^Box: \d+ wide$/),
  ]);
  // The length goes to the end of the head.
  const own = rectOf(laid.part, at(laid, "Page.Boats.Head.Length"));
  const last = rectOf(laid.part, at(laid, "Page.Boats.Head.Here"));
  const hand = [last.x + last.wide - 4, own.y + own.high / 2] as const;
  const rect = { ...own, x: hand[0] - own.wide / 2 };
  const got = drop(laid, { box: "Page.Boats.Head.Length", at: hand, rect, slack: 6 });
  const names = entryAt(got?.after.tree as Tree, "Page.Boats.Head")?.box.inside?.map(
    ({ name }) => name,
  );
  expect(names).toEqual(["Boat", "Here", "Length"]);
  expect(writeText(got?.after.tree as Tree)).toContain('"Length": text, right');
});

it("changes one box and nothing else, in any table, and all of the column is as wide then", () => {
  let count = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const laid = layFirst(randomTable(seed));
    for (const cell of laid.page.cells.filter((one) => laid.part.isThere[one.at] && one.column)) {
      const path = pathOf(laid.page, cell.at);
      const column = entryAt(laid.tree, path) && columnOf(laid, cell);
      if (!column) {
        continue;
      }
      const rect = { ...column.rect, wide: column.rect.wide + 40 };
      const got = resize(laid, path, { rect, ways: [0], slack: 0, exact: [0] });
      const boxes = new Set(got?.changes.map((one) => "box" in one && one.box));
      expect(boxes.size, `${seed} ${path}`).toBeLessThan(2);
      expect(got?.rect, `${seed} ${path}`).toEqual(
        edgesOf(got?.after as Laid, at(got?.after as Laid, path)),
      );
      const wide = got?.rect.wide ?? 0;
      if (column.room !== undefined && rect.wide > column.room) {
        // It takes what is left, but never less than its longest word needs.
        expect(wide, `${seed} ${path}`).toBeGreaterThan(column.room - 1);
      } else {
        expect(wide, `${seed} ${path}`).toBe(Math.round(rect.wide));
      }
      count += 1;
    }
  }
  expect(count).toBeGreaterThan(700);
});
