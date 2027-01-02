// What the style sheet and the HTML of a page say about a table before its code comes. Then all of its rows share one grid.
import { expect, it } from "vitest";
import {
  button,
  column,
  type Drawn,
  drawing,
  each,
  row,
  screen,
  table,
  text,
  title,
} from "#draw/index";
import { BARE, type Fixture, layPage } from "#engine/fixture";
import type { Skin } from "#skin/skin";
import { filledBy, linedIn, type RowsAt, rulesOf, sharedStyle } from "#twin/table";

/** With 5 pixels of room in everything that holds others. */
const roomy = { pad: 5, gap: 0 };
const ROOMY: Skin = { ...BARE, kinds: { row: roomy, column: roomy } };
const lay = (Runs: Drawn, values: unknown): Fixture =>
  layPage(
    drawing({ Home: screen({ Runs } as never) }),
    "Home",
    { wide: 400, high: 800 },
    { skin: ROOMY, values },
  );
const Run = row.many({ Name: text });
const runs = { Run: each([1], () => ({ Name: "Ada" })) };

it("says how wide a column is by the box in its head that is there", () => {
  const Heads = row({
    Short: button("Boat").wide(50).onlyIn("short"),
    Long: button("Boat").wide(240).onlyIn("long"),
  });
  const [none, tracks] = [
    () => undefined,
    (is: string): string => {
      const page = lay(table({ Heads, Run }), {
        ...{ ...runs, Heads: { is, Short: none, Long: none } },
      });
      const rowsAt: RowsAt = (part, { at }) => page.rowsAt(part, at);
      const cell = page.find("Runs");
      const filled = filledBy([...linedIn(page.part, cell, rowsAt)], rowsAt);
      return sharedStyle(page.part, cell, filled).replace(/var\(--qd-w\d+,(\d+px)\)/, "$1");
    },
  ];
  expect(["short", "long"].map(tracks)).toEqual([
    "--qd-cols:50px minmax(0,1fr)",
    "--qd-cols:240px minmax(0,1fr)",
  ]);
});

it("leaves room for the bar of the rows, also when something that is no row scrolls before them", () => {
  const Rows = column.high(100).scrolls({ Run });
  const Note = column.high(40).scrolls({ Words: text("Hello") });
  /** The boxes of a table that have their scroll bar in the track for it. */
  const barsIn = (inside: Record<string, Drawn>): readonly string[] => {
    const { part, find } = lay(table(inside as never), runs);
    const rules = rulesOf(part.list, find("Runs"));
    const found = rules.matchAll(/\.b(\d+)>\.v::after\{content:"";grid-area:1\/-2\/2\/-1\}/g);
    return [...found].map(
      ([, id]) => part.list.cells.find((one) => one.id === Number(id))?.box.name ?? "",
    );
  };
  // These rows scroll in a box with some room of its own. So their bar doesn't stand at the edge of the table, where the other one is.
  const Group = column({ Rows });
  expect(barsIn({ Group })).toEqual(["Rows"]);
  expect(barsIn({ Note, Group })).toEqual(["Rows"]);
});

it("gives clamped padded/button columns (and isRowList columns) their minimum box floor in sharedStyle", () => {
  const skin: Skin = {
    ...ROOMY,
    kinds: {
      ...ROOMY.kinds,
      button: { pad: [8, 12], wide: 44 },
      title: { pad: [0, 14] },
    },
  };
  const layWith = (Runs: Drawn, values: unknown): Fixture =>
    layPage(
      drawing({ Home: screen({ Runs } as never) }),
      "Home",
      { wide: 400, high: 800 },
      { skin, values },
    );
  const noop = (): void => undefined;
  const Head = row({
    Btn: button("Superlonglabel").lines(1),
    Pad: title("Heading").lines(1),
    Next: text("Next"),
  });
  const Item = row.many({
    RowBtn: button("Anotherlonglabel").lines(1),
    RowPad: title("Row heading").lines(1),
    RowNext: text("Val"),
  });
  const page = layWith(table({ Head, Item }), {
    Btn: noop,
    Item: each([1], () => ({ RowBtn: noop })),
  });
  const rowsAt: RowsAt = (part, { at }) => page.rowsAt(part, at);
  const cell = page.find("Runs");
  const tracks = sharedStyle(
    page.part,
    cell,
    filledBy([...linedIn(page.part, cell, rowsAt)], rowsAt),
  );
  // Button floor = max(wide 44, padX*2 24) = 44px; padded title floor = padX*2 = 28px; unclamped text = min-content.
  expect(tracks).toBe(
    "--qd-cols:minmax(44px,max-content) 0px minmax(28px,max-content) 0px minmax(min-content,max-content) minmax(0,1fr)",
  );

  // Dynamic columns inside an isRowList inherit the clamped item floor too.
  const DynHead = row({
    DynCols: button("Tag").lines(1).many,
    Tail: text("End"),
  });
  const dynPage = layWith(table({ DynHead }), {
    DynCols: each([1, 2], () => noop),
  });
  const dynRowsAt: RowsAt = (part, { at }) => dynPage.rowsAt(part, at);
  const dynCell = dynPage.find("Runs");
  const dynTracks = sharedStyle(
    dynPage.part,
    dynCell,
    filledBy([...linedIn(dynPage.part, dynCell, dynRowsAt)], dynRowsAt),
  );
  expect(dynTracks).toContain(
    "--qd-cols:minmax(44px,max-content) 0px minmax(44px,max-content) 0px minmax(min-content,max-content)",
  );
});

it("keeps white-space:pre in low rows while allowing fitting clamp > 1 cells to wrap", () => {
  const skin: Skin = {
    ...ROOMY,
    kinds: {
      ...ROOMY.kinds,
      text: { words: { line: 16 } },
    },
  };
  const LowRow = row.high(46)({
    Fit: text("Two short lines").linesUpTo(2),
    Tall: text("Three lines do not fit").linesUpTo(3),
  });
  const page = layPage(
    drawing({ Home: screen({ Runs: table({ LowRow }) }) }),
    "Home",
    { wide: 400, high: 800 },
    { skin },
  );
  const grid = page.find("Runs");
  const fit = page.find("Fit");
  const tall = page.find("Tall");
  const low = page.find("LowRow");
  const rules = rulesOf(page.part.list, grid);
  expect(rules).toContain(
    `.b${grid.id}[data-grid] .b${low.id} .b${fit.id}>.in{white-space:pre-wrap}`,
  );
  expect(rules).not.toContain(`.b${tall.id}>.in{white-space:pre-wrap}`);
  const rowsAt: RowsAt = (part, { at }) => page.rowsAt(part, at);
  const tracks = sharedStyle(
    page.part,
    grid,
    filledBy([...linedIn(page.part, grid, rowsAt)], rowsAt),
  );
  expect(tracks).toBe(
    "--qd-cols:minmax(0px,max-content) 0px minmax(min-content,max-content) minmax(0,1fr)",
  );
});
