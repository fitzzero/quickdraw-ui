// What a screen reader hears of a table: that it's one, its rows, its heads and its cells, how the rows are sorted, and which one
// somebody has chosen.
import { describe, expect, it } from "vitest";
import {
  button,
  choice,
  column,
  drawing,
  each,
  fill,
  type Filled,
  picture,
  row,
  screen,
  table,
  text,
  tick,
  title,
} from "#draw/index";
import { bones } from "#skin/bones";
import { withoutNames } from "#skin/skin";
import { write } from "#twin/write";

const nothing = (): void => undefined;
/** Each element that says anything: what it is, something about itself, or its words. */
function heard(page: Filled): readonly string[] {
  const { body } = write(page, withoutNames(bones));
  const said: string[] = [];
  for (const [, tag = "", about = "", words = ""] of body.matchAll(/<(\w+)([^>]*)>([^<]*)/g)) {
    const role = / role="([^"]*)"/.exec(about)?.[1];
    const aria = [...about.matchAll(/ (aria-[a-z]+="[^"]*")/g)].map(([, one = ""]) => one);
    const isKnown = /^(?:button|a|h\d)$/.test(tag);
    const own = [role ?? (isKnown ? tag : ""), ...aria, words === "" ? "" : `'${words}'`];
    if (own.some((one) => one !== "")) {
      said.push(own.filter((one) => one !== "").join(" "));
    }
  }
  return said;
}
const Harbour = drawing({
  Harbour: screen({
    Boats: table({
      Head: row({ "By name": button("Boat"), Night: text.many, Fee: text("Paid") }),
      Boat: row.many({
        Name: title,
        Watch: text.many,
        Paid: text("Yes").onlyIn("paid"),
        Ask: button("Ask").onlyIn("due"),
      }),
    }),
  }),
});
const NIGHTS = ["Mon", "Tue"];
interface Boat {
  /** Its name. */
  readonly id: string;
  readonly isPaid: boolean;
}
const harbourWith = (boats: readonly Boat[]): Filled =>
  fill(Harbour, "Harbour", {
    "By name": { onPress: nothing, sorted: "down" },
    Night: each(NIGHTS, (night) => night),
    Boat: each(boats, ({ id, isPaid }) => ({
      ...{ is: isPaid ? "paid" : "due", Name: id, on: isPaid, onPress: nothing },
      ...{ Watch: each(NIGHTS, (night) => `${night} Ada`), Ask: nothing },
    })),
  });

describe("a table", () => {
  it("has rows, heads and cells, and says how it's sorted and what is chosen", () => {
    const page = harbourWith([
      { id: "Nordlys", isPaid: true },
      { id: "Heron", isPaid: false },
    ]);
    expect(heard(page)).toEqual([
      'table aria-label="Boats"',
      "row",
      // A button is one itself. So the cell is around it, and that one says which way the rows are sorted.
      'columnheader aria-sort="descending"',
      "button",
      "'Boat'",
      "columnheader",
      "'Mon'",
      "columnheader",
      "'Tue'",
      "columnheader",
      "'Paid'",
      'row aria-current="true"',
      // A title in a row is no heading of the page.
      "cell 'Nordlys'",
      "cell",
      "'Mon Ada'",
      "cell",
      "'Tue Ada'",
      "cell",
      "'Yes'",
      "button 'Ask'",
      "row",
      "cell 'Heron'",
      "cell",
      "'Mon Ada'",
      "cell",
      "'Tue Ada'",
      "cell",
      "'Yes'",
      "button 'Ask'",
    ]);
  });
  it("hears it from the head that is there, when a column has another one in each state", () => {
    const Both = drawing({
      Both: screen({
        Runs: table({
          Head: row({
            Who: text("Who"),
            Since: button("Since").onlyIn("open"),
            Until: button("Until").onlyIn("closed"),
          }),
          Run: row.many({ Name: text, Day: text }),
        }),
      }),
    });
    const sortedIn = (is: "open" | "closed"): readonly string[] =>
      heard(
        fill(Both, "Both", {
          Head: is,
          Since: { onPress: nothing, sorted: "up" },
          Until: { onPress: nothing, sorted: "down" },
          Run: each(["Ada"], (one) => ({ Name: one, Day: "3 May" })),
        }),
      ).filter((one) => one.startsWith("columnheader"));
    expect(sortedIn("open")).toEqual(["columnheader", 'columnheader aria-sort="ascending"']);
    expect(sortedIn("closed")).toEqual(["columnheader", 'columnheader aria-sort="descending"']);
  });
  it("only counts its rows when some of them aren't there, and never the columns of a head", () => {
    const Long = drawing({
      Long: screen({
        Runs: table.high(300).scrolls({
          Head: row({ Night: text.many }),
          Run: row.many.high(40)({ Watch: text.many }),
          Sum: row({ All: text("All") }),
        }),
      }),
    });
    const longWith = (count: number): Filled =>
      fill(Long, "Long", {
        Night: each(NIGHTS, (night) => night),
        Run: each(
          Array.from({ length: count }, (_, id) => ({ id })),
          () => ({ Watch: each(NIGHTS, (night) => night) }),
        ),
      });
    const aboutRows = (page: Filled): readonly string[] =>
      heard(page).filter((one) => /aria-row/.test(one));
    expect(aboutRows(longWith(20))).toEqual([]);
    const said = aboutRows(longWith(400));
    // All 400, the head and the sum.
    expect(said[0]).toBe('table aria-label="Runs" aria-rowcount="402"');
    expect(said.slice(1, 4)).toEqual([
      'row aria-rowindex="1"',
      'row aria-rowindex="2"',
      'row aria-rowindex="3"',
    ]);
    expect(said.at(-1)).toBe('row aria-rowindex="402"');
    expect(said.slice(1).every((one) => one.startsWith("row "))).toBe(true);
  });
  it("is called like its box, unless that is only one that puts others in order", () => {
    const Two = drawing({
      Two: screen({
        Runs: table({ Run: row({ Who: text("Ada"), Face: picture }) }),
        "Column 2": table({ "Run 2": row({ "Who 2": text("Ben") }) }),
        List: column({ Item: row.many({ What: text }) }),
      }),
    });
    const said = heard(
      fill(Two, "Two", {
        Face: { src: null, says: "Ada" },
        Item: each(["One"], (one) => ({ What: one, on: true })),
      }),
    );
    expect(said.filter((one) => /^table\b/.test(one))).toEqual([
      'table aria-label="Runs"',
      "table",
    ]);
    // It's the same in any other list.
    expect(said.filter((one) => /aria-current/.test(one))).toHaveLength(1);
  });
  it("wraps an open choice and a tick in a cell of their own", () => {
    const Roster = drawing({
      Roster: screen({
        Crew: table({
          Head: row({
            Who: text("Who"),
            Shift: text("Shift"),
            Gear: text("Gear"),
            Ready: text("Ready"),
          }),
          Sailor: row({
            Name: text("Ada"),
            Watch: choice("Day", "Night").row,
            Kit: choice("Lamp", "Rope").column.several,
            Here: tick("Here"),
          }),
        }),
      }),
    });
    const page = fill(Roster, "Roster", {
      Watch: { value: "Day", options: ["Day", "Night"], onChoose: nothing },
      Kit: { value: ["Lamp"], options: ["Lamp", "Rope"], onChoose: nothing },
      Here: { on: true, onToggle: nothing },
    });
    expect(heard(page)).toEqual([
      'table aria-label="Crew"',
      "row",
      "columnheader",
      "'Who'",
      "columnheader",
      "'Shift'",
      "columnheader",
      "'Gear'",
      "columnheader",
      "'Ready'",
      "row",
      "cell 'Ada'",
      "cell",
      'radiogroup aria-label="Watch"',
      "'Day'",
      "'Night'",
      "cell",
      'group aria-label="Kit"',
      "'Lamp'",
      "'Rope'",
      "cell",
      "'Here'",
    ]);
  });
});
