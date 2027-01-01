// A page can show a part always in the same state. What one sees of that on a board stands in `states.test.ts`. This is about the rest:
// a field that is always wrong, others at the same board, what somebody pastes or writes, and what a server keeps.
import { describe, expect, it } from "vitest";
import { away } from "#board/away";
import { wrongSent } from "#board/check";
import { Copy } from "#board/copy";
import { MEANS } from "#board/fixture";
import { type Laid, layPage, numberOf, statesAt } from "#board/lay";
import { countBoardLetters } from "#board/limits";
import { tellBoard } from "#board/lines";
import { pasted } from "#board/paste";
import { Room } from "#board/room";
import type { Lies } from "#board/rows";
import { choose, hiddenBy, NO_STATES, seeing, type States, statesNow, tidied } from "#board/states";
import type { Change } from "#bones/act";
import { change } from "#bones/lines";
import { readText, writeText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { isWrong } from "#engine/given";

const read = (text: string): Tree => {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
};
const TEXT = `Home: screen, 390 x 844
  Side: same as Side

Welcome: screen, 390 x 844
  Side: same as Side, as signed out
Side
  Me: button, only in signed in
  Sign in: link, only in signed out
Card: 200 wide
  Go: button
`;
const TREE = read(TEXT);

it("has no state to choose for a box that always shows its part in one", () => {
  const now = ["Home.Side", "Welcome.Side"].map((path) => statesNow(TREE, NO_STATES, path));
  expect(now).toEqual([["signed in"], []]);
});

describe("a form that always shows its mistakes", () => {
  const FORM = read(`Page: screen
  Form: same as Form, as wrong
  Post: same as Mail, as wrong
  Post mistake: text "That's no address", for Post, only in wrong
Form
  Email label: text "E-mail", for Email
  Email: field
  Email mistake: text "That's no address", for Email, only in wrong
  Name: field
Mail: field`);
  const looking = (states: States, page = "Page"): Laid =>
    layPage(FORM, page, { ...MEANS, states });
  const isThere = ({ page, part }: Laid, path: string): boolean | undefined =>
    part.isThere[numberOf(page, path)];
  const isBad = ({ page, part }: Laid, path: string): boolean =>
    isWrong(part.given[numberOf(page, path)]);

  it("does so whatever one looks at, and only in fields that have a text for it", () => {
    const wrong = choose(FORM, NO_STATES, "Form.Email", "wrong");
    for (const states of [NO_STATES, wrong, choose(FORM, wrong, "Form.Email", undefined)]) {
      const laid = looking(states);
      expect(isThere(laid, "Page.Form.Email mistake")).toBe(true);
      const all = ["Page.Form.Email", "Page.Form.Name", "Page.Post"];
      expect(all.map((path) => isBad(laid, path))).toEqual([true, false, true]);
      // So nobody has to choose that, and no word for it stands at the field.
      expect(all.map((path) => statesAt(laid.part, numberOf(laid.page, path)))).toEqual([
        ...[undefined, undefined, undefined],
      ]);
    }
    expect(isThere(looking(NO_STATES, "Form"), "Form.Email mistake")).toBe(false);
    expect(isThere(looking(wrong, "Form"), "Form.Email mistake")).toBe(true);
  });
  it("needs no other state for whoever selects such a text", () => {
    expect(isThere(looking(NO_STATES), "Page.Post mistake")).toBe(true);
    expect(seeing(FORM, NO_STATES, "Page.Post mistake")).toBe(NO_STATES);
    expect(hiddenBy(FORM, NO_STATES, "Page.Post mistake")).toBeUndefined();
    expect(hiddenBy(FORM, NO_STATES, "Form.Email mistake")).toEqual({
      ...{ path: "Form.Email", to: "wrong" },
    });
  });
  it("forgets that somebody has looked at it like that before the page said so", () => {
    const { tree: usual } = change(FORM, "set Page.Post: as usual");
    const states = choose(usual, NO_STATES, "Page.Post", "wrong");
    expect(tidied(usual, states, { picked: "Mail" }).size).toBe(1);
    expect(tidied(FORM, states, { picked: "Mail" }).size).toBe(0);
  });
});

describe("two people at once", () => {
  /** The first one comes first. The other one has sent theirs by then, or only hears of it before that. */
  function meet(first: readonly Change[], second: readonly Change[], isLate = false): string {
    const room = new Room({ n: 0, text: TEXT, beside: {} }, () => 0);
    const copies = ["one", "other"].map((id) => new Copy(id, room.start()));
    [first, second].forEach((changes, k) => copies[k]?.make(changes));
    const early = isLate ? [] : copies.map((copy) => copy.next());
    for (const [k, copy] of copies.entries()) {
      const sent = isLate ? copy.next() : early[k];
      const { stroke, wrong = [] } = (sent && room.take(sent, { id: "x", name: "X" })) ?? {};
      if (stroke) {
        copies.forEach((one) => one.hear(stroke));
      } else if (sent) {
        copy.ack(sent.id, { wrong });
      }
    }
    const texts = [room.tree, ...copies.map(({ shown }) => shown)].map(writeText);
    expect(new Set(texts).size).toBe(1);
    return texts[0] ?? "";
  }
  const isCard: Change = { do: "set", box: "Welcome.Side", facts: { same: "Card" } };

  it("leave a page as it was when the part that it was to show goes in the same moment", () => {
    const gone = away(TREE, "Card").changes;
    const without = TEXT.replace(/Card: 200 wide\n {2}Go: button\n/, "");
    expect([meet(gone, [isCard]), meet(gone, [isCard], true)]).toEqual([without, without]);
  });
  it("leave it like that as well when that part was only to come, on a page that goes", () => {
    const gone = away(TREE, "Home").changes;
    const into = { name: "Bar", inside: [{ name: "In", onlyIn: "open" }] };
    const draw: Change = { do: "add", into: "Home", box: into };
    const shows = { do: "set", box: "Welcome.Side", facts: { same: "Home.Bar" } } as const;
    for (const isLate of [false, true]) {
      // It was to be seen in another state, or as usual.
      for (const show of [
        { ...shows, facts: { ...shows.facts, as: "open" } },
        { ...shows, not: ["as"] as const },
      ]) {
        expect(meet([], [draw, show], isLate)).toMatch(/Side: same as Home\.Bar(, as open)?\nSide/);
        expect(meet(gone, [draw, show], isLate)).toBe(TEXT.slice(TEXT.indexOf("Welcome")));
      }
    }
  });
  it("only keep a state that the other part knows as well", () => {
    expect(meet([], [isCard])).toContain("Side: same as Card\n");
    const draw: Change = {
      ...{ do: "add", into: "Card", box: { name: "Bye", onlyIn: "signed out" } },
    };
    expect(meet([], [draw, isCard])).toContain("Side: same as Card, as signed out\n");
  });
});

describe("what somebody pastes", () => {
  const lies = (tree: Tree): Lies => ({
    ...{ tree, places: new Map(), notes: [], sizeOf: () => ({ wide: 390, high: 844 }) },
  });
  const paste = (text: string, tree = TREE) =>
    pasted(lies(tree), text, { at: [-9000, -9000] }, () => "note");

  it("can show a part that stands further down in the same text, also in a state", () => {
    const made = paste(TEXT, { boxes: [], arrows: [] });
    const room = new Room({ n: 0, text: "", beside: {} }, () => 0);
    const changes = "changes" in made ? made.changes : [];
    room.take({ id: "a", page: "a", at: 0, changes }, { id: "x", name: "X" });
    expect(writeText(room.tree)).toBe(TEXT);
  });
  it("can be one line that says it of a page", () => {
    expect(paste("set Home.Side: as signed out")).toMatchObject({
      changes: [{ do: "set", box: "Home.Side", facts: { as: "signed out" } }],
    });
  });
  it("does nothing with a slip in the name of the state, and says so", () => {
    expect(paste("set Home.Side: as signed ou")).toEqual({
      says: 'Nothing is drawn, because of line 1, `set Home.Side: as signed ou`: nothing in "Side" is only in "signed ou". Did you mean "signed out"?',
    });
  });
  it("is told of a place that nobody knows, also when a line has such a slip", () => {
    const told = tellBoard(
      lies(TREE),
      "add Again: same as Side, as gone, below Nowhere",
      () => "n",
    );
    expect(told.wrong.map(({ what }) => what)).toEqual([expect.stringContaining("Nowhere")]);
  });
});

describe("a server", () => {
  it("takes one state or several, and nothing else", () => {
    const sent = (as: unknown): unknown => ({
      ...{ id: "a1", page: "a", at: 0 },
      changes: [{ do: "set", box: "Home.Side", facts: { as } }],
    });
    for (const as of ["signed out", ["signed out", "busy"], "“away”"]) {
      expect(wrongSent(sent(as)), JSON.stringify(as)).toBeUndefined();
    }
    for (const as of ["", "a, b", 5, null, [], ["busy"], ["busy", "busy"], ["busy", 5], {}]) {
      expect(wrongSent(sent(as)), JSON.stringify(as)).toBeDefined();
    }
  });
  it("counts them among the letters of a board", () => {
    const usual = read(TEXT.replace(", as signed out", ""));
    expect(countBoardLetters(TREE) - countBoardLetters(usual)).toBe("signed out".length);
  });
  it("has lost nothing of a board with a state that nobody has drawn yet", () => {
    const text = TEXT.replace("as signed out", "as gone");
    const room = new Room({ n: 0, text, beside: {} }, () => 0);
    expect(room.wrong).toEqual([]);
    expect(room.start()).toMatchObject({ text });
    expect(room.start()).not.toHaveProperty("original");
  });
});
