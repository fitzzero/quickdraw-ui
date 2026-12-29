// What somebody sees who comes to a board and has pressed nothing yet. It's what each box is there for, and never an error.
//
// "Beside something that is always there, one sees the first of two states or more" sounds right as well. These drawings
// are here because it isn't: a sign-in card would tell everybody that something has failed.
import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { oddTree, withSame } from "#board/drawings";
import { Dice } from "#board/robot";
import { alwaysThere, newState, NO_STATES, statesNow } from "#board/states";
import { partOf } from "#bones/address";
import { change } from "#bones/change";
import { needs } from "#bones/needs";
import { readText } from "#bones/text";
import { type Box, entries, type Tree } from "#bones/tree";
import OneChat from "../../drawings/one-chat";

const treeOf = (text: string): Tree => {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
};
/** The state that each of these boxes shows by itself, or that it shows none. */
type Usual = Readonly<Record<string, string | undefined>>;
function expectUsual(tree: Tree, usual: Usual): void {
  const found = Object.keys(usual).map((path) => [path, statesNow(tree, NO_STATES, path)[0]]);
  expect(Object.fromEntries(found)).toEqual(usual);
}

it("shows the rows of a list, with its title, and also when the words for an empty one stand above them", () => {
  const tree = treeOf(`Garden: screen, 390 x 844
  Titled
    Head: title "Plants"
    Plant: row, many, only in there
      Name: text
    Hint: text "No plants yet.", only in empty
  Late
    Hint: text "No plants yet.", only in empty
    Plant: row, many, only in there
      Name: text
  Slow
    Gray line: 72 high, many, only in loading
    Plant: link, many, only in there
  Photos
    Head: title "Photos"
    Photo: picture, many, only in there
    Sorry: text "They didn't load.", only in failed
  Alone
    Head: title "Plants"
    Plant: link, many, only in there
`);
  const all = ["Titled", "Late", "Slow", "Photos", "Alone"];
  expectUsual(tree, Object.fromEntries(all.map((name) => [`Garden.${name}`, "there"])));
});

it("shows what was in a box before somebody gave it another state, whatever that is", () => {
  const before = treeOf(`Page: screen, 390 x 844
  Head: title "Plants"
  Body: text "They grow."
  Sorry: text "They don't grow."
`);
  const { changes = [] } = newState(before, "Page", "Failed") ?? {};
  // The title stands there in both of them.
  const { tree } = change(before, [...changes, ...alwaysThere("Page.Head")]);
  expectUsual(tree, { Page: "filled" });
  const { tree: later } = change(tree, [
    { do: "set", box: "Page.Sorry", facts: { onlyIn: "failed" } },
    { do: "move", box: "Page.Sorry", place: "first" },
  ]);
  expectUsual(later, { Page: "filled" });
});

it("shows nothing beside rows that are always there", () => {
  // "refused" and "empty" are for messages that are there anyway.
  expectUsual(OneChat, {
    ...{ "Chat page.Main.Messages": undefined, "Chats page.Main.List": "filled" },
    ...{ "Chat page.Details": "moderator", "Chat page": undefined },
  });
});

it("shows the first state when nothing is always there, also when it only says something", () => {
  // The gray line stands beside what one sees of a profile. Its rows are no rows.
  const tree = treeOf(`Profile: screen, 390 x 844
  Row: row, only in seen
    My name: title "Ada"
    Edit: button
  My email: text "ada@example.com", only in seen
  Column: only in editing
    New name: field
  Gray line: 22 high, many, only in loading
Rights: screen, 390 x 844
  Table: only in there
    Right: row, many
      Name: text
  Gray row: 40 high, many, only in loading
  Nothing: text "No rights yet.", only in empty
Game: screen, 390 x 844
  Wait: text "Loading…", only in loading
  Why not: text, only in failed
`);
  expectUsual(tree, { Profile: "seen", Rights: "there", Game: "loading" });
});

it("shows the first of several states that stand for each other beside something else", () => {
  const tree = treeOf(`Page: screen, 1280 x 800, row
  Side: 200 wide
  Feed: rest, only in signed in
  Hello: rest, only in signed out
Goodbye: 300 wide
  Question: title
  Forever: text "Nobody can bring it back.", only in mine
  Others: text, only in with others
  Owner: text, only in somebody else's
  "Delete": button, only in mine
  Keep: button "Keep it", only in mine
  "Leave": button, only in somebody else's
  "Stay": button, only in somebody else's
  Failed: text "That didn't work. Try again.", only in wrong
Person: row
  Called: text, rest
  Is: text, only in fixed
  May: button, only in guest
  Off: button, 44 wide, row, only in guest
    Cross: text "×", middle
`);
  expectUsual(tree, { Page: "signed in", Goodbye: "mine", Person: "guest" });
});

it("never shows an error by itself, and opens nothing that lies on top", () => {
  const tree = treeOf(`Sign in: screen, 1280 x 800
  Card: 400 wide, middle
    Welcome: title "Welcome"
    Cancelled: text "You have cancelled that.", only in cancelled
    Failed: text "That didn't work. Try again.", only in failed
    Ways in
      Go: button "Go on", only in ready
      Wait: picture, 40 x 40, only in loading
Frame: screen, 1280 x 800, row
  Side: 280 wide
  Main: rest
  Menu: over Side, bottom left, only in signed in
    Leave: button "Sign out"
  Lost: text "Connection lost", over Frame, bottom, only in offline
Form: screen, 390 x 844
  Name: field "Name"
  Taken: text "That name is taken", only in taken
  More: only in more
    Age: field "Age"
  Go: button "Go"
Quiet: screen, 390 x 844
  Name: field "Name"
  More: only in more
    Age: field "Age"
`);
  expectUsual(tree, {
    ...{ "Sign in.Card": undefined, "Sign in.Card.Ways in": "ready", Frame: undefined },
    // Two of them stand for each other, as far as anybody can tell. One alone is an addition.
    ...{ Form: "more", Quiet: undefined },
  });
});

it("shows no state by itself that code isn't asked for in a page that runs", () => {
  let [shown, borrowed] = [0, 0];
  for (let seed = 1; seed <= 200; seed++) {
    const dice = new Dice(seed);
    const tree = withSame(dice, oddTree(dice));
    for (const { path, box } of entries(tree)) {
      const [state] = statesNow(tree, NO_STATES, path);
      if (state !== undefined) {
        expect(needs(tree, path).states, `seed ${seed}: ${path}`).toContain(state);
        shown += 1;
        // In some, only a part that is used again knows that state.
        borrowed += box.inside && box.inside.every(({ onlyIn }) => onlyIn !== state) ? 1 : 0;
      }
    }
  }
  expect(shown).toBeGreaterThan(500);
  expect(borrowed).toBeGreaterThan(50);
});

it("adds nothing to what is always there on the 30 pages of an app", () => {
  const { tree } = readText(readFileSync(new URL("app.txt", import.meta.url), "utf8"));
  const whole = (box: Box): Box => ({ ...partOf(tree, box), ...box });
  const beside = entries(tree).filter(({ box }) => {
    const solid = (box.inside ?? []).map(whole).filter(({ over }) => over === undefined);
    const states = solid.filter(({ onlyIn }) => onlyIn !== undefined);
    return states.length > 0 && states.length < solid.length;
  });
  expect(beside).toHaveLength(20);
  expect(beside.flatMap(({ path }) => statesNow(tree, NO_STATES, path))).toEqual([]);
});
