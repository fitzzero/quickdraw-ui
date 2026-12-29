// On a board somebody writes "save", and in the file it's "Save". Whatever names a box goes along.
import ts from "typescript";
import { expect, it } from "vitest";
import { readText, writeText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { addressInCode, readCode, writeCode } from "#code/index";

/** The boxes of a file, as a tool writes it. */
const codeOf = (tree: Tree): string => {
  const code = writeCode(tree);
  expect(readCode(ts, code).wrong).toEqual([]);
  return code.slice(code.indexOf("({") + 3, code.lastIndexOf("});"));
};

const BOARD = `shop: screen
  bar: row
    menu: button "Menu"
  List: rest, scrolls
    dish: row, many, only in filled
      name: text "Soup", example
    hint: text "Nothing yet.", only in empty
  more: over shop, below menu
    help: link "Help"

phone: screen
  Bar: same as shop.bar

menu -> more: opens
`;

it("writes small names large, and arrows, places and parts go along", () => {
  const { tree, wrong } = readText(BOARD);
  expect(wrong).toEqual([]);
  expect(codeOf(tree)).toBe(`  Shop: screen({
    Bar: row({
      Menu: button("Menu").to("More", "opens"),
    }),
    List: column.rest.scrolls.states({
      filled: {
        Dish: row.many({
          Name: text("Soup").example,
        }),
      },
      empty: {
        Hint: text("Nothing yet."),
      },
    }),
    More: column.over("Shop").below("Menu")({
      Help: link("Help"),
    }),
  }),

  Phone: screen({
    Bar: same("Shop.Bar"),
  }),
`);
  // The board itself keeps every name as somebody has written it.
  expect(writeText(tree)).toBe(BOARD);
});

it("says how the file calls what a step of a walk, a note or a look names", () => {
  const { tree } = readText(BOARD);
  const inCode = (...addresses: readonly string[]): readonly string[] =>
    addresses.map((address) => addressInCode(tree, address));
  // Boxes by whole addresses and by short ones, the whole board, an arrow, and a state, which keeps its small letter.
  expect(inCode("shop.bar", "List", "shop.List.dish", "name", "bar.menu", "")).toEqual([
    ...["Shop.Bar", "List", "Shop.List.Dish", "Name", "Menu", ""],
  ]);
  expect(inCode("shop.bar.menu -> shop.more", "shop.List.empty", "List.empty")).toEqual([
    ...["Shop.Bar.Menu -> Shop.More", "Shop.List.empty", "List.empty"],
  ]);
  // Nobody knows these, so nobody changes them.
  expect(inCode("sidebar", "shop.nothing.here")).toEqual(["sidebar", "Shop.nothing.here"]);
});

it("keeps two boxes apart whose names differ only in that", () => {
  // Beside each other they can't be, on a board as little as in a file.
  const twins = readText("Home: screen\n  Save: button\n  save: button\n");
  expect(twins.wrong).toEqual([
    { line: 3, what: `"Save" is already there, give one of them another name` },
  ]);
  // Elsewhere they can. Then whatever means one of them says more of its address than before.
  const { tree } = readText(
    "Home: screen\n  save: button\n  Bar\n    Save: button\n  Done\n\nsave -> Done\nSave -> Done\n",
  );
  expect(codeOf(tree)).toBe(`  Home: screen({
    Save: button.to("Done"),
    Bar: column({
      Save: button.to("Done"),
    }),
    Done: box,
  }),
`);
  expect(addressInCode(tree, "save")).toBe("Home.Save");
  expect(addressInCode(tree, "Save")).toBe("Bar.Save");
  // In a tree that nobody has put in order, nothing gets lost: the large one keeps its name.
  const crooked: Tree = {
    boxes: [{ name: "save" }, { name: "Save" }, { name: "Done" }],
    arrows: [{ from: "save", to: "Done", does: "" }],
  };
  expect(codeOf(crooked)).toBe(`  "Save 2": box.to("Done"),
  Save: box,
  Done: box,
`);
});

it("a box that is called row still shows itself", () => {
  const { tree } = readText(
    "Home: screen\n  row: row\n    Save: button\n  column 2\n    Hint: text\n",
  );
  expect(codeOf(tree)).toBe(`  Home: screen({
    "A row": row({
      Save: button,
    }),
    "A column 2": column({
      Hint: text,
    }),
  }),
`);
});

it("reads a file with small names, and says in which lines they stand", () => {
  const { tree, wrong } = readCode(
    ts,
    `export default drawing({\n  Home: screen({\n    save: button.to("Done"),\n    value: text,\n    Done: box,\n  }),\n});`,
  );
  const why = "start this name with a capital letter, because small words are those of fill";
  expect(wrong).toEqual([
    { line: 3, what: `save: ${why}` },
    { line: 4, what: `value: ${why}` },
  ]);
  expect(codeOf(tree)).toContain(`Save: button.to("Done"),`);
});
