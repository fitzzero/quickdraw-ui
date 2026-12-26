import { expect, it } from "vitest";
import { find, insideOf, partOf, short } from "#bones/address";
import { type Box, entries, type Tree } from "#bones/tree";

const box = (name: string, ...inside: readonly Box[]): Box => ({ name, inside });
const tree: Tree = {
  boxes: [
    box(
      "Home",
      box("Menu", box("Menu"), box("Save")),
      box("List", box("Row", box("Save"), box("Name"))),
    ),
    box("Shop", box("Price")),
    box("Phone", { name: "Side", same: "Home.List" }, { name: "Drawer", same: "Phone.Side" }),
  ],
  arrows: [],
};

it("numbers the boxes in the order they're written", () => {
  expect(entries(tree).map(({ index, path }) => `${index} ${path}`)).toEqual([
    "0 Home",
    "1 Home.Menu",
    "2 Home.Menu.Menu",
    "3 Home.Menu.Save",
    "4 Home.List",
    "5 Home.List.Row",
    "6 Home.List.Row.Save",
    "7 Home.List.Row.Name",
    "8 Shop",
    "9 Shop.Price",
    "10 Phone",
    "11 Phone.Side",
    "12 Phone.Drawer",
  ]);
  expect(find(tree, "Name").parent?.parent?.path).toBe("Home.List");
});

it.each([
  ["Price", "Shop.Price"],
  ["Row.Save", "Home.List.Row.Save"],
  // Names in between are left out.
  ["List.Save", "Home.List.Row.Save"],
  ["Home.Row.Name", "Home.List.Row.Name"],
  // One of the two holds the other, so it's meant.
  ["Menu", "Home.Menu"],
  ["Menu.Menu", "Home.Menu.Menu"],
])("knows that %s is %s", (address, path) => {
  expect(find(tree, address).path).toBe(path);
});

it("says when an address fits no box, or two", () => {
  expect(() => find(tree, "Sve")).toThrow('no box is called "Sve"');
  expect(() => find(tree, "Shop.Save")).toThrow('no box is called "Shop.Save"');
  expect(() => find(tree, "Home.Save")).toThrow(
    '"Home.Save" fits 2 boxes: Home.Menu.Save, Home.List.Row.Save',
  );
});

it("makes an address as short as it can be", () => {
  const shortest = entries(tree).map(({ path }) => short(tree, path));
  expect(shortest).toEqual([
    ...["Home", "Menu", "Menu.Menu", "Menu.Save", "List", "Row", "Row.Save", "Name"],
    ...["Shop", "Price", "Phone", "Side", "Drawer"],
  ]);
  expect(shortest.map((address) => find(tree, address).path)).toEqual(
    entries(tree).map(({ path }) => path),
  );
});

it("follows a part that repeats another part", () => {
  const { box: list } = find(tree, "List");
  const { box: drawer } = find(tree, "Drawer");
  expect(partOf(tree, drawer)).toBe(list);
  expect(insideOf(tree, drawer)).toBe(list.inside);
  expect(partOf(tree, list)).toBe(list);
});
