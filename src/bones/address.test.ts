import { expect, it } from "vitest";
import { entryAt, find, findForLook, insideOf, partOf, short } from "#bones/address";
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

it("lists the boxes in the order they're written, each before what is inside it", () => {
  expect(entries(tree).map(({ path }) => path)).toEqual([
    "Home",
    "Home.Menu",
    "Home.Menu.Menu",
    "Home.Menu.Save",
    "Home.List",
    "Home.List.Row",
    "Home.List.Row.Save",
    "Home.List.Row.Name",
    "Shop",
    "Shop.Price",
    "Phone",
    "Phone.Side",
    "Phone.Drawer",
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
  // Whoever reads "same as Home.List" sees at once which page to look at.
  expect(short(tree, "Home.List", true)).toBe("Home.List");
  expect(short(tree, "Home.List.Row.Save", true)).toBe("Row.Save");
  // What is in a part that is used again stands only once in a drawing. Its address there means no other box.
  expect(short(tree, "Phone.Side.Row.Name")).toBe("Side.Name");
  expect(short(tree, "Phone.Drawer.Row.Save")).toBe("Drawer.Save");
});

it("only finds a box at exactly this address when somebody asks for that", () => {
  expect(entryAt(tree, "Home.Menu.Save")?.box.name).toBe("Save");
  // "Price" is short for Shop.Price, and "Home.Save" fits two.
  expect(["Price", "Home.Save", "Home.Menu.Sve", ""].map((path) => entryAt(tree, path))).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
});

it("follows a part that repeats another part", () => {
  const { box: list } = find(tree, "List");
  const { box: drawer } = find(tree, "Drawer");
  expect(partOf(tree, drawer)).toBe(list);
  expect(insideOf(tree, drawer)).toBe(list.inside);
  expect(partOf(tree, list)).toBe(list);
});

it("finds the implicit Option box of a choice only for a look, and never hides a real Option box", () => {
  const booking: Tree = {
    boxes: [
      {
        name: "Booking",
        kind: "screen",
        inside: [
          { name: "Size", kind: "choice", row: true },
          { name: "Extras", kind: "choice", several: true },
        ],
      },
    ],
    arrows: [],
  };
  expect(findForLook(booking, "Size.Option").path).toBe("Booking.Size.Option");
  expect(findForLook(booking, "Booking.Size.Option").box.kind).toBe("toggle");
  expect(findForLook(booking, "Extras.Option").box.kind).toBe("tick");
  expect(findForLook(booking, "Booking.Size.Option")).toBe(findForLook(booking, "Size.Option"));
  expect(() => findForLook(booking, "Option")).toThrow(
    '"Option" fits 2 boxes: Booking.Size.Option, Booking.Extras.Option',
  );
  // In the drawing itself, no choice has a box inside it.
  expect(entryAt(booking, "Booking.Size.Option")).toBeUndefined();
  expect(() => find(booking, "Size.Option")).toThrow('no box is called "Size.Option"');

  const withRealOption: Tree = {
    boxes: [
      { name: "Booking", kind: "screen", inside: [{ name: "Size", kind: "choice", row: true }] },
      {
        name: "Other",
        kind: "screen",
        inside: [
          { name: "Option", kind: "button" },
          { name: "Options", kind: "button" },
        ],
      },
    ],
    arrows: [],
  };
  expect(find(withRealOption, "Option").path).toBe("Other.Option");
  expect(find(withRealOption, "Options").path).toBe("Other.Options");
  expect(short(withRealOption, "Other.Option")).toBe("Option");
  expect(short(withRealOption, "Other.Options")).toBe("Options");
  expect(findForLook(withRealOption, "Option").path).toBe("Other.Option");
  expect(findForLook(withRealOption, "Options").path).toBe("Other.Options");
  expect(findForLook(withRealOption, "Size.Option").path).toBe("Booking.Size.Option");
  expect(findForLook(withRealOption, "Size.Options").path).toBe("Booking.Size.Options");
});
