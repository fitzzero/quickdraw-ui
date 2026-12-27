import { expect, it } from "vitest";
import { MEANS } from "#board/fixture";
import { type Laid, layPage, numberOf } from "#board/lay";
import { heightsOn } from "#board/stands-out";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { STEP } from "#engine/heights";

const TEXT = `Chats: screen, 390 x 844
  Head: 64 high, row
    Name: title "Chats"
    Plus: same as Round
  List: rest
    First: same as Row
    Second: same as Row
Row: 390 x 72, row
  Face: picture, 40 x 40
  Open: button "Open"
  More: 40 x 40
Round: 40 x 40
Settings: screen, 390 x 844
  Back: 90 high

Chats -> Settings
Chats.Head -> Settings
Row.More -> Settings
`;
const read = (text: string): Tree => {
  const { tree, notes = [] } = readText(text) as { tree: Tree; notes?: readonly unknown[] };
  expect(notes).toEqual([]);
  return tree;
};
const standing = (laid: Laid, path: string): readonly [number, number] => {
  const { foot, thick } = heightsOn(laid);
  const at = numberOf(laid.page, path);
  return [foot[at] ?? -1, thick[at] ?? -1];
};

it("lets a box stand out when an arrow begins at it, but no whole page", () => {
  const chats = layPage(read(TEXT), "Chats", MEANS);
  expect(standing(chats, "Chats")).toEqual([0, 8]);
  expect(standing(chats, "Chats.Head")).toEqual([8, 14]);
  expect(standing(chats, "Chats.List")).toEqual([STEP, 8]);
});

it("counts an arrow from a part wherever that is used", () => {
  const chats = layPage(read(TEXT), "Chats", MEANS);
  for (const name of ["First", "Second"]) {
    expect(standing(chats, `Chats.List.${name}`)).toEqual([STEP * 2, 8]);
    expect(standing(chats, `Chats.List.${name}.More`)).toEqual([STEP * 2 + 8, 14]);
  }
  // Now it begins at the whole part, and then at only one of those that repeat it.
  const all = layPage(read(TEXT.replace("Row.More ->", "Row ->")), "Chats", MEANS);
  expect(standing(all, "Chats.List.First")).toEqual([STEP + 8, 14]);
  expect(standing(all, "Chats.List.Second")).toEqual([STEP + 8, 14]);
  expect(standing(all, "Chats.List.First.More")).toEqual([STEP * 2 + 14, 8]);
  const one = layPage(read(TEXT.replace("Row.More ->", "Chats.List.Second ->")), "Chats", MEANS);
  expect(standing(one, "Chats.List.First")).toEqual([STEP * 2, 8]);
  expect(standing(one, "Chats.List.Second")).toEqual([STEP + 8, 14]);
});

it("stays the same object until something on the page stands out or doesn't any more", () => {
  const tree = read(TEXT);
  const chats = layPage(tree, "Chats", MEANS);
  const before = heightsOn(chats);
  const other = {
    ...tree,
    arrows: [...tree.arrows, { from: "Settings.Back", to: "Chats", does: "" }],
  };
  expect(heightsOn({ ...chats, tree: other })).toBe(before);
  const less = { ...tree, arrows: [] };
  const now = heightsOn({ ...chats, tree: less });
  expect(now).not.toBe(before);
  expect(now.foot[numberOf(chats.page, "Chats.Head")]).toBe(STEP);
});
