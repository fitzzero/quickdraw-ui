// What a table is made of, and where its columns stand. The browser does the same by its own rules, and browser/same.spec.ts
// holds the two together with random tables.
import { describe, expect, it } from "vitest";
import {
  box,
  button,
  column,
  type Drawn,
  drawing,
  each,
  field,
  row,
  same,
  screen,
  table,
  text,
} from "#draw/index";
import { BARE, type Fixture, layPage } from "#engine/fixture";
import type { Part } from "#engine/given";
import { larger, type Skin } from "#skin/skin";

const PHONE = { wide: 400, high: 800 };
/** With 5 pixels of room in everything that holds others, and 10 between what is in there. */
const roomy = { pad: 5, gap: 10 };
const ROOMY: Skin = { ...BARE, kinds: { screen: roomy, row: roomy, column: roomy } };
interface Lay {
  readonly values?: unknown;
  readonly skin?: Skin;
  readonly wide?: number;
}
const lay = (
  boxes: Record<string, Drawn>,
  { values, skin = BARE, wide = 400 }: Lay = {},
): Fixture =>
  layPage(drawing({ Home: screen(boxes as never) }), "Home", { ...PHONE, wide }, { skin, values });
const atOf = ({ list }: Part, name: string): number =>
  list.cells.find(({ box: { name: own } }) => own === name)?.at ?? -1;
/** Where some boxes of a row begin, and how wide each of them is. */
const spans = (part: Part, ...names: readonly string[]): readonly unknown[] =>
  names.map((name) => {
    const at = atOf(part, name);
    return part.isThere[at] ? [part.x[at], part.w[at]] : undefined;
  });
/** Where a box begins from above, and how high it is. */
const heights = ({ x: _x, y, h, ...part }: Part, name: string): readonly unknown[] => {
  const at = atOf(part as Part, name);
  return [y[at], h[at]];
};
const rowsOf = ({ part, rowsAt, find }: Fixture, name = "Run"): readonly Part[] =>
  rowsAt(part, find(name).at);

type Run = Readonly<Record<string, unknown>>;
const runs = (...all: readonly Run[]): unknown => ({
  Run: each(
    all.map((one, id) => ({ id, ...one })),
    ({ id: _id, ...one }) => one,
  ),
});
const cells = { Name: text, Best: text };
const heads = { NameHead: text("Name"), BestHead: text("Best") };
const RUNS = { Runs: table({ Heads: row(heads), Run: row.many(cells) }) };
const ADA = { Name: "Ada", Best: "1,204 m" };
const GRACE = { Name: "Grace Hopper", Best: "9 m" };

describe("how wide a column is", () => {
  it("gives each column the room that its widest words want, in all rows", () => {
    const page = lay(RUNS, { values: runs(ADA, GRACE) });
    // 12 letters and 7 of them, each 8 pixels wide.
    const columns = [
      [0, 96],
      [96, 56],
    ];
    expect(spans(page.part, "NameHead", "BestHead")).toEqual(columns);
    expect(rowsOf(page).map((one) => spans(one, "Name", "Best"))).toEqual([columns, columns]);
  });

  it("takes a number from the head, also for a longer word, and all that is left for the rest", () => {
    const Heads = row({ NameHead: text("Name").rest, BestHead: text("Best").wide(40) });
    const page = lay(
      { Runs: table({ Heads, Run: row.many(cells) }) },
      { values: runs(ADA, GRACE) },
    );
    expect(rowsOf(page).map((one) => spans(one, "Name", "Best"))).toEqual([
      [
        [0, 360],
        [360, 40],
      ],
      [
        [0, 360],
        [360, 40],
      ],
    ]);
  });

  it("puts the words of a head at the side that it says, in a column of the width that it says", () => {
    const Heads = row({ NameHead: text("Name").rest, BestHead: text("Best").wide(90).at("right") });
    const Run = row.many({ Name: text, Best: text.at("right") });
    const page = lay({ Runs: table({ Heads, Run }) }, { values: runs(ADA) });
    // Both end where the column does, and each is as wide as its words.
    expect(spans(page.part, "BestHead")).toEqual([[368, 32]]);
    expect(spans(rowsOf(page)[0] as Part, "Name", "Best")).toEqual([
      [0, 310],
      [344, 56],
    ]);
  });

  it("takes them from the first row that says something, where there is no head", () => {
    const Run = row.many({ Name: text.rest, Best: text.wide(90) });
    const Sum = row({ All: text("In all"), Meters: text("1,213 m").wide(10) });
    const page = lay({ Runs: table({ Run, Sum }) }, { values: runs(ADA) });
    expect(spans(page.part, "All", "Meters")).toEqual([
      [0, 310],
      [310, 10],
    ]);
    expect(spans(rowsOf(page)[0] as Part, "Name", "Best")).toEqual([
      [0, 310],
      [310, 90],
    ]);
  });

  it("shares what is left evenly among those that take the rest", () => {
    const Heads = row({ NameHead: text("Name").rest, BestHead: text("Best").rest });
    const page = lay({ Runs: table({ Heads, Run: row.many(cells) }) }, { values: runs(GRACE) });
    expect(spans(page.part, "NameHead", "BestHead")).toEqual([
      [0, 200],
      [200, 200],
    ]);
  });

  it("counts the room around rows and boxes, and lets nothing stand in it", () => {
    const Group = column({ Run: row.many(cells) });
    const page = lay(
      { Runs: table({ Heads: row(heads), Group }) },
      { values: runs(ADA), skin: ROOMY },
    );
    // The page, the table, the group and the row have 5 each. So the head has that much more before its first word.
    const [one] = rowsOf(page);
    const { left = 0 } = one ?? {};
    expect(spans(page.part, "NameHead", "BestHead")).toEqual([
      [20, 32],
      [62, 56],
    ]);
    const group = page.place("Run")[0] ?? 0;
    expect([group + left, spans(one as Part, "Name", "Best")]).toEqual([
      15,
      [
        [5, 32],
        [47, 56],
      ],
    ]);
  });

  it("gives a box that is only there in a state the same column, whether it's there or not", () => {
    const Run = row.many({
      Name: text,
      Done: text("Done").onlyIn("done"),
      Wait: button("Wait a bit").onlyIn("open"),
      Best: text,
    });
    const values = runs({ ...ADA, is: "done" }, { ...ADA, is: "open", Wait: () => undefined }, ADA);
    const page = lay({ Runs: table({ Run }) }, { values });
    const [done, open, neither] = rowsOf(page) as [Part, Part, Part];
    expect(spans(done, "Done", "Wait", "Best")).toEqual([[24, 80], undefined, [104, 56]]);
    expect(spans(open, "Done", "Wait", "Best")).toEqual([undefined, [24, 80], [104, 56]]);
    expect(spans(neither, "Name", "Best")).toEqual([
      [0, 24],
      [104, 56],
    ]);
  });

  it("hears how wide a column is from the box in its head that is there, and not from one in another state", () => {
    const Heads = row({
      Short: button("Boat").onlyIn("short"),
      Long: button("Boat").rest.onlyIn("long"),
      BestHead: text("Best").wide(60),
    });
    const lines = (is: string): unknown => ({
      ...(runs(ADA) as object),
      Heads: { is, Short: () => undefined, Long: () => undefined },
    });
    const Runs = { Runs: table({ Heads, Run: row.many(cells) }) };
    const long = lay(Runs, { values: lines("long") });
    expect(spans(long.part, "Short", "Long", "BestHead")).toEqual([undefined, [0, 340], [340, 60]]);
    expect(spans(rowsOf(long)[0] as Part, "Name", "Best")).toEqual([
      [0, 340],
      [340, 60],
    ]);
    // The other one says nothing. So its column is as wide as the widest thing in it, which is "Boat".
    const short = lay(Runs, { values: lines("short") });
    expect(spans(short.part, "Short", "Long", "BestHead")).toEqual([[0, 32], undefined, [32, 60]]);
  });

  it("leaves a column as wide as its head says while nobody is in that", () => {
    const Heads = row({ NameHead: text("Name"), BestHead: text("Best").wide(90).onlyIn("open") });
    const page = lay(
      { Runs: table({ Heads, Run: row.many({ Name: text, Best: text, All: text }) }) },
      { values: { ...(runs({ ...ADA, All: "1" }) as object), Heads: { is: null } } },
    );
    expect(spans(page.part, "BestHead")).toEqual([undefined]);
    expect(spans(rowsOf(page)[0] as Part, "Best", "All")).toEqual([
      [32, 90],
      [122, 8],
    ]);
  });

  it("makes no room for a column that nobody is in", () => {
    const Run = row.many({ Name: text, Late: text("Late").onlyIn("late"), Best: text });
    const page = lay({ Runs: table({ Run }) }, { values: runs(ADA), skin: ROOMY });
    expect(spans(rowsOf(page)[0] as Part, "Name", "Best")).toEqual([
      [5, 24],
      [39, 56],
    ]);
  });
});

describe("a table with too little room", () => {
  const LONG = { Name: "Grace Brewster Murray Hopper of New York", Best: "1,204 m" };

  it("lets the words go on in a new line, and all of the row gets higher", () => {
    const page = lay(RUNS, { values: runs(LONG, ADA), wide: 200 });
    const [long, ada] = rowsOf(page) as [Part, Part];
    // 40 letters in 144 pixels are three lines.
    expect([spans(long, "Name", "Best"), heights(long, "Name")]).toEqual([
      [
        [0, 144],
        [144, 56],
      ],
      [0, 60],
    ]);
    expect([long.top, ada.top]).toEqual([0, 60]);
    expect(heights(long, "Run")).toEqual([0, 60]);
  });

  it("gets no column narrower than its longest word, and is wider than the page then", () => {
    const page = lay(RUNS, { values: runs({ Name: "Pneumonoultramicroscopic", Best: "1,204 m" }) });
    expect(spans(page.part, "NameHead", "BestHead")[1]).toEqual([192, 56]);
    const narrow = lay(RUNS, {
      ...{ values: runs({ Name: "Pneumonoultramicroscopic", Best: "1,204 m" }), wide: 100 },
    });
    // "1,204" and "m" can stand below each other.
    expect(spans(rowsOf(narrow)[0] as Part, "Name", "Best")).toEqual([
      [0, 192],
      [192, 40],
    ]);
    expect([narrow.place("Runs")[2], narrow.part.w[atOf(narrow.part, "Heads")]]).toEqual([
      100, 232,
    ]);
  });

  it("only lets words give way in a cell with others, and never a button", () => {
    const Run = row.many({
      Who: row({ Name: text, Ask: button("Ask them") }),
      Best: text.wide(100),
    });
    const page = lay(
      { Runs: table({ Run }) },
      { values: runs({ ...LONG, Ask: () => undefined }), wide: 244 },
    );
    // "Brewster" has 64, and the button all of its 64.
    expect(spans(rowsOf(page)[0] as Part, "Name", "Ask")).toEqual([
      [0, 80],
      [80, 64],
    ]);
  });
});

describe("columns from code", () => {
  const Days = {
    Heads: row({ Who: text("Who"), Day: text.many }),
    Run: row.many({ Name: text, Hours: text.many, All: text }),
  };
  const week = (days: readonly string[], ...all: readonly (readonly string[])[]): unknown => ({
    Day: each(
      days.map((id) => ({ id })),
      ({ id }) => id,
    ),
    ...(runs(
      ...all.map((hours) => ({
        ...{ Name: "Ada", All: "40" },
        Hours: each(
          hours.map((says, id) => ({ id, says })),
          ({ says }) => says,
        ),
      })),
    ) as object),
  });
  const named = (part: Part, name: string, rowsAt: Fixture["rowsAt"]): readonly unknown[] => {
    const at = atOf(part, name);
    return rowsAt(part, at).map(({ left, w }) => [(part.x[at] ?? 0) + left, w[0]]);
  };

  it("gives each of them a column, in all rows, and what stands behind them goes along", () => {
    const page = lay(
      { Runs: table(Days) },
      { values: week(["Mon", "Tuesday"], ["8", "7 and a half"], ["8"]) },
    );
    expect(named(page.part, "Day", page.rowsAt)).toEqual([
      [24, 24],
      [48, 96],
    ]);
    const [both, one] = rowsOf(page) as [Part, Part];
    expect(named(both, "Hours", page.rowsAt)).toEqual([
      [24, 24],
      [48, 96],
    ]);
    expect(named(one, "Hours", page.rowsAt)).toEqual([[24, 24]]);
    expect([spans(both, "All"), spans(one, "All")]).toEqual([[[144, 16]], [[144, 16]]]);
  });
});

describe("what a table is", () => {
  const listIn = (boxes: Record<string, Drawn>): Fixture => lay(boxes, { values: runs(ADA) });

  it("is one only with something in it, and never a button", () => {
    expect(
      listIn(RUNS)
        .find("Runs")
        .table?.rows.map(({ isHead }) => isHead),
    ).toEqual([true, false]);
    expect(lay({ Runs: table({}) }, { values: {} }).find("Runs").table).toBeUndefined();
  });

  it("has no head when its first row is one of many", () => {
    const page = listIn({ Runs: table({ Run: row.many(cells) }) });
    expect(page.find("Runs").table?.rows.map(({ isHead }) => isHead)).toEqual([false]);
  });

  it("puts all that comes after its head into a box of its own, which scrolls alone", () => {
    const Runs = table.rest.scrolls({ Heads: row(heads), Run: row.many(cells) });
    const all = Array.from({ length: 60 }, () => ADA);
    const page = lay({ Runs }, { values: runs(...all) });
    const { part } = page;
    const below = part.list.cells.find(({ isBelow }) => isBelow);
    expect([part.h[atOf(part, "Runs")], heights(part, "Heads")]).toEqual([800, [0, 20]]);
    expect([part.y[below?.at ?? -1], part.h[below?.at ?? -1]]).toEqual([20, 780]);
    expect(below?.box.scrolls).toBe(true);
    // Its scroll bar stands beside the rows, and the head leaves the same room for it.
    expect(spans(part, "Heads")).toEqual([[0, 400]]);
    expect(rowsOf(page)[0]?.w[0]).toBe(390);
  });

  it("leaves all the room to what the head stands in, when the drawing says so", () => {
    const Rows = column({ Run: row.many(cells) });
    const high = ({ part }: Fixture, name: string): unknown => part.h[atOf(part, name)];
    const inTable = { Runs: table.rest({ Above: column.rest({ Heads: row(heads) }), Rows }) };
    const page = lay(inTable, { values: runs(ADA, ADA) });
    expect([high(page, "Above"), high(page, "Rows")]).toEqual([760, 40]);
  });

  it("keeps the height of its head in a row that is too low for all rows, also where it stands at the bottom", () => {
    const Heads = row({ NameHead: text("Name"), More: column.scrolls({ Words: text.high(200) }) });
    const Runs = table.at("bottom").scrolls({ Heads, Run: row.many(cells) });
    const all = Array.from({ length: 60 }, () => ADA);
    const { part } = lay({ Line: row.rest({ Runs }) }, { values: runs(...all) });
    expect([part.h[atOf(part, "Runs")], heights(part, "Heads")]).toEqual([800, [0, 200]]);
  });

  it("goes by what one sees of it on a page that always shows it in one state", () => {
    const Body = column({
      Wide: row.many.onlyIn("many")(cells),
      Heads: row.onlyIn("few")(heads),
      Run: row.many.onlyIn("few")(cells),
      Foot: row.onlyIn("many")({ More: text("More") }),
    });
    const Runs = table.rest.scrolls({ Body });
    const all = { Few: { Run: (runs(ADA, GRACE) as { Run: unknown }).Run } };
    const page = layPage(
      drawing({ Home: screen({ Few: same("Runs").as("few") }), Runs }),
      ...["Home", PHONE, { skin: BARE, values: all }],
    );
    const few = page.find("Few");
    expect([few.table?.rows.map(({ isHead }) => isHead), few.scrolls]).toEqual([
      ...[[true, false], true],
    ]);
    // So its head stays where it is, and only what is below that scrolls.
    const below = page.part.list.cells.filter(({ isBelow }) => isBelow);
    expect(below.map(({ up }) => page.part.list.cells[up]?.box.name)).toEqual(["Body"]);
  });

  it("is as if nobody had drawn any state where a page always shows all of them", () => {
    const team = { Heads: row(heads), One: row(cells) };
    const others = { Two: row(cells), Three: row(cells) };
    const all = drawing({
      Home: screen({ Runs: same("Runs").as("team").as("others") }),
      Plain: screen({ Runs: table({ Team: column(team), Others: column(others) }) }),
      Runs: table({
        Team: column.onlyIn("team")(team),
        Others: column.onlyIn("others")(others),
      }),
    });
    // So none of the two is there instead of the other one, and the first one is the head.
    const [home, plain] = ["Home", "Plain"].map((name) => {
      const { cells: own } = layPage(all, name, PHONE, { skin: BARE }).part.list;
      return own.slice(1).map(({ box: one, isBelow = false, up }) => [one.name, isBelow, up]);
    });
    expect(home).toEqual(plain);
  });

  it("lets a row stand in a column of any other box, which is no table then", () => {
    const page = listIn({ Others: column({ Run: row.many(cells) }) });
    expect(page.find("Run").rows?.cells[0]?.lined).toBeUndefined();
  });

  it("widens what a head says with larger letters", () => {
    const Heads = row({ NameHead: text("Name").wide(100), BestHead: text("Best") });
    const page = lay(
      { Runs: table({ Heads, Run: row.many(cells) }) },
      { values: runs(ADA), skin: larger(BARE, 2) },
    );
    expect(spans(page.part, "NameHead", "BestHead")[0]).toEqual([0, 200]);
  });

  it("keeps a field and a box in its column, also when they say how wide they are", () => {
    const Run = row.many({ Name: field.wide(50), Mark: box.wide(20) });
    const Heads = row({ NameHead: text("Name").wide(80), MarkHead: text("Mark") });
    const page = lay({ Runs: table({ Heads, Run }) }, { values: runs({}) });
    expect(spans(rowsOf(page)[0] as Part, "Name", "Mark")).toEqual([
      [0, 50],
      [80, 20],
    ]);
  });
});
