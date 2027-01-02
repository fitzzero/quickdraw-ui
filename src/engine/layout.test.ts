import { expect, it } from "vitest";
import {
  box,
  button,
  column,
  drawing,
  each,
  field,
  link,
  model,
  picture,
  row,
  screen,
  service,
  table,
  text,
  title,
  toggle,
} from "#draw/index";
import { BARE, type Fixture, layPage } from "#engine/fixture";
import { type Part, rowsOf, take } from "#engine/given";
import { type Known, layOut, layOutRow, type Ruler } from "#engine/layout";
import { scrollWay } from "#engine/page";
import { bones } from "#skin/bones";
import type { Skin } from "#skin/skin";
import { randomTree, randomValues } from "../../demo/same/random";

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
  // It says nothing about up and down, so it stands in the middle of the row.
  expect(place("Behind")).toEqual([380, 20, 20, 20]);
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

it("puts what doesn't fit before the beginning of a box that opens at its end", () => {
  const sizes = { A: box.high(80).wide(300), B: box.high(80).wide(300) };
  const down = lay({ Log: column.high(100).scrollsFromTheEnd(sizes) }, ROOMY);
  expect(down.place("Log")).toEqual([5, 5, 390, 100]);
  // It ends with the padding, right at the lower edge.
  expect(down.place("B")).toEqual([10, 20, 300, 80]);
  expect(down.place("A")).toEqual([10, -70, 300, 80]);
  const across = lay({ Log: row.scrollsFromTheEnd(sizes) }, ROOMY);
  expect(across.place("B")).toEqual([90, 10, 300, 80]);
  expect(across.place("A")).toEqual([-220, 10, 300, 80]);
  // A few begin at the beginning, as in any other box.
  const few = lay({ Log: column.rest.scrollsFromTheEnd(sizes) }, ROOMY);
  expect(few.place("A")).toEqual([10, 10, 300, 80]);
});

it("gives equal shares to all that take the rest in such a box, wherever its height comes from", () => {
  const some = { Some: column({ Short: text("a").rest, Long: text("x".repeat(60)).rest }) };
  const highs = ({ place }: Fixture): readonly unknown[] => [place("Short")[3], place("Long")[3]];
  // A browser that counts from the end knows by then how high all of it is: three lines, for two boxes.
  expect(highs(lay({ Log: column.at("middle").scrollsFromTheEnd(some) }))).toEqual([30, 30]);
  // Everywhere else, each of them keeps what it needs.
  expect(highs(lay({ Log: column.at("middle").scrolls(some) }))).toEqual([20, 40]);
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

/** Everything that `layOut` says about a part. */
const placesOf = ({ left, top, x, y, w, h }: Part): readonly unknown[] =>
  [left, top, x, y, w, h].map((one) => (typeof one === "number" ? one : [...one]));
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
  const rows = rowsAt(part, list.at);
  const before = ["List", "Chat", "Foot"].map((name) => place(name));
  const wanted = rows.map(placesOf);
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
  expect(rows.map(placesOf)).toEqual(wanted);
  expect(rows[1]?.left).toBe(90);
});

/** Every row on a page, and what gives it other values. */
const rowsIn = (
  part: Part,
  { rowsAt }: Fixture,
): readonly (readonly [part: Part, other: () => unknown])[] =>
  part.list.cells.flatMap((cell) =>
    rowsAt(part, cell.at).flatMap((one) => [
      [one, () => rowsOf(part, cell)?.row(0 as never, undefined as never)] as const,
      ...rowsIn(one, { rowsAt } as Fixture),
    ]),
  );
/** The same for a page and its rows, once it's laid out in this width. */
function placesAt(all: readonly Part[], ruler: Ruler, wide: number): readonly unknown[] {
  layOut(all[0] as Part, ruler, { wide, high: 800 });
  return all.map(placesOf);
}
it("lays only those rows out again that have changed, and comes to the same with that", () => {
  let [count, kept] = [0, 0];
  for (const seed of Array.from({ length: 300 }, (_, k) => 2 + k * 2)) {
    const tree = randomTree(seed, true);
    const values = randomValues(tree, "Page", seed);
    const page = layPage(tree, "Page", PHONE, { skin: bones, values });
    const [known, rows] = [new WeakMap<Part, Known>(), rowsIn(page.part, page)];
    const all = [page.part, ...rows.map(([one]) => one)];
    for (const time of [0, 1, 2, 3, 4, 5]) {
      for (const [one, other] of rows.filter((_, k) => time > 0 && (k + seed + time) % 4 === 0)) {
        take(one, other());
      }
      const wide = 390 - (time % 3 === 2 ? 60 : 0);
      const before = rows.map(([one]) => known.get(one));
      const short = placesAt(all, { ...page.ruler, known }, wide);
      expect(short, `${seed}, ${time}`).toEqual(placesAt(all, page.ruler, wide));
      count += rows.length;
      kept += rows.filter(([one], k) => before[k] && known.get(one) === before[k]).length;
    }
  }
  expect(count).toBeGreaterThan(3000);
  // Most of them needn't be looked at.
  expect(kept / count).toBeGreaterThan(0.3);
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

/** What one presses or looks at, each 20 high by itself. */
const small = { high: 20 };
const SMALL: Skin = {
  ...BARE,
  kinds: { button: small, field: small, toggle: small, link: small, picture: small, model: small },
};
const KINDS = {
  button: button("Go"),
  field: field("Go"),
  switch: toggle("Go"),
  link: link("Go"),
};
it.each(Object.entries(KINDS))(
  "puts it in the middle of a row, as high as by itself: %s",
  (_, kind) => {
    const at = (
      boxes: Exclude<Parameters<typeof screen>[0], string>,
      high = 60,
    ): readonly number[] => {
      const { place } = lay({ Line: row.high(high)(boxes) }, SMALL);
      return [place("One")[1] ?? 0, place("One")[3] ?? 0];
    };
    expect(at({ One: kind })).toEqual([20, 20]);
    expect(at({ One: kind.rest })).toEqual([20, 20]);
    expect(at({ One: kind.at("right") })).toEqual([20, 20]);
    // What the drawing says goes first.
    expect(at({ One: kind.high(40) })).toEqual([10, 40]);
    expect(at({ One: kind.high(60) })).toEqual([0, 60]);
    expect(at({ One: kind.at("top") })).toEqual([0, 20]);
    expect(at({ One: kind.at("bottom right") })).toEqual([40, 20]);
    expect(at({ One: column({ In: kind.rest }) })).toEqual([0, 60]);
    // In a row that is too low for it, it sticks out on both sides alike.
    expect(at({ One: kind }, 10)).toEqual([-5, 20]);

    const { place } = lay({ List: column.high(60)({ One: kind }) }, SMALL);
    expect(place("One")).toEqual([0, 0, 400, 20]);
  },
);

it.each(Object.entries({ picture, "3D model": model }))(
  "fills the height of a row without a height, and stands in the middle with one: %s",
  (_, kind) => {
    const at = (boxes: Exclude<Parameters<typeof screen>[0], string>): readonly number[] => {
      const { place } = lay({ Line: row.high(60)(boxes) }, SMALL);
      return [place("One")[1] ?? 0, place("One")[3] ?? 0];
    };
    expect(at({ One: kind })).toEqual([0, 60]);
    expect(at({ One: kind.wide(76) })).toEqual([0, 60]);
    expect(at({ One: kind.rest })).toEqual([0, 60]);
    expect(at({ One: kind.at("right") })).toEqual([0, 60]);
    expect(at({ One: kind.wide(40).high(40) })).toEqual([10, 40]);
    expect(at({ One: kind.high(40).at("right") })).toEqual([10, 40]);
    expect(at({ One: kind.high(40).at("top") })).toEqual([0, 40]);
    expect(at({ One: kind.at("bottom") })).toEqual([40, 20]);

    const { place } = lay({ List: column.high(60)({ One: kind }) }, SMALL);
    expect(place("One")).toEqual([0, 0, 400, 20]);
  },
);

it("still lets everything else fill the height of a row", () => {
  const boxes = {
    Plain: box,
    Words: text("a"),
    Head: title("a"),
    Part: service("a"),
    // A card can be a button, and a column only orders others.
    Card: button.column({ Name: text("a") }),
    Column: column({ Name: text("a") }),
    Small: box.high(20),
  };
  const { place } = lay({ Line: row.high(60)(boxes) }, SMALL);
  const down = (name: string): unknown => [place(name)[1], place(name)[3]];
  for (const name of ["Plain", "Words", "Head", "Part", "Card", "Column"]) {
    expect(down(name), name).toEqual([0, 60]);
  }
  expect(down("Small")).toEqual([0, 20]);
});

it("keeps a price beside two lines of words from becoming a tower, in every row of a list", () => {
  const tree = drawing({
    Home: screen({
      List: column({
        Toy: row.many({
          Words: column.rest({ Name: text("Kite"), Note: text("Flies") }),
          Price: button("12"),
        }),
      }),
      // The same for many side by side.
      Strip: row.high(60)({ Tag: button("Tag").many }),
    }),
  });
  const { find, place, part, rowsAt } = layPage(tree, "Home", PHONE, { skin: SMALL });
  for (const one of rowsAt(part, find("Toy").at)) {
    expect([place("Words", one)[3], place("Price", one)[1], place("Price", one)[3]]).toEqual([
      40, 10, 20,
    ]);
  }
  const tags = rowsAt(part, find("Tag").at);
  expect(tags.length).toBeGreaterThan(0);
  expect(tags.map(({ top, h }) => [top, h[0]])).toEqual(tags.map(() => [20, 20]));
});

it("leaves alone what lies on top of a row", () => {
  const { find } = layPage(
    drawing({
      Home: screen({ Line: row.high(60)({ A: text("a") }), Hint: picture.over("Home.Line") }),
    }),
    "Home",
    PHONE,
    { skin: SMALL },
  );
  expect(find("Hint").sits).toEqual(["fill", "fill"]);
});

it("leaves no room for the words of a picture, because nobody sees them", () => {
  const Home = drawing({
    Home: screen({
      Line: row({ Cat: picture("A cat in a lamp"), Hint: text("Hi") }),
      Face: picture.high(40),
    }),
  });
  const { place } = layPage(
    Home,
    "Home",
    { wide: 400, high: 300 },
    {
      values: { Face: { src: "/ada.png", says: "Ada Lovelace, who wrote programs" } },
    },
  );
  expect(place("Cat")).toEqual([0, 0, 0, 20]);
  expect(place("Face")).toEqual([0, 20, 400, 40]);
});

it("caps what lies on top at the window, shrinks its scrollers in equal shares, and uses height as a limit", () => {
  const tree = drawing({
    Home: screen({
      Whole: column.wide(500).over("Home").at("middle")({
        Head: title("Terms"),
        Body: box.high(900),
        Close: button("Close").high(44),
      }),
      Two: column.wide(300).over("Home").at("middle")({
        Head: title("Pick").high(30),
        First: column.scrolls({ A: box.high(400) }),
        Second: column.scrolls({ B: box.high(800) }),
        Done: button("Done").high(40),
      }),
      Short: column.wide(300).high(500).over("Home").at("middle")({
        Head: title("Quick").high(30),
        Done: button("Done").high(40),
      }),
      Capped: column.wide(300).high(500).over("Home").at("middle")({
        Body: box.high(900),
      }),
    }),
  });
  const values = {
    Whole: { Close: () => undefined },
    Two: { Done: () => undefined },
    Short: { Done: () => undefined },
    Capped: {},
  };
  const window = layPage(tree, "Home", { wide: 360, high: 560 }, { values });
  // Never wider or higher than the window, and its content stays whole inside so the overlay scrolls.
  expect(window.place("Whole")).toEqual([0, 0, 360, 560]);
  expect(window.place("Close")[1]).toBe(920);
  // Two scrollers give up the same share of their height, so Head and Done stay in sight.
  expect(window.place("Two")).toEqual([30, 0, 300, 560]);
  expect(window.place("First")[3]).toBeCloseTo(163.33, 1);
  expect(window.place("Second")[3]).toBeCloseTo(326.67, 1);
  expect(window.place("Done")).toEqual([30, 520, 300, 40]);
  // A drawn height is the most it gets: shorter content leaves no empty room below.
  expect(window.place("Short")).toEqual([30, 245, 300, 70]);
  expect(window.place("Capped")).toEqual([30, 30, 300, 500]);

  // Above a phone's keyboard, the window ends where the keyboard begins.
  const keyboard = layPage(tree, "Home", { wide: 360, high: 800, seen: 420 }, { values });
  expect(keyboard.place("Whole")).toEqual([0, 0, 360, 420]);
  expect(keyboard.place("Short")).toEqual([30, 175, 300, 70]);

  // On a board there is no window, so a dialog grows with what is in it.
  const board = layPage(tree, "Home", { wide: 360, high: 560, isLeast: true }, { values });
  expect(board.place("Whole")[3]).toBe(964);
});

it("breaks a row.wraps onto top-packed lines, keeps uniform last-line card widths, and stretches 1 or 2 cards", () => {
  const Cards = drawing({
    Home: screen({
      Deck: row.wraps.high(300)({
        A: column.wide(100).rest({ X: box.high(30) }),
        B: column.wide(100).rest({ Y: box.high(50) }),
        C: column.wide(100).rest({ Z: box.high(30) }),
        D: column.wide(100).rest({ W: box.high(40) }),
      }),
    }),
  });
  // Home inner = 390, Deck inner = 380 with gap 10: 3 columns fit ((380 - 20) / 3 = 120), sharing line 1's height (50 + 10 = 60).
  const four = layPage(Cards, "Home", { wide: 400, high: 500 }, { skin: ROOMY });
  expect(four.place("A")).toEqual([10, 10, 120, 60]);
  expect(four.place("B")).toEqual([140, 10, 120, 60]);
  // Line 2 packs straight under line 1 + gap (10 + 60 + 10 = 80, spare = 0), and keeps column 0's exact width (120).
  expect(four.place("D")).toEqual([10, 80, 120, 50]);

  // With only 2 cards in the same 380px room, empty tracks collapse and the 2 cards share the full line ((380 - 10) / 2 = 185).
  const Two = drawing({
    Home: screen({
      Deck: row.wraps({
        A: box.wide(100).rest.high(40),
        B: box.wide(100).rest.high(40),
      }),
    }),
  });
  const two = layPage(Two, "Home", { wide: 400, high: 500 }, { skin: ROOMY });
  expect(two.place("A")).toEqual([10, 10, 185, 40]);
  expect(two.place("B")).toEqual([205, 10, 185, 40]);

  // Narrower than a card's 100px width: clamps cleanly to inner width (90 - 20 = 70) without overflow.
  const narrow = layPage(Cards, "Home", { wide: 90, high: 500 }, { skin: ROOMY });
  expect(narrow.place("A")).toEqual([10, 10, 70, 40]);
  expect(narrow.place("B")).toEqual([10, 60, 70, 60]);
});

it("flattens non-rest many tags beside sibling buttons with no gap when empty, and virtualizes 10,000 wrapped cards", () => {
  const Page = drawing({
    Home: screen({
      Tags: row.wraps({
        All: button("All"),
        Tag: button.many,
        Reset: button("Reset"),
      }),
      Recipes: row.wraps.rest.scrolls({
        Recipe: column.wide(120).rest.high(80).many({ Name: text }),
      }),
    }),
  });
  const makeValues = (tags: readonly string[], count: number): object => ({
    All: () => undefined,
    Tag: each(
      tags.map((id) => ({ id })),
      ({ id }) => ({ says: id, onPress: () => undefined }),
    ),
    Reset: () => undefined,
    Recipe: each(
      Array.from({ length: count }, (_, id) => ({ id })),
      ({ id }) => ({ Name: `Recipe ${id}` }),
    ),
  });
  // Empty Tag list leaves zero phantom gap between All and Reset.
  const empty = layPage(
    Page,
    "Home",
    { wide: 400, high: 500 },
    { skin: ROOMY, values: makeValues([], 5) },
  );
  const [allLeft = 0, , allWide = 0] = empty.place("All");
  expect(empty.place("Reset")[0]).toBe(allLeft + allWide + 10);
  expect(scrollWay(empty.find("Recipes"))).toBe(1);

  // 10,000 virtualized cards in 400px wide (ROOMY inner = 400 - 10 - 10 = 380, BAR = 10 => 370; 2 cols of 180 + gap 10):
  const long = layPage(
    Page,
    "Home",
    { wide: 400, high: 500 },
    { skin: ROOMY, values: makeValues(["Soup", "Bread and butter"], 3) },
  );
  const recipeCell = long.find("Recipe");
  expect(recipeCell.pitch).toBe(90);
  const virtualRuler: Ruler = {
    ...long.ruler,
    rows: (one, at) => (at === recipeCell.at ? 10_000 : long.ruler.rows(one, at)),
  };
  layOut(long.part, virtualRuler, { wide: 400, high: 500 });
  // 10,000 cards across 2 columns = 5,000 lines * 90 - 10 = 449,990px list height.
  expect(long.place("Recipe")[2]).toBe(370);
  expect(long.place("Recipe")[3]).toBe(449_990);
  const mounted = long.rowsAt(long.part, recipeCell.at);
  for (const [k, rowPart] of mounted.entries()) {
    rowPart.number = k;
    layOutRow(rowPart, virtualRuler, long.part, recipeCell.at);
  }
  expect([mounted[0]?.left, mounted[0]?.top, mounted[0]?.w[0]]).toEqual([0, 0, 180]);
  expect([mounted[1]?.left, mounted[1]?.top, mounted[1]?.w[0]]).toEqual([190, 0, 180]);
  expect([mounted[2]?.left, mounted[2]?.top, mounted[2]?.w[0]]).toEqual([0, 90, 180]);
});

it("shrinks clamped boxes and containers in rows, keeps intrinsic height, and lets clamped low table columns narrow", () => {
  // Clamped boxes keep intrinsic height (1 line for "Hi" with up to 3 lines) and cap at clamp lines.
  const clamped = lay({
    Bar: row({
      Menu: button.row({
        Label: text("Chats and more chats").lines(1),
        Icon: text("⌄"),
      }),
      Title: title("Weekend trip to the lighthouse").lines(1),
      Side: button("Settings"),
    }),
    Short: text("Hi").linesUpTo(3),
    Long: text("word ".repeat(30)).linesUpTo(3),
    Pair: row({
      A: text("a".repeat(30)).lines(1),
      B: text("b".repeat(15)).lines(1),
      Fixed: button("Go"),
    }),
    Field: field("Notes").lines(3),
  });
  expect(clamped.find("Label").clamp).toBe(1);
  expect(clamped.find("Menu").holdsClamp).toBe(true);
  expect(clamped.find("Menu").gives).toBe(true);
  expect(clamped.find("Icon").gives).toBe(false);
  expect(clamped.find("Side").gives).toBe(false);
  expect(clamped.find("Field").clamp).toBeUndefined();
  expect(clamped.find("Field").rolls).toBeDefined();

  // "Settings" (8 chars * 8 = 64px) and "⌄" (8px) keep their full natural width while Menu and Title shrink.
  expect(clamped.place("Side")[2]).toBe(64);
  expect(clamped.place("Icon")[2]).toBe(8);
  expect(clamped.place("Title")[2]).toBeLessThan(30 * 8);
  // Short "Hi" with up to 3 lines is 1 line high (20px), not 60px.
  expect(clamped.place("Short")[3]).toBe(20);
  // Multiple clamped siblings share the deficit proportionally to their bases while Fixed stays 16px.
  const narrow = layPage(
    drawing({
      Home: screen({
        Pair: row({
          A: text("a".repeat(30)).lines(1),
          B: text("b".repeat(15)).lines(1),
          Fixed: button("Go"),
        }),
      }),
    }),
    "Home",
    { wide: 196, high: 200 },
    { skin: BARE },
  );
  // Room 196 - Fixed(16) = 180 shared between 240 and 120 => 120 and 60!
  expect(narrow.place("Fixed")[2]).toBe(16);
  expect(narrow.place("A")[2]).toBeCloseTo(120, 1);
  expect(narrow.place("B")[2]).toBeCloseTo(60, 1);

  // In a low table row (high 30 < 2 * 20), a 1-line clamped column narrows while an unclamped column keeps natural width.
  const tab = layPage(
    drawing({
      Home: screen({
        Grid: table({
          Row: row.high(30)({
            Name: text("Weekend trip to the lighthouse").lines(1),
            When: text("Jan 2"),
          }),
        }),
      }),
    }),
    "Home",
    { wide: 140, high: 200 },
    { skin: BARE },
  );
  // When stays 40px (5 * 8), Name narrows to 100px (140 - 40) instead of forcing horizontal scroll at 240px.
  expect(tab.place("When")[2]).toBe(40);
  expect(tab.place("Name")[2]).toBe(100);
});
