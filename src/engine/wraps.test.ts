import { expect, it } from "vitest";
import { button, drawing, each, row, screen, text } from "#draw/index";
import { BARE, layPage } from "#engine/fixture";
import type { Part } from "#engine/given";
import { type Cell, prepare } from "#engine/page";
import { isFlatList } from "#engine/wraps";
import { bones } from "#skin/bones";
import type { Skin } from "#skin/skin";

const roomy = { pad: 5, gap: 10 };
const ROOMY: Skin = { ...BARE, kinds: { screen: roomy, row: roomy } };

it("excludes lifted and standing many overlays from isFlatList while flattening in-flow lists", () => {
  const tree = drawing({
    Home: screen.row.wraps({
      All: button("All"),
      Tag: button.many,
      Deck: row.wraps({
        Chip: button.many,
        DeckToast: row.many.over("Deck").at("bottom")({ DeckNote: text("Done") }),
      }),
      Toast: row.many.over("Home").at("bottom")({ Note: text("Saved") }),
      Menu: row.many.over("Home").below("All")({ Pick: button("One") }),
    }),
  });
  const page = prepare(tree, "Home", bones);
  const cellOf = (name: string): Cell => page.cells.find(({ box }) => box.name === name) as Cell;
  const aroundOf = (cell: Cell): Cell | undefined => page.cells[cell.up];

  expect(isFlatList(cellOf("Tag"), aroundOf(cellOf("Tag")))).toBe(true);
  expect(isFlatList(cellOf("Chip"), aroundOf(cellOf("Chip")))).toBe(true);
  expect(isFlatList(cellOf("Toast"), aroundOf(cellOf("Toast")))).toBe(false);
  expect(isFlatList(cellOf("DeckToast"), aroundOf(cellOf("DeckToast")))).toBe(false);
  expect(isFlatList(cellOf("Menu"), aroundOf(cellOf("Menu")))).toBe(false);
});

it("lays lifted many overlays at the bottom of a wrapping screen while flattening in-flow tags on top", () => {
  const tree = drawing({
    Home: screen.row.wraps({
      All: button("All"),
      Tag: button.many,
      Toast: row.many.over("Home").at("bottom")({ Note: text("Saved") }),
    }),
  });
  const values = {
    All: () => undefined,
    Tag: each([{ id: "Alpha" }, { id: "Beta" }], ({ id }) => ({
      says: id,
      onPress: () => undefined,
    })),
    Toast: each([{ id: "Saved" }, { id: "Synced" }], ({ id }) => ({ Note: id })),
  };
  const laid = layPage(tree, "Home", { wide: 400, high: 300 }, { skin: ROOMY, values });
  const [allLeft, allTop, allWide] = laid.place("All") as [number, number, number];
  const [tag0, tag1] = laid.rowsAt(laid.part, laid.find("Tag").at) as [Part, Part];
  // In-flow Tag items flatten onto Home's top line right beside All.
  expect([allTop, tag0.top, tag0.left]).toEqual([5, 5, allLeft + allWide + 10]);
  expect([tag1.top, tag1.left]).toEqual([5, tag0.left + (tag0.w[0] as number) + 10]);

  // Lifted Toast overlay sits at the bottom of Home with its items side by side along the row.
  const [, toastTop, toastWide, toastHigh] = laid.place("Toast") as [
    number,
    number,
    number,
    number,
  ];
  expect(toastHigh).toBeGreaterThan(0);
  expect([toastTop, toastWide]).toEqual([300 - toastHigh, 400]);
  const [toast0, toast1] = laid.rowsAt(laid.part, laid.find("Toast").at) as [Part, Part];
  expect([toast0.top, toast1.top, toast1.left]).toEqual([
    0,
    0,
    toast0.left + (toast0.w[0] as number) + 10,
  ]);
});
