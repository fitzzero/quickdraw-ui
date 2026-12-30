// What the style sheet and the HTML of a page say about a table before its code comes. Then all of its rows share one grid.
import { expect, it } from "vitest";
import { button, column, type Drawn, drawing, each, row, screen, table, text } from "#draw/index";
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
