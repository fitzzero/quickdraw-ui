// Two people at the same box: one makes a part out of it, and the other one draws in it, renames it, or deletes its page.
// Whose stroke gets to the server first is up to the net, and nobody loses anything either way.
import { expect, it } from "vitest";
import { showThere } from "#board/alike";
import { Copy } from "#board/copy";
import { elsewhereOf, liftAll } from "#board/lift-all";
import { Room } from "#board/room";
import type { Change } from "#bones/act";
import { writeText } from "#bones/text";

type Whose = "mine" | "theirs";
const TEXT = `Home: screen
  Card: row
    Who: text "Ada"

Shop: screen
  Card: row
    Who: text "Ada"
`;
/** A board that two have open. */
class Table {
  readonly mine: Copy;
  readonly theirs: Copy;
  private readonly room = new Room({ n: 0, text: TEXT, beside: {} }, () => 0);
  constructor() {
    this.mine = new Copy("mine", this.room.start());
    this.theirs = new Copy("theirs", this.room.start());
  }
  /** All of it or nothing, as the board does it. */
  make(changes: readonly Change[]): void {
    expect(this.mine.make(changes, undefined, { whole: true }).wrong).toEqual([]);
  }
  /** Both send what they have, before either of them hears of the other. Whoever is refused can try once more. */
  meet(first: Whose): void {
    const pages = first === "mine" ? [this.mine, this.theirs] : [this.theirs, this.mine];
    for (let round = 0; round < 3; round++) {
      const all = pages.flatMap((page) => {
        const sent = page.next();
        return sent ? [{ page, sent }] : [];
      });
      for (const { page, sent } of all) {
        const { stroke, ...answer } = this.room.take(sent, { id: sent.page, name: sent.page });
        if (stroke) {
          pages.forEach((one) => one.hear(stroke));
        } else {
          page.ack(sent.id, answer);
        }
      }
    }
  }
  /** It's the same for everybody. */
  get text(): string {
    const all = [this.room.tree, this.mine.shown, this.theirs.shown].map(writeText);
    expect(new Set(all).size).toBe(1);
    return all[0] ?? "";
  }
}
const shop = (
  card = `  Card: row
    Who: text "Ada"
`,
): string => `\nShop: screen\n${card}`;
const part = (name = "Card", more = ""): string => `${name}: row\n  Who: text "Ada"\n${more}`;

it.each<[does: string, theirs: Change, first: Whose | "whoever", text: string]>([
  [
    "draws in it",
    { do: "add", into: "Home.Card", box: { name: "Theirs", high: 56 } },
    "whoever",
    `Home: screen\n  Card: same as Card\n${shop()}${part("Card", "  Theirs: 56 high\n")}`,
  ],
  [
    "gives it another name",
    { do: "rename", box: "Home.Card", name: "Person" },
    "whoever",
    `Home: screen\n  Card: same as Person\n${shop()}${part("Person")}`,
  ],
  [
    "gives its page another name",
    { do: "rename", box: "Home", name: "Start" },
    "whoever",
    `Start: screen\n  Card: same as Card\n${shop()}${part()}`,
  ],
  ["deletes its page", { do: "remove", box: "Home" }, "theirs", shop().trimStart()],
  // The part is on the board already.
  ["deletes its page", { do: "remove", box: "Home" }, "mine", shop().trimStart() + part()],
  ["deletes it", { do: "remove", box: "Home.Card" }, "theirs", `Home: screen\n${shop()}`],
  [
    "draws a page with the name of the part",
    { do: "add", box: { name: "Card", kind: "screen" } },
    "theirs",
    `Home: screen\n  Card: same as Card 2\n${shop()}${part("Card 2")}\nCard: screen\n`,
  ],
])("somebody else %s while I make a part of it: %j, %s first", (_, theirs, first, text) => {
  for (const one of first === "whoever" ? (["mine", "theirs"] as const) : [first]) {
    const table = new Table();
    table.make(liftAll(table.mine.shown, ["Home.Card"]).changes);
    table.theirs.make([theirs]);
    table.meet(one);
    expect(table.text, `${one} first`).toBe(text);
    // I take back what I have done. What they have done is still there.
    table.mine.undo();
    table.meet("mine");
    expect(table.text).not.toContain("same as");
  }
});

it("leaves their page alone when they draw in it while I let it show the part", () => {
  const table = new Table();
  table.make(liftAll(table.mine.shown, ["Home.Card"]).changes);
  table.meet("mine");
  const show = (): void => {
    const all = elsewhereOf(table.mine.shown, ["Card"]);
    table.make(showThere(table.mine.shown, all).changes);
  };
  show();
  table.theirs.make([
    { do: "set", box: "Shop.Card.Who", facts: { words: "Ben" } },
    { do: "add", into: "Shop.Card", box: { name: "Theirs", high: 56 } },
  ]);
  table.meet("theirs");
  const theirs = shop(`  Card: row\n    Who: text "Ben"\n    Theirs: 56 high\n`);
  expect(table.text).toBe(`Home: screen\n  Card: same as Card\n${theirs}${part()}`);
  // By now, it isn't the same any more, so nobody asks about it.
  expect(elsewhereOf(table.mine.shown, ["Card"])).toEqual([]);
});
