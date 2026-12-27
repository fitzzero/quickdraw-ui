import { expect, it } from "vitest";
import { box, button, column, drawing, field, picture, row, screen, text } from "#draw/index";
import { BARE, type Fixture, layPage } from "#engine/fixture";
import { type Part, take } from "#engine/given";
import { layOut, layOutRow } from "#engine/layout";
import type { Skin } from "#skin/skin";

const PHONE = { wide: 400, high: 800 };
/** With 5 pixels of room in everything that holds others, and 10 between what is in there. */
const roomy = { pad: 5, gap: 10 };
const ROOMY: Skin = { ...BARE, kinds: { screen: roomy, row: roomy, column: roomy } };
const lay = (boxes: Parameters<typeof screen>[0], skin = BARE): Fixture =>
  layPage(drawing({ Home: screen(boxes) }), "Home", PHONE, { skin });

it("fills across. Along, a box is as big as what is inside of it", () => {
  const { place } = lay(
    { Head: row({ Title: text("12345"), New: button("New") }), Note: text("One line") },
    ROOMY,
  );
  expect(place("Home")).toEqual([0, 0, 400, 800]);
  expect(place("Head")).toEqual([5, 5, 390, 30]);
  expect(place("Title")).toEqual([10, 10, 40, 20]);
  expect(place("New")).toEqual([60, 10, 24, 20]);
  expect(place("Note")).toEqual([5, 45, 390, 20]);
});

it("breaks words where there is no more room", () => {
  // 60 letters are 480 wide, so they take two lines. The box below stands under both.
  const { place } = lay({ Long: text("x".repeat(60)), Next: text("a") });
  expect(place("Long")).toEqual([0, 0, 400, 40]);
  expect(place("Next")).toEqual([0, 40, 400, 20]);
});

it("gives what is left to the box that takes the rest, and equal shares to several", () => {
  const one = lay({ Head: box.high(50), List: column.rest({ A: text("a") }), Foot: box.high(30) });
  expect(one.place("List")).toEqual([0, 50, 400, 720]);
  const both = lay({
    Line: row.high(40)({ Left: box.rest, Fixed: box.wide(100), Right: box.rest }),
  });
  expect(both.place("Left")).toEqual([0, 0, 150, 40]);
  expect(both.place("Right")).toEqual([250, 0, 150, 40]);
});

it("never makes a box smaller than its own padding", () => {
  const { place } = lay({ Small: column.wide(4).high(4)({ A: text("") }) }, ROOMY);
  expect(place("Small")).toEqual([5, 5, 10, 10]);
});

it("puts a box where the drawing says, and everything behind it goes along", () => {
  const { place } = lay({
    Line: row.high(60)({
      Low: picture.wide(20).high(20).at("bottom"),
      Far: picture.wide(20).high(20).at("right middle"),
      Behind: picture.wide(20).high(20),
    }),
  });
  expect(place("Low")).toEqual([0, 40, 20, 20]);
  expect(place("Far")).toEqual([360, 20, 20, 20]);
  expect(place("Behind")).toEqual([380, 0, 20, 20]);
});

it("keeps the place of a box while the one before it is gone", () => {
  const tree = drawing({
    Home: screen({ Hint: text("Hint").at("middle").onlyIn("empty"), Foot: text("Foot") }),
  });
  const home = (is: string | null): Fixture => layPage(tree, "Home", PHONE, { values: { is } });
  expect(home("empty").place("Hint")[1]).toBe(380);
  // The foot stands in the middle both times, as if the hint had only become see-through.
  expect(home("empty").place("Foot")[1]).toBe(400);
  expect(home(null).place("Foot")[1]).toBe(390);
});

it("lays what lies on top over all of the box below", () => {
  const { place } = layPage(
    drawing({
      Home: screen({
        Head: box.high(50),
        Ask: column.wide(300).over("Home").at("middle")({ Topic: field("Topic").high(44) }),
        Menu: column.over("Home").at("right")({ Item: text("Item").wide(80) }),
      }),
    }),
    "Home",
    PHONE,
    { values: { Ask: { Topic: {} }, Menu: {} } },
  );
  expect(place("Ask")).toEqual([50, 378, 300, 44]);
  // It says nothing about up and down, so it's as high as the page.
  expect(place("Menu")).toEqual([320, 0, 80, 800]);
});

it("keeps room for a scroll bar, and never makes what scrolls longer than its box", () => {
  const { place } = lay({
    List: column.high(100).scrolls({ A: box.high(80), B: box.high(80) }),
  });
  expect(place("List")).toEqual([0, 0, 400, 100]);
  expect(place("A")).toEqual([0, 0, 390, 80]);
  expect(place("B")).toEqual([0, 80, 390, 80]);
});

it("counts the boxes of a row from the row itself, so it can move as a whole", () => {
  const tree = drawing({
    Home: screen({
      Head: box.high(50),
      List: column({
        Chat: row.many.high(72)({ Name: text.rest, Tags: row({ Tag: text.many }) }),
      }),
    }),
  });
  const { find, place, rowsAt, part } = layPage(tree, "Home", PHONE);
  const rows = rowsAt(part, find("Chat").at);
  expect(place("Chat")).toEqual([0, 50, 400, 216]);
  expect(rows.map(({ left, top }) => [left, top])).toEqual([
    [0, 0],
    [0, 72],
    [0, 144],
  ]);
  const [, second] = rows;
  // Three tags with three letters each, at the right end.
  expect(place("Tags", second)).toEqual([328, 0, 72, 72]);
  expect(rowsAt(second as never, find("Tag", second).at).map(({ left }) => left)).toEqual([
    0, 24, 48,
  ]);
});

it("knows how high a long list is without its rows, and lays out one row as among all others", () => {
  const tree = drawing({
    Home: screen({
      List: column.at("left").wide(300)({
        Head: box.high(50),
        // Not as wide as the list, and at its end.
        Chat: row.many.high(72).wide(200).at("right")({
          Name: text.rest,
          Tags: row({ Tag: text.many }),
        }),
        Foot: box.high(20),
      }),
    }),
  });
  const { find, place, part, rowsAt, ruler } = layPage(tree, "Home", PHONE, { skin: ROOMY });
  const list = find("Chat");
  const about = ({ left, top, x, y, w, h }: Part): readonly unknown[] =>
    [left, top, x, y, w, h].map((one) => (typeof one === "number" ? one : [...one]));
  const rows = rowsAt(part, list.at);
  const before = ["List", "Chat", "Foot"].map((name) => place(name));
  const wanted = rows.map(about);
  const isRow = (one: Part): boolean => one === part;
  layOut(
    part,
    { ...ruler, rows: (one, at) => (isRow(one) ? rows.length : ruler.rows(one, at)) },
    PHONE,
  );
  expect(["List", "Chat", "Foot"].map((name) => place(name))).toEqual(before);
  for (const one of rows) {
    // Everything but the height, which its list knows.
    Object.assign(one, { left: 0, x: [], y: [], w: [], h: [] });
    layOutRow(one, ruler, part, list.at);
  }
  expect(rows.map(about)).toEqual(wanted);
  expect(rows[1]?.left).toBe(90);
});

it("holds back what stands in a sideways strip, also when that got too little room", () => {
  const { place } = lay({
    Tall: box.high(790),
    Strip: row.rest.scrolls({ Note: text("Some words").at("top") }),
  });
  expect(place("Strip")).toEqual([0, 790, 400, 10]);
  expect(place("Note")).toEqual([0, 790, 80, 10]);
});

it("lets rows share the rest only where the height comes from outside", () => {
  const tree = drawing({
    Home: screen.row({
      // Nothing says how high this one is, so it's as high as what is in it.
      Side: column.at("top")({
        Go: button("Go").rest,
        Item: column.many.rest({ Line: text.many }),
      }),
    }),
  });
  const line = (id: number): object => ({
    items: Array.from({ length: id }, () => "a"),
    row: String,
  });
  const values = {
    Go: () => undefined,
    Item: { items: [1, 4], row: (id: number) => ({ Line: line(id) }) },
  };
  const { find, rowsAt, part } = layPage(tree, "Home", PHONE, { values });
  expect(rowsAt(part, find("Item").at).map(({ h }) => h[0])).toEqual([20, 80]);
});

it("lets a page grow where nobody can draw below a fold", () => {
  const home = drawing({
    Home: screen({ Top: box.high(300), List: column.rest({ A: box.high(100) }) }),
  });
  const board = { wide: 400, isLeast: true };
  expect(layPage(home, "Home", { ...board, high: 800 }).place("List")).toEqual([0, 300, 400, 500]);
  const small = layPage(home, "Home", { ...board, high: 350 });
  expect(small.place("Home")).toEqual([0, 0, 400, 400]);
  expect(small.place("List")).toEqual([0, 300, 400, 100]);
  // Without that, the page keeps its size, and there is less for the list.
  expect(layPage(home, "Home", { wide: 400, high: 350 }).place("List")).toEqual([0, 300, 400, 50]);
});

it("counts how often something moved, so that whoever drew it knows", () => {
  const tree = drawing({
    Home: screen({ Line: row.many.high(40)({ Name: text.rest, On: box.wide(10).onlyIn("on") }) }),
  });
  const items = [1, 2, 3];
  const state = { on: 0 };
  const values = {
    Line: { items, row: (id: number) => ({ Name: "a", is: id === state.on && "on" }) },
  };
  const { part, rowsAt, find, ruler } = layPage(tree, "Home", PHONE, { values });
  const rows = rowsAt(part, find("Line").at);
  const moves = (): readonly number[] => [part, ...rows].map((one) => one.moves);
  const before = moves();
  layOut(part, ruler, PHONE);
  expect(moves()).toEqual(before);
  // Somebody comes online, so there's less room for the name in that row.
  state.on = 2;
  take(rows[1] as Part, values.Line.row(2));
  layOut(part, ruler, PHONE);
  expect(moves().map((now, at) => now > (before[at] ?? 0))).toEqual([false, false, true, false]);
});
