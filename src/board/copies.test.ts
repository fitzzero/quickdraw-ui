// How many more one sees of a box that can be there any number of times, and where.
import { expect, it } from "vitest";
import { type Copy, copiesOn, stepOf } from "#board/copies";
import { pageOf } from "#board/fixture";
import { layPage, numberOf, rectOf } from "#board/lay";
import { end } from "#board/rect";

/** So many are behind each box, by its name. A pile has none. */
function countsOn(text: string, over?: string): Readonly<Record<string, number>> {
  const { tree, means } = pageOf(text);
  const { page, part } = layPage(tree, page0(text), { ...means, over });
  const copies = copiesOn(part);
  const many = page.cells.filter(({ at, box }) => box.many && part.isThere[at]);
  return Object.fromEntries(
    many.map(({ at, box }) => [box.name, copies.filter((one) => one.at === at).length]),
  );
}
const page0 = (text: string): string => text.split(":")[0] ?? "";
const page = (...lines: readonly string[]): string =>
  `Page: screen, 390 x 400\n${lines.join("\n")}`;

it("shows two more where the box around it has room for them", () => {
  // From 12 to 388, with 10 between two of them.
  expect(countsOn(page("  Row: 118 high, many"))).toEqual({ Row: 2 });
  expect(countsOn(page("  Row: 119 high, many"))).toEqual({ Row: 1 });
  expect(countsOn(page("  Row: 183 high, many"))).toEqual({ Row: 1 });
  expect(countsOn(page("  Row: 184 high, many"))).toEqual({ Row: 0 });
});
it("goes the way in which its neighbors follow, as far apart as they are", () => {
  const { page: list, part } = pageOf(page("  Bar: row, 80 high", "    Card: 60 wide, many"));
  const at = numberOf(list, "Page.Bar.Card");
  expect(copiesOn(part).map(({ nth }) => nth)).toEqual([1, 2]);
  expect(stepOf(part, at)).toEqual([70, 0]);
  const column = pageOf(page("  Row: 60 high, many", "  Foot: 40 high, bottom"));
  expect(stepOf(column.part, 1)).toEqual([0, 70]);
  // Up to the box at the other end there is room, and no further.
  expect(copiesOn(column.part)).toHaveLength(2);
  expect(countsOn(page("  Row: 90 high, many", "  Foot: 60 high, bottom"))).toEqual({ Row: 2 });
  expect(countsOn(page("  Row: 100 high, many", "  Foot: 60 high, bottom"))).toEqual({ Row: 1 });
});
it("is a pile between two boxes, and in a box that is only as high as what is in it", () => {
  expect(countsOn(page("  Row: 40 high, many", "  Next: 40 high"))).toEqual({ Row: 0 });
  expect(countsOn(page("  List", "    Row: 40 high, many"))).toEqual({ Row: 0 });
  // Its last neighbor has the room behind it.
  expect(countsOn(page("  One: 40 high, many", "  Two: 40 high, many"))).toEqual({
    ...{ One: 0, Two: 2 },
  });
});
it("sees past the end of a column that nobody drew", () => {
  const lines = ["  Column", "    One: 40 high", "    Row: 40 high, many"];
  expect(countsOn(page(...lines))).toEqual({ Row: 2 });
  expect(countsOn(page(...lines, "  Foot: 40 high"))).toEqual({ Row: 0 });
});
it("shows the beginning of the next one in a box that scrolls", () => {
  const list = (high: number): string =>
    page(`  List: ${high} high, scrolls`, "    Row: 100 high, many");
  // It begins at 14 + 110, and one sees less than twelve pixels of it.
  expect(countsOn(list(134))).toEqual({ Row: 0 });
  expect(countsOn(list(140))).toEqual({ Row: 1 });
  expect(countsOn(list(250))).toEqual({ Row: 2 });
});
it("is a pile for what lies on top, and shows nothing behind what isn't there", () => {
  const top = page(
    "  Note: 40 high, over Page, bottom, many",
    "  Row: only in empty, many",
    "  One",
  );
  expect(countsOn(top)).toEqual({});
  expect(countsOn(top, "Page.Note")).toEqual({ Note: 0 });
  // Whatever lies on top is in nobody's way.
  const both = page("  Row: 40 high, many", "  Ask: 100 high, over Page, middle");
  expect(countsOn(both, "Page.Ask")).toEqual({ Row: 2 });
});
it("has places of its own for each of them, behind all places of the page", () => {
  const { page: list, part } = pageOf(`Page: screen, 390 x 844
  Head: 40 high, scrolls
    A: 60 high
  Row: 100 high, many
    Inner: 50 high, scrolls
      B: 60 high
  Foot: row, 80 high, scrolls, bottom
    Card: 60 wide, many`);
  expect(list.scrollers.map((at) => list.cells[at]?.box.name)).toEqual(["Head", "Inner", "Foot"]);
  const [row, foot] = ["Page.Row", "Page.Foot.Card"].map((path) => numberOf(list, path));
  const of = (at = 0): Partial<Copy> => ({ at, places: 1, place: 3 });
  expect(copiesOn(part)).toEqual([
    // The page has four. In a row, there is something that scrolls, and that has a place, too.
    { at: row, nth: 1, place: 0, places: 3, own: 4 },
    { at: row, nth: 2, place: 0, places: 3, own: 7 },
    { ...of(foot), nth: 1, own: 10 },
    { ...of(foot), nth: 2, own: 11 },
  ]);
});
it("makes no page longer", () => {
  const { part } = pageOf(page("  Row: 300 high, many"));
  expect(end(rectOf(part, 0), 1)).toBe(400);
});
