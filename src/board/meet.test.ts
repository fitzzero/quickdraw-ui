// Two hands at a row that nobody drew. It goes once it's empty, but never with a box in it that somebody
// else has just drawn there. Whose stroke gets to the server first is up to the net.
import { expect, it } from "vitest";
import type { Change } from "#bones/act";
import { change } from "#bones/change";
import { writeText } from "#bones/text";
import { clear } from "#board/clear";
import { Copy } from "#board/copy";
import { drop } from "#board/drop";
import { layFirst } from "#board/fixture";
import { follow } from "#board/follow";
import { land } from "#board/land";
import { Room } from "#board/room";

type Whose = "mine" | "theirs";
const HEAD = `Page: screen, 390 x 844\n  Head: title "Settings"\n`;

/** A board that two have open. */
class Table {
  readonly mine: Copy;
  readonly theirs: Copy;
  private readonly room: Room;

  constructor(text: string) {
    this.room = new Room({ n: 0, text: HEAD + text, beside: {} }, () => 0);
    this.mine = new Copy("mine", this.room.start());
    this.theirs = new Copy("theirs", this.room.start());
  }
  /** Both send what they have, before either of them hears of the other. Returns what couldn't be done. */
  meet(first: Whose): readonly string[] {
    const pages = first === "mine" ? [this.mine, this.theirs] : [this.theirs, this.mine];
    const all = pages.flatMap((page) => {
      const sent = page.next();
      return sent ? [{ page, sent }] : [];
    });
    return all.flatMap(({ page, sent }) => {
      const { stroke, wrong } = this.room.take(sent, { id: sent.page, name: sent.page });
      if (stroke) {
        pages.forEach((one) => one.hear(stroke));
      } else {
        page.ack(sent.id, { wrong });
      }
      return wrong;
    });
  }
  /** What stands below the title. It's the same for everybody. */
  get text(): string {
    const all = [this.room.tree, this.mine.shown, this.theirs.shown].map(writeText);
    expect(new Set(all).size).toBe(1);
    return (all[0] ?? "").slice(HEAD.length);
  }
}
const drawInto = (page: Copy): void => {
  const place = { after: "Page.Row.Bar" };
  page.make([{ do: "add", into: "Page.Row", box: { name: "Theirs", high: 56 }, place }]);
};

it.each<[first: Whose, text: string, again: string]>([
  [
    "theirs",
    `  "Go": button\n  Bar: 200 x 56\n  Row: row\n    Theirs: 56 high\n`,
    `  Row: row\n    Bar: 200 x 56\n    Theirs: 56 high\n    "Go": button\n`,
  ],
  [
    "mine",
    `  "Go": button\n  Bar: 200 x 56\n  Theirs: 56 high\n`,
    `  Row: row\n    Bar: 200 x 56\n    "Go": button\n  Theirs: 56 high\n`,
  ],
])("keeps their box while I empty the row, when %s comes first", (first, text, again) => {
  const table = new Table(`  Row: row\n    Bar: 200 x 56\n    "Go": button\n`);
  const { mine, theirs } = table;
  const hand = { at: [60, 42], rect: { x: 30, y: 20, wide: 60, high: 44 }, slack: 10 } as const;
  mine.make(drop(layFirst(mine.shown), { box: "Page.Row.Go", ...hand })?.changes ?? []);
  expect(writeText(mine.shown)).toBe(`${HEAD}  "Go": button\n  Bar: 200 x 56\n`);
  drawInto(theirs);
  expect(table.meet(first)).toEqual([]);
  expect(table.text).toBe(text);
  mine.undo();
  table.meet("mine");
  expect(table.text).toBe(again);
});

it.each<[first: Whose, text: string]>([
  ["theirs", "  Row: row\n    Theirs: 56 high\n  Bar: 200 x 56\n"],
  ["mine", "  Bar: 200 x 56\n  Theirs: 56 high\n"],
])("keeps their box while I take back what made the row, when %s comes first", (first, text) => {
  const table = new Table("  Bar: 200 x 56\n");
  const { mine, theirs } = table;
  const pull = { from: [224, 48], to: [376, 102], slack: 10 } as const;
  mine.make(land(layFirst(mine.shown), pull)[0]?.changes ?? []);
  table.meet("mine");
  expect(table.text).toBe("  Row: row\n    Bar: 200 x 56\n    Box: rest\n");
  mine.undo();
  drawInto(theirs);
  expect(table.meet(first)).toEqual([]);
  expect(table.text).toBe(text);
});

it("takes a box away once when both do that, and none that has the same name", () => {
  const table = new Table(`  Row: row\n    "Save": button\n    "Go": button\n  "Save": button\n`);
  for (const page of [table.mine, table.theirs]) {
    const gone: Change = { do: "remove", box: "Page.Row.Save" };
    page.make([gone, ...clear(change(page.shown, [gone]).tree, "Page.Row")]);
  }
  expect(table.meet("mine")).toEqual(['no box is called "Page.Row.Save"']);
  expect(table.text).toBe(`  "Go": button\n  "Save": button\n`);
});

it("knows where everything goes that was meant for a row that is gone", () => {
  const moved = new Map([
    ["Page.Row.Bar", "Page.Bar"],
    ["Page.Row", "Page."],
  ]);
  const place = { after: "Page.Row.Bar" };
  const theirs: readonly Change[] = [
    { do: "add", into: "Page.Row", box: { name: "Column" }, place },
    { do: "move", box: "Page.Row.Bar", into: "Page.Row.Column" },
    { do: "rename", box: "Page.Row", name: "Buttons" },
  ];
  expect(theirs.map((one) => follow(one, moved))).toEqual([
    { do: "add", into: "Page", box: { name: "Column" }, place: { after: "Page.Bar" } },
    { do: "move", box: "Page.Bar", into: "Page.Column" },
    // It's gone, and nothing else gets that name.
    { do: "rename", box: "Page.Row", name: "Buttons" },
  ]);
});
