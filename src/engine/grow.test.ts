import { expect, it } from "vitest";
import {
  box,
  button,
  column,
  drawing,
  field,
  picture,
  row,
  screen,
  text,
  title,
} from "#draw/index";
import { BARE, type Fixture, layPage } from "#engine/fixture";
import { List } from "#engine/list";
import type { Cells } from "#engine/page";
import { larger, type Skin } from "#skin/skin";
import { sample } from "#twin/sample";

const PHONE = { wide: 400, high: 800 };
/** Letters are 8 pixels wide in here, whatever a skin says, and a line is 20 high times what somebody has set. */
const roomy = { gap: 10 };
const ROOMY: Skin = { ...BARE, kinds: { screen: roomy, row: roomy, column: roomy } };
const lay = (boxes: Parameters<typeof screen>[0], by: number, room = PHONE): Fixture => {
  const tree = drawing({ Home: screen(boxes) });
  // All that lies on top is there.
  const values = sample(tree, "Home", { Menu: true, Ask: true, Note: true });
  return layPage(tree, "Home", room, { skin: larger(ROOMY, by), values });
};

it("never cuts off words that have no room in the height of a drawing", () => {
  const page = { Bar: column.high(40)({ Long: text("x".repeat(200)) }), Next: text("a") };
  // Four lines are 80 high, and one sees them over what comes next.
  expect(lay(page, 1).place("Next")).toEqual([0, 50, 400, 20]);
  const { place } = lay(page, 2);
  expect(place("Bar")).toEqual([0, 0, 400, 160]);
  expect(place("Next")).toEqual([0, 170, 400, 40]);
  // It's the least that it gets, and grows with the letters itself.
  expect(lay({ Bar: column.high(40)({ Short: text("a") }) }, 2).place("Bar")[3]).toBe(80);
});

it("keeps the height of a picture, and of what scrolls", () => {
  const page = {
    Face: picture.wide(32).high(32),
    List: column.high(100).scrolls({ Long: text("x".repeat(2000)) }),
  };
  const { place } = lay(page, 2);
  expect(place("Face")).toEqual([0, 0, 32, 32]);
  expect(place("List")).toEqual([0, 42, 400, 200]);
});

it("leaves a picture that takes the rest something to be seen", () => {
  const page = { Map: picture.rest, Long: text("x".repeat(900)), Sea: box.rest };
  // 18 lines are 360 high, and two gaps 20.
  expect(lay(page, 1).place("Map")).toEqual([0, 0, 400, 210]);
  const { place } = lay(page, 2);
  // Now they are 720 high. An empty box only is there to push the others away.
  expect(place("Map")).toEqual([0, 0, 400, 160]);
  expect(place("Long")).toEqual([0, 170, 400, 720]);
  expect(place("Sea")).toEqual([0, 900, 400, 0]);
});

it("doesn't make that higher than half of what it stands in", () => {
  const Tile = column.rest({ Name: text("a"), Line: picture.rest });
  const page = { Tiles: row.high(100)({ Tile, Other: text("b".repeat(200)) }), Next: text("c") };
  const { place } = lay(page, 2);
  // What stands beside it has gone on in lines of its own.
  expect(place("Line")).toEqual([0, 50, 400, 50]);
  expect(place("Other")).toEqual([0, 110, 400, 160]);
});

it("gives one beside words a line of its own as soon as it would be too narrow", () => {
  const page = { Bar: row({ Name: text("x".repeat(40)), Line: picture.rest.high(30) }) };
  expect(lay(page, 1).place("Line")).toEqual([330, 0, 70, 30]);
  expect(lay(page, 2).place("Line")).toEqual([0, 50, 400, 30]);
});

it("goes on in a new line where a row has no room left, and only with larger letters", () => {
  const page = {
    Bar: row({
      One: text("a").wide(100),
      Two: button("x".repeat(30)),
      Three: text("b"),
    }),
    Next: text("a"),
  };
  expect(lay(page, 1).place("Two")).toEqual([110, 0, 240, 20]);
  const { place } = lay(page, 2);
  // Now it's 200 wide, and the button would end at 450.
  expect(place("One")).toEqual([0, 0, 200, 40]);
  expect(place("Two")).toEqual([0, 50, 240, 40]);
  expect(place("Three")).toEqual([250, 50, 8, 40]);
  expect(place("Bar")).toEqual([0, 0, 400, 90]);
  expect(place("Next")).toEqual([0, 100, 400, 40]);
});

it("leaves a sidebar as wide as it is, whether the row around it can go on or not", () => {
  const Side = column.wide(120)({ Menu: text("a") });
  for (const Main of [column.rest({ A: text("a") }), column.rest.scrolls({ A: text("a") })]) {
    const { place, find } = lay({ Row: row.rest({ Side, Main }) }, 2);
    expect([place("Side")[2], place("Main")[2]]).toEqual([120, 270]);
    expect(find("Row").wraps).toBe(!find("Main").scrolls);
  }
});

it("leaves a sidebar as wide as it is with a column around it as well, unless that has a width of its own", () => {
  const Details = column.wide(100)({ Name: text("a"), Many: text("b").wide(40) });
  const Main = column.rest({ C: text("c") });
  const inside = (boxes: Parameters<typeof screen>[0], by: number): readonly unknown[] => {
    const { place } = lay(boxes, by, { wide: 600, high: 800 });
    return ["Main", "Details", "Many"].map((name) => place(name)[2]);
  };
  // Twice as wide, it would take that from the main part. Only words need theirs wherever they are.
  const loose = { Row: row.rest({ Main, Around: column({ Details }) }) };
  expect([inside(loose, 1), inside(loose, 2)]).toEqual([
    [490, 100, 40],
    [490, 100, 80],
  ]);
  // In here, there's room for it, and nobody else has to give any.
  const wide = { Row: row.rest({ Main, Around: column.wide(250)({ Details }) }) };
  expect(inside(wide, 2)).toEqual([340, 200, 80]);
});

it("gives a box that takes the rest enough room for a word, or a line of its own", () => {
  const page = {
    Bar: row({
      Face: picture.wide(50).high(50),
      Name: text("Ada").rest,
      Go: button("x".repeat(20)),
    }),
  };
  // 400 without the face, the button and two gaps.
  expect(lay(page, 1).place("Name")).toEqual([60, 0, 170, 50]);
  expect(lay(page, 1.5).place("Name")).toEqual([60, 0, 170, 50]);
  const { place } = lay(page, 2);
  expect(place("Name")).toEqual([60, 0, 340, 50]);
  expect(place("Go")).toEqual([0, 60, 160, 40]);
});

it("shares a line like a browser does when one of several needs more than the others", () => {
  const { place } = lay(
    { Bar: row({ Space: box.rest, Name: text("Ada").rest, Go: button("x".repeat(20)) }) },
    2,
  );
  // 192 for the name. What is left of 220 is for the empty box.
  expect(place("Name")).toEqual([38, 0, 192, 40]);
  expect(place("Space")).toEqual([0, 0, 28, 40]);
});

it("keeps what stands at the right there, for as long as it's in the same line", () => {
  const bar = (wide: number): Parameters<typeof screen>[0] => ({
    Bar: row({
      Left: text("a"),
      Middle: text("b").at("middle"),
      Away: text("c").onlyIn("late").at("right"),
      Right: text("d").wide(wide),
    }),
  });
  const { place } = lay(bar(20), 2);
  // Two gaps and 56 pixels are taken, and half of the rest stands before the one in the middle.
  expect(place("Middle")[0]).toBe(8 + 10 + (400 - 56 - 20) / 2);
  expect(place("Right")).toEqual([360, 0, 40, 40]);
  // In a line of its own, it begins at the left.
  expect(lay(bar(195), 2).place("Right")).toEqual([0, 50, 390, 40]);
});

it("keeps what code brings elsewhere in one line, because it only waits there", () => {
  const page = {
    Sea: picture.rest,
    Names: row({ Boat: text("x".repeat(30)).many.placed, Harbour: text("y".repeat(30)).placed }),
  };
  const { place, find } = lay(page, 2);
  expect(find("Names").wraps).toBe(false);
  expect([place("Sea")[3], place("Names")[3]]).toEqual([750, 40]);
});

it("keeps the parts of a page beside each other when one of them scrolls", () => {
  const page = {
    Row: row.rest({
      Side: column.wide(280)({ Menu: text("x".repeat(40)) }),
      List: column.rest.scrolls({ Long: text("a") }),
    }),
  };
  const { place } = lay(page, 2);
  // Wider, it would take that from the list.
  expect(place("Side")).toEqual([0, 0, 280, 800]);
  expect(place("List")).toEqual([290, 0, 110, 800]);
});

it("lets a part of a page scroll that gets too high beside another one that does", () => {
  const page = {
    Head: text("a"),
    Row: row.rest({
      Side: column.wide(100)({ Long: text("x".repeat(400)), Last: text("b") }),
      List: column.rest.scrolls({ Line: text("c") }),
    }),
  };
  expect(lay(page, 1).find("Side").scrolls).toBe(false);
  const { place, find } = lay(page, 2);
  expect(place("Row")).toEqual([0, 50, 400, 750]);
  // 34 lines are 1360 high.
  expect([place("Side"), find("Side").scrolls]).toEqual([[0, 50, 100, 750], true]);
  expect(place("Last")[1]).toBeGreaterThan(800);
});

it("makes what lies on top wider as well, and leaves some of the page to be seen beside it", () => {
  const page = {
    Main: column.rest({ A: text("a") }),
    Menu: column.wide(280).over("Home").at("left")({ B: text("b") }),
    Ask: column.wide(300).over("Home").at("middle")({ C: title("c"), D: button("d") }),
    Note: text("e").wide(100).over("Home").at("bottom middle"),
  };
  expect(lay(page, 1).place("Menu")).toEqual([0, 0, 280, 800]);
  const { place } = lay(page, 2);
  // Beside a drawer, a finger has room to close it.
  expect(place("Menu")).toEqual([0, 0, 344, 800]);
  expect(place("Ask")).toEqual([8, 355, 384, 90]);
  expect(place("Note")).toEqual([100, 760, 200, 40]);
  // It never gets smaller than somebody has drawn it.
  const narrow = lay(page, 2, { wide: 320, high: 800 });
  expect([narrow.place("Menu")[2], narrow.place("Ask")[2]]).toEqual([280, 304]);
});

it("lets a page scroll that has nothing in it that does", () => {
  const isScroller = (boxes: Parameters<typeof screen>[0], by: number): boolean =>
    lay(boxes, by).part.list.cells[0]?.scrolls === true;
  const page = { Card: column({ Name: title("a"), Mail: field("b"), Go: button("c") }) };
  const list = { List: column.rest.scrolls({ A: text("a") }) };
  expect([isScroller(page, 1), isScroller(page, 1.25)]).toEqual([false, true]);
  expect([isScroller(list, 1), isScroller(list, 1.25)]).toEqual([false, true]);
  // One that only gets as high as what is in it can't keep any room, so nothing changes for that.
  const loose = { List: column.scrolls({ A: text("a") }) };
  expect([isScroller(loose, 1), isScroller(loose, 1.25)]).toEqual([false, false]);
  // In a wrapping row, a down-scroller with a height of its own keeps room and lets the page scroll; one without a height doesn't.
  const fixedInWraps = {
    Head: title("a").high(200),
    Panels: row.wraps({
      Feed: column
        .wide(200)
        .high(200)
        .rest.scrolls({ A: text("a") }),
    }),
  };
  expect([isScroller(fixedInWraps, 1), isScroller(fixedInWraps, 2)]).toEqual([false, true]);
  expect(lay(fixedInWraps, 2).place("Feed")[3]).toBe(320);
  const looseInWraps = {
    Panels: row.wraps({ Feed: column.wide(200).rest.scrolls({ A: text("a") }) }),
  };
  expect([isScroller(looseInWraps, 1), isScroller(looseInWraps, 2)]).toEqual([false, false]);
});

it("lets a page scroll as well when what stands above a list takes nearly all of it, and the list keeps some room", () => {
  const list = column.rest.scrolls({ Long: text("a").high(2000) });
  const page = (high: number): Parameters<typeof screen>[0] => ({
    Head: title("a").high(high),
    Main: column.rest({ Tile: text("b").high(high), List: list }),
  });
  const scrolling = ({ find }: Fixture): readonly boolean[] =>
    ["Home", "Main", "List"].map((name) => find(name).scrolls);
  const usual = lay(page(150), 1);
  expect(usual.place("List")).toEqual([0, 320, 400, 480]);
  expect(scrolling(usual)).toEqual([false, false, true]);
  // As long as there's room for all, everything stands as it did.
  const large = lay(page(150), 1.2);
  expect(large.place("List")).toEqual([0, 380, 400, 420]);
  expect(scrolling(large)).toEqual([true, false, true]);
  // Without that, it would be gone.
  const huge = lay(page(200), 2);
  expect(huge.place("List")).toEqual([0, 820, 400, 320]);
  expect(huge.place("Main")).toEqual([0, 410, 400, 730]);
  // It gets no higher than that, or one would only see the list on a small phone.
  expect(lay(page(200), 3).place("List")[3]).toBe(320);
});

it("does the same with a part beside others, with a row of them, and with a drawer", () => {
  const list = column.rest.scrolls({ Long: text("a").high(2000) });
  const Main = column.rest({ Head: title("a").high(300), List: list });
  const Side = column.wide(100)({ Menu: text("b") });
  const beside = lay({ Row: row.rest({ Side, Main }) }, 2);
  expect([beside.place("Row"), beside.place("List")]).toEqual([
    [0, 0, 400, 800],
    [110, 610, 290, 320],
  ]);
  expect(["Side", "Main"].map((name) => beside.find(name).scrolls)).toEqual([true, true]);
  const below = lay({ Top: title("a").high(300), Row: row.rest({ Side, List: list }) }, 2);
  expect(below.place("Row")).toEqual([0, 610, 400, 320]);
  expect(["Home", "Side"].map((name) => below.find(name).scrolls)).toEqual([true, true]);
  const Menu = column.wide(280).over("Home").at("left")({ Logo: title("a").high(300), List: list });
  const drawer = lay({ Text: text("a"), Menu }, 2);
  expect([drawer.place("Menu")[3], drawer.place("List")[3]]).toEqual([800, 320]);
  expect(drawer.find("Menu").scrolls).toBe(true);
});

it("gives what stands in the middle beside a list no more than the room that this one keeps", () => {
  const list = column.rest.scrolls({ Long: text("a").high(2000) });
  const Details = column.wide(100).at("middle")({ Why: text("b").high(400) });
  const page = { Top: title("a").high(300), Row: row.rest({ List: list, Details }) };
  const { place, find } = lay(page, 2);
  // With all of its words, it would be 800 high. So they scroll in there, and it lies over nothing.
  expect([place("Row"), place("Details"), place("Why")]).toEqual([
    [0, 610, 400, 320],
    [300, 610, 100, 320],
    [300, 610, 100, 800],
  ]);
  expect(find("Details").scrolls).toBe(true);
});

it("lets one get to what is only there in a state, also when another state has the list", () => {
  const Head = title("c").high(100);
  const Missing = column.onlyIn("missing")({ Why: text("a").high(500), Back: button("b") });
  const shown = (boxes: Parameters<typeof screen>[0]): Fixture => {
    const tree = drawing({ Home: screen(boxes) });
    const values = sample(tree, "Home", { "/is": ["missing"] });
    return layPage(tree, "Home", PHONE, { skin: larger(ROOMY, 2), values });
  };
  const line = { Long: text("a").high(2000) };
  // Here, the whole page does.
  const page = shown({ Head, List: column.rest.scrolls.onlyIn("full")(line), Missing });
  expect(["Home", "Missing"].map((name) => page.find(name).scrolls)).toEqual([true, false]);
  expect(page.place("Back")[1]).toBeGreaterThan(800);
  // A list that is only as high as its rows keeps no room, so the page can't. Then this part does.
  const part = shown({ Head, List: column.scrolls.onlyIn("full")(line), Missing });
  expect(["Home", "Missing"].map((name) => part.find(name).scrolls)).toEqual([false, true]);
  expect(part.place("Missing")).toEqual([0, 210, 400, 590]);
});

it("gives a title more room in a line than other words, because its letters are larger", () => {
  const skin: Skin = { ...ROOMY, kinds: { ...ROOMY.kinds, title: { words: { size: 20 } } } };
  const place = (by: number, wide: number): readonly number[] => {
    const Bar = row({ Logo: picture.wide(32).high(32), Name: title("quickdraw").rest });
    const tree = drawing({ Home: screen({ Bar }) });
    const room = { wide, high: 800 };
    return layPage(tree, "Home", room, { skin: larger(skin, by) })
      .place("Name")
      .slice(0, 3);
  };
  // Beside the logo there are 208, and it wants 240. So it gets a line of its own.
  expect(place(2, 250)).toEqual([0, 42, 250]);
  expect(place(2, 282)).toEqual([42, 0, 240]);
  expect(place(1.5, 250)).toEqual([42, 0, 208]);
});

it("has more rows of a long list, because each can be as high as its words, but never all of a very long one", () => {
  const page = { Chat: row.many.high(50)({ Name: text("a") }) };
  /** Whether a list with so many only has some of them, and what it says then about how high each is. */
  const many = (by: number, count: number): readonly [boolean, number] => {
    const { rows, pitch } = lay(page, by).find("Chat");
    const list = new List(rows as Cells, pitch);
    const items = Array.from({ length: count }, (_, id) => id);
    list.give({ items, row: () => ({}), shared: undefined });
    return [list.isLong, list.pitch];
  };
  expect([many(1, 200), many(1, 201)]).toEqual([
    [false, 60],
    [true, 60],
  ]);
  // Nobody knows how high they are before they're there. In a longer list, all of them are equally high again.
  expect([many(1.5, 201), many(1.5, 1000), many(1.5, 1001)]).toEqual([
    [false, 0],
    [false, 0],
    [true, 85],
  ]);
  expect(many(0.75, 201)).toEqual([true, 60]);
});

it("is as it's drawn for whoever wants smaller letters", () => {
  const page = { Bar: row.high(64)({ Name: text("a").wide(90) }) };
  const { place } = lay(page, 0.75);
  expect([place("Bar"), place("Name")]).toEqual([
    [0, 0, 400, 64],
    [0, 0, 90, 64],
  ]);
});
