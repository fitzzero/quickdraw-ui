import { expect, it } from "vitest";
import { cut } from "#board/cut";
import { drop } from "#board/drop";
import { MEANS } from "#board/fixture";
import { land } from "#board/land";
import { type Laid, layPage, numberOf, pathOf, rectOf, statesAt } from "#board/lay";
import { waysToSay } from "#board/labels";
import { inHand } from "#web/board/in-hand";
import type { Rect } from "#board/rect";
import {
  alwaysThere,
  choose,
  followed,
  givenFor,
  hiddenBy,
  lookingAfter,
  nearestSeen,
  newState,
  NO_STATES,
  seeing,
  type States,
  tidied,
} from "#board/states";
import type { Change } from "#bones/act";
import { entryAt, find } from "#bones/address";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import { statesIn, type Tree } from "#bones/tree";

const treeOf = (text: string): Tree => {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
};
/** The tree after these changes. Its text can be read again, and one step back it's what it was before. */
function done(tree: Tree, changes: readonly Change[]): Tree {
  const { tree: after, wrong, did } = change(tree, changes);
  expect(wrong).toEqual([]);
  expect(readText(writeText(after)).tree).toEqual(after);
  const back = [...did].reverse().flatMap((one) => one.back);
  expect(writeText(change(after, back).tree)).toBe(writeText(tree));
  return after;
}
const looking = (tree: Tree, states: States, page = tree.boxes[0]?.name ?? ""): Laid =>
  layPage(tree, page, { ...MEANS, states });
/** The names of all that is to be seen. */
const seen = ({ page, part }: Laid): readonly string[] =>
  page.cells.filter(({ at }) => part.isThere[at]).map(({ box }) => box.name);
const rectAt = ({ page, part }: Laid, path: string): Rect => rectOf(part, numberOf(page, path));

const LIST = `Page: screen, 390 x 844
  List
    One: 60 high
    Two: 60 high
  Foot: 40 high`;
const STATES = `Page: screen, 390 x 844
  List
    Head: title
    One: 60 high, only in filled
    Gray: 60 high, only in loading
    Hint: text, only in empty`;

// --- a first state, a second one, and always there

it("calls what is in a box filled as soon as it can look another way", () => {
  const { state, changes } = newState(treeOf(LIST), "Page.List", "Empty") ?? {};
  expect(state).toBe("empty");
  const after = done(treeOf(LIST), changes ?? []);
  expect(writeText(after)).toBe(`Page: screen, 390 x 844
  List
    One: 60 high, only in filled
    Two: 60 high, only in filled
  Foot: 40 high
`);
  // Nothing is in the new one yet. So nobody but this window knows it.
  const states = choose(after, NO_STATES, "Page.List", "empty");
  expect(seen(looking(after, states))).toEqual(["Page", "List", "Foot"]);
  expect(seen(looking(after, NO_STATES))).toEqual(["Page", "List", "One", "Two", "Foot"]);
});
it("needs no changes for another one after that", () => {
  const tree = treeOf(STATES);
  expect(newState(tree, "Page.List", "Not sent")).toEqual({ state: "not sent", changes: [] });
  // Whoever types one that is there already means that one.
  expect(newState(tree, "Page.List", " LOADING ")).toEqual({ state: "loading", changes: [] });
  expect(newState(treeOf("Page: screen\n  List"), "Page.List", "empty")?.changes).toEqual([]);
});
it("leaves alone what lies on top, because that comes in any state", () => {
  const tree = treeOf("Page: screen\n  List\n  Ask: over Page\n    Go: button");
  expect(newState(tree, "Page", "empty")?.changes).toEqual([
    { do: "set", box: "Page.List", facts: { onlyIn: "filled" } },
  ]);
});
it("makes a name of whatever somebody types", () => {
  const nameOf = (words: string): string | undefined =>
    newState(treeOf(LIST), "Page.List", words)?.state;
  expect(nameOf("  Not   sent. ")).toBe("not sent");
  expect(nameOf('a/b: "c" -> d')).toBe("a b c d");
  expect([nameOf(""), nameOf(" ... ")]).toEqual([undefined, undefined]);
  // Rows are what somebody means who names the first one like that. So those get it, and nothing is empty.
  expect(nameOf("Filled")).toBe("filled");
});
it("says that something is always there", () => {
  const after = done(treeOf(STATES), alwaysThere("Page.List.One"));
  expect(entryAt(after, "Page.List.One")?.box).toEqual({ name: "One", high: 60 });
  const states = choose(after, NO_STATES, "Page.List", "empty");
  expect(seen(looking(after, states))).toEqual(["Page", "List", "Head", "One", "Hint"]);
});

// --- what one looks at

it("shows the usual state until somebody chooses another one, or none of them", () => {
  const tree = treeOf(STATES);
  const { box } = find(tree, "List");
  expect(statesIn(box.inside ?? [])).toEqual(["filled", "loading", "empty"]);
  expect(seen(looking(tree, NO_STATES))).toEqual(["Page", "List", "Head", "One"]);
  const states = choose(tree, NO_STATES, "Page.List", "loading");
  expect(seen(looking(tree, states))).toEqual(["Page", "List", "Head", "Gray"]);
  const none = choose(tree, states, "Page.List", undefined);
  expect(seen(looking(tree, none))).toEqual(["Page", "List", "Head"]);
  // One goes on looking at none of them, whatever one does next. And whoever finds a box in one of them sees that.
  expect(tidied(tree, none, { picked: "Page" })).toBe(none);
  expect(seeing(tree, none, "Page.List.Head")).toBe(none);
  expect(hiddenBy(tree, none, "Page.List.One")).toEqual({ path: "Page.List", to: "filled" });
  expect(hiddenBy(tree, NO_STATES, "Page.List.One")).toBeUndefined();
  expect(seen(looking(tree, seeing(tree, none, "Page.List.Hint")))).toContain("Hint");
  // Without its title nothing would be left, so the first state shows. And without states, nobody chooses any.
  const bare = done(tree, [{ do: "remove", box: "Page.List.Head" }]);
  expect(seen(looking(bare, none))).toEqual(["Page", "List", "One"]);
  expect(tidied(treeOf("Page: screen\n  List\n    Head: title"), none, { picked: "Page" })).toEqual(
    NO_STATES,
  );
});
it("keeps nothing for somebody who sees what everybody sees", () => {
  const tree = treeOf(`Page: screen, 390 x 844
  Name: field "Name"
  Taken: text "That name is taken", only in taken`);
  const states = choose(tree, NO_STATES, "Page", "taken");
  expect(seen(looking(tree, states))).toEqual(["Page", "Name", "Taken"]);
  expect(choose(tree, states, "Page", undefined)).toEqual(NO_STATES);
});
it("keeps a switch with states of its own and a mistake out of wrong by default", () => {
  const tree = treeOf(`Page: screen, 390 x 844
  Agree: switch "Agree"
    Label: text "Yes"
    Wait: text "Saving...", only in loading
    Slow: text "Still saving...", only in loading, only in slow
  Mistake: text "Pick this", for Agree, only in wrong`);
  const laid = looking(tree, NO_STATES);
  expect(seen(laid)).toEqual(["Page", "Agree", "Label"]);
  expect(statesAt(laid.part, numberOf(laid.page, "Page.Agree"))).toEqual({
    is: undefined,
    states: ["loading", "slow", "wrong"],
    canBeNone: true,
  });
  expect(hiddenBy(tree, NO_STATES, "Page.Mistake")).toEqual({ path: "Page.Agree", to: "wrong" });
  expect(seen(looking(tree, choose(tree, NO_STATES, "Page.Agree", "loading")))).toEqual([
    "Page",
    "Agree",
    "Label",
    "Wait",
  ]);
  expect(seen(looking(tree, choose(tree, NO_STATES, "Page.Agree", "slow")))).toEqual([
    "Page",
    "Agree",
    "Label",
    "Wait",
    "Slow",
  ]);
  const wrong = choose(tree, NO_STATES, "Page.Agree", "wrong");
  expect(seen(looking(tree, wrong))).toEqual(["Page", "Agree", "Label", "Mistake"]);
  expect(choose(tree, wrong, "Page.Agree", undefined)).toEqual(NO_STATES);

  // When every drawn child has onlyIn, usualIn picks the first drawn state rather than wrong.
  const onlyStates = treeOf(`Page: screen, 390 x 844
  Agree: switch "Agree"
    Wait: text "Saving...", only in loading
    Slow: text "Still saving...", only in loading, only in slow
  Mistake: text "Pick this", for Agree, only in wrong`);
  expect(seen(looking(onlyStates, NO_STATES))).toEqual(["Page", "Agree", "Wait"]);
  expect(seen(looking(onlyStates, choose(onlyStates, NO_STATES, "Page.Agree", "wrong")))).toEqual([
    "Page",
    "Agree",
    "Mistake",
  ]);

  // A single non-message state beside always-there content stays an addition even with a mistake.
  const addition = treeOf(`Page: screen, 390 x 844
  Agree: switch "Agree"
    Label: text "Yes"
    Icon: picture, 16 x 16, only in loading
  Mistake: text "Pick this", for Agree, only in wrong`);
  const added = looking(addition, NO_STATES);
  expect(seen(added)).toEqual(["Page", "Agree", "Label"]);
  expect(statesAt(added.part, numberOf(added.page, "Page.Agree"))).toEqual({
    is: undefined,
    states: ["loading", "wrong"],
    canBeNone: true,
  });

  // A shared switch with states of its own starts out of wrong and enters wrong per instance.
  const shared = treeOf(`Page: screen, 390 x 844
  First: same as Toggle
  First mistake: text "First is wrong", for First, only in wrong
  Second: same as Toggle
  Second mistake: text "Second is wrong", for Second, only in wrong
Toggle: switch "Toggle"
  Label: text "Yes"
  Wait: text "Saving...", only in loading
  Slow: text "Still saving...", only in loading, only in slow`);
  expect(seen(looking(shared, NO_STATES))).toEqual(["Page", "First", "Label", "Second", "Label"]);
  expect(seen(looking(shared, choose(shared, NO_STATES, "Page.First", "wrong")))).toEqual([
    "Page",
    "First",
    "Label",
    "First mistake",
    "Second",
    "Label",
  ]);
});
it("knows a new state until somebody turns to another box", () => {
  const tree = treeOf(STATES);
  const of = (states: States): unknown =>
    givenFor(find(tree, "List").box.inside ?? [], states.get("Page.List"));
  const news = choose(tree, NO_STATES, "Page.List", "refused");
  const states = choose(tree, news, "Page.List", "filled");
  const all = ["filled", "loading", "empty"];
  expect(of(states)).toMatchObject({ is: "filled", states: [...all, "refused"] });
  expect(tidied(tree, states, { picked: undefined })).toBe(states);
  expect(tidied(tree, states, { picked: "Page.List.One" })).toBe(states);
  const later = tidied(tree, states, { picked: "Page" });
  expect(of(later)).toEqual({ is: "filled", states: all, canBeNone: true });
  expect(tidied(tree, news, { picked: "Page" })).toEqual(NO_STATES);
  // One that has nothing in it yet can go again, and whoever wanted none of them still sees none.
  const none = choose(tree, news, "Page.List", undefined);
  expect(of(none)).toMatchObject({ is: undefined, states: [...all, "refused"] });
  expect([...tidied(tree, none, { picked: "Page" })]).toEqual([["Page.List", { is: null }]]);
  // Nobody looks at a box that is gone.
  expect(tidied(treeOf("Page: screen"), states, { picked: undefined })).toEqual(NO_STATES);
});
it("forgets a new state once somebody has taken the first one back", () => {
  const back = { picked: "Page.List", isUndone: true };
  const tree = treeOf(LIST);
  const states = choose(tree, NO_STATES, "Page.List", "empty");
  expect(tidied(tree, states, back)).toEqual(NO_STATES);
  // But whoever takes back the first box that they drew in there goes on in there.
  const other = treeOf(STATES.replace("    Hint: text, only in empty", ""));
  const still = choose(other, NO_STATES, "Page.List", "empty");
  expect(tidied(other, still, back)).toBe(still);
  const bare = treeOf("Page: screen\n  List");
  const first = choose(bare, NO_STATES, "Page.List", "empty");
  expect(tidied(bare, first, back)).toBe(first);
});
it("keeps room in a state in which nothing is yet, so that one can draw there", () => {
  const tree = done(treeOf(LIST), newState(treeOf(LIST), "Page.List", "empty")?.changes ?? []);
  const laid = looking(tree, choose(tree, NO_STATES, "Page.List", "empty"));
  expect(rectAt(laid, "Page.List").high).toBe(72);
  expect(rectAt(laid, "Page.Foot").y).toBe(12 + 72 + 10);
});
it("shows a state that is nothing but something on top", () => {
  const tree = treeOf(`Page: screen
  One: only in filled
  Note: text "Connection lost", over Page, bottom, only in offline
  Menu: over Page, only in filled`);
  expect(seen(looking(tree, NO_STATES))).toEqual(["Page", "One"]);
  const states = choose(tree, NO_STATES, "Page", "offline");
  expect(seen(looking(tree, states))).toEqual(["Page", "Note"]);
});

// --- finding a box

const MENU = treeOf(`Page: screen
  Bar: row
    Sign in: link, only in signed out
    Me: link, only in signed in
  List
    One: only in filled
      Name: title
    Hint: text, only in empty
  Menu: over Page, only in signed in
    Leave: link
  Hello: only in signed in`);

it("shows whatever it takes to see a box", () => {
  expect(seeing(MENU, NO_STATES, "Page.List.One.Name")).toBe(NO_STATES);
  const states = seeing(MENU, NO_STATES, "Page.List.Hint");
  expect([...states]).toEqual([["Page.List", { is: "empty" }]]);
  expect([...seeing(MENU, states, "Page.List.One.Name")]).toEqual([
    ["Page.List", { is: "filled" }],
  ]);
  // Something on top belongs to a state, too.
  expect([...seeing(MENU, NO_STATES, "Page.Menu.Leave")]).toEqual([["Page", { is: "signed in" }]]);
  // And a menu to its button.
  const tree = treeOf(`Page: screen
  List
    Row: 60 high, only in filled
    Hint: only in empty
      More: button
  Menu: over Page, below More
    Leave: link
`);
  expect([...seeing(tree, NO_STATES, "Page.Menu.Leave")]).toEqual([["Page.List", { is: "empty" }]]);
});
it("knows what one still sees when something is in another state", () => {
  const states = choose(MENU, NO_STATES, "Page.List", "empty");
  expect(nearestSeen(MENU, states, "Page.List.One.Name")).toBe("Page.List");
  expect(nearestSeen(MENU, states, "Page.List.Hint")).toBe("Page.List.Hint");
  expect(nearestSeen(MENU, NO_STATES, "Page.Menu.Leave")).toBe("Page");
});

// --- two states at once

const SLOW = treeOf(`Page: screen, 390 x 844
  List
    Row: 60 high, many, only in filled
    Gray: 60 high, many, only in loading
    Slow: text "The server is slow", only in loading, only in slow
    Hint: text, only in empty`);
const LISTS = ["Page", "List"];
it("shows whatever needs two states together with what needs one of them, as on a page that runs", () => {
  const shows = (is: string): readonly string[] =>
    seen(looking(SLOW, choose(SLOW, NO_STATES, "Page.List", is)));
  expect(shows("loading")).toEqual([...LISTS, "Gray"]);
  expect(shows("slow")).toEqual([...LISTS, "Gray", "Slow"]);
  const { page, part } = looking(SLOW, choose(SLOW, NO_STATES, "Page.List", "slow"));
  const given = statesAt(part, numberOf(page, "Page.List"));
  expect(given).toMatchObject({ is: "slow", with: ["loading"] });
  // Both words are lit, and a press on the other one shows that one alone.
  const [all = []] = given ? waysToSay(given) : [];
  expect(all.map(({ words, isOn, turn }) => [words, isOn, turn?.isShown])).toEqual([
    ...[
      ["filled", false, undefined],
      ["loading", true, undefined],
    ],
    ...[
      ["slow", true, true],
      ["empty", false, undefined],
    ],
  ]);
});
it("finds a box that needs two states, and sees one that needs only one of them already", () => {
  const states = seeing(SLOW, NO_STATES, "Page.List.Slow");
  expect([...states]).toEqual([["Page.List", { is: "slow" }]]);
  expect(seeing(SLOW, states, "Page.List.Gray")).toBe(states);
  expect(seen(looking(SLOW, seeing(SLOW, states, "Page.List.Hint")))).toEqual([...LISTS, "Hint"]);
  // Where each of them also stands alone, it says both.
  const tree = treeOf(`Page: screen
  New: text, only in unread
  Quiet: text, only in muted
  Both: text, only in unread, only in muted`);
  const both = seeing(tree, NO_STATES, "Page.Both");
  expect([...both]).toEqual([["Page", { is: "muted", with: ["unread"] }]]);
  expect(seen(looking(tree, both))).toEqual(["Page", "New", "Quiet", "Both"]);
  expect(tidied(tree, both, { picked: "Page.New" })).toBe(both);
  // Somebody else calls one of them something else. The other one still holds.
  const loud = { do: "set", facts: { onlyIn: "loud" } } as const;
  const later = done(done(tree, [{ ...loud, box: "Page.New" }]), [{ ...loud, box: "Page.Both" }]);
  expect(seen(looking(later, both))).toEqual(["Page", "Quiet"]);
});
it("draws into both of them, and keeps what lies on top of them", () => {
  const laid = looking(SLOW, choose(SLOW, NO_STATES, "Page.List", "slow"));
  const { x, y, wide } = rectAt(laid, "Page.List");
  const pull = { from: [x + 14, y + 74], to: [x + wide - 14, y + 90], slack: 9 } as const;
  const [first] = land(laid, pull);
  const box = first?.changes.find((one) => one.do === "add");
  expect(box?.do === "add" && box.box.onlyIn).toEqual(["loading", "slow"]);
  const tree = treeOf(`Page: screen
  Row: 60 high, only in filled
  Gray: 60 high, only in loading
  Slow: text, over Page, bottom, only in loading, only in slow`);
  const shows = (is: string): readonly string[] =>
    seen(looking(tree, choose(tree, NO_STATES, "Page", is)));
  expect([shows("loading"), shows("slow")]).toEqual([
    ["Page", "Gray"],
    ["Page", "Gray", "Slow"],
  ]);
});

// --- parts used again, and other addresses

it("shows in a part used again what one looks at in that part", () => {
  const tree = treeOf(`Phone: screen
  Side: same as Page.Side
  Nav: same as Phone.Side
Page: screen
  Side
    List
      One: only in filled
      Hint: text, only in empty`);
  const phone = looking(tree, choose(tree, NO_STATES, "Page.Side.List", "empty"));
  expect(seen(phone)).toEqual(["Phone", "Side", "List", "Hint", "Nav", "List", "Hint"]);
  const at = numberOf(phone.page, "Phone.Nav.List");
  const states = ["filled", "empty"];
  // One chooses it in the part itself, and not here.
  expect(statesAt(phone.part, at)).toEqual({
    is: "empty",
    states,
    canBeNone: false,
    isAgain: true,
  });
});
it("knows the state of a box that has it from the part it repeats", () => {
  const tree = treeOf(`Phone: screen
  Column
    Main: same as Page.Main
    Gone: same as Page.Gone
Page: screen
  Main: only in open
    Name: title
  Gone: text, only in deleted`);
  const { page, part } = looking(tree, NO_STATES);
  const at = numberOf(page, "Phone.Column");
  expect(statesAt(part, at)).toMatchObject({ is: "open", states: ["open", "deleted"] });
  expect(seen(looking(tree, NO_STATES))).toEqual(["Phone", "Column", "Main", "Name"]);
  const states = seeing(tree, NO_STATES, "Phone.Column.Gone");
  expect(seen(looking(tree, states))).toEqual(["Phone", "Column", "Gone"]);
});

// --- a part that a page always shows in one state

const SIDE = `Welcome: screen
  Side: same as Side, as signed out
Home: screen
  Side: same as Side
Side
  User
    Me: button, only in signed in
    Sign in: link, only in signed out
    Wait: text, only in loading
  Chats
    Chat: link, only in filled
    Hint: text, only in empty
`;
it("goes on showing it like that, whatever somebody looks at in the part itself", () => {
  const tree = treeOf(SIDE);
  const isAsEver = (states: States): void => {
    const { page, part } = looking(tree, states);
    expect(seen({ page, part } as Laid).slice(0, 4)).toEqual([
      "Welcome",
      "Side",
      "User",
      "Sign in",
    ]);
    // There is nothing to choose, so no word for a state stands at that box either.
    expect(statesAt(part, numberOf(page, "Welcome.Side.User"))).toBeUndefined();
  };
  isAsEver(NO_STATES);
  expect(seen(looking(tree, NO_STATES, "Home"))).toContain("Me");
  for (const state of ["signed in", "loading", "in a new one"]) {
    const states = choose(tree, NO_STATES, "Side.User", state);
    isAsEver(states);
    expect(seen(looking(tree, states, "Home"))).not.toContain("Sign in");
  }
  // All else in there still does as one looks at it.
  const states = choose(tree, NO_STATES, "Side.Chats", "empty");
  expect(seen(looking(tree, states))).toEqual([
    ...["Welcome", "Side", "User", "Sign in", "Chats", "Hint"],
  ]);
});
it("shows it as usual once nobody draws that state any more, and like before after a step back", () => {
  const tree = treeOf(SIDE);
  const { tree: after, did } = change(tree, [{ do: "remove", box: "Side.User.Sign in" }]);
  expect(seen(looking(after, NO_STATES))).toEqual([
    ...["Welcome", "Side", "User", "Me", "Chats", "Chat"],
  ]);
  expect(statesAt(looking(after, NO_STATES).part, 2)).toMatchObject({ is: "signed in" });
  const { tree: back } = change(after, did[0]?.back ?? []);
  expect(back).toEqual(tree);
  expect(seen(looking(back, NO_STATES))).toContain("Sign in");
});
it("opens what is only there on top in that state", () => {
  const tree = treeOf(`Page: screen
  Part: same as Part, as offline
Part
  One: only in filled
  Note: text "Connection lost", over Part, bottom, only in offline
  Menu: over Part, middle
Both: screen
  Part: same as Slow, as offline
Slow
  Wait: text, only in offline
  Note: text "Connection lost", over Slow, bottom, only in offline`);
  expect(seen(looking(tree, NO_STATES))).toEqual(["Page", "Part", "Note"]);
  // Where something else says it as well, one opens it to see it, as in the part itself.
  expect(seen(looking(tree, NO_STATES, "Both"))).toEqual(["Both", "Part", "Wait"]);
  const states = choose(tree, NO_STATES, "Slow", "offline");
  expect(seen(looking(tree, states, "Slow"))).toEqual(["Slow", "Wait"]);
});

// --- other addresses

it("goes along when a box gets another address", () => {
  const tree = treeOf(STATES);
  const states = choose(tree, NO_STATES, "Page.List", "empty");
  expect(followed(states, (path) => path)).toBe(states);
  expect([...followed(states, () => "Page.Row.List").keys()]).toEqual(["Page.Row.List"]);
  const changes: readonly Change[] = [
    { do: "add", into: "Page", box: { name: "Row", row: true } },
    { do: "move", box: "Page.List", into: "Page.Row" },
    { do: "rename", box: "Page.Row", name: "Both" },
    { do: "rename", box: "Page", name: "Home" },
  ];
  expect([...lookingAfter({ states }, changes).states.keys()]).toEqual(["Home.Both.List"]);
});

// --- what a hand does while one looks at a state

const EMPTIED = done(treeOf(LIST), newState(treeOf(LIST), "Page.List", "empty")?.changes ?? []);
const IN_EMPTY = looking(EMPTIED, choose(EMPTIED, NO_STATES, "Page.List", "empty"));

it("draws into the state that one looks at, and shows the page like that meanwhile", () => {
  const { x, y, wide } = rectAt(IN_EMPTY, "Page.List");
  const pull = { from: [x + 14, y + 14], to: [x + wide - 14, y + 58], slack: 9 } as const;
  const [first] = land(IN_EMPTY, pull);
  expect(first?.box).toBe("Page.List.Box");
  expect(seen(first?.after ?? IN_EMPTY)).toEqual(["Page", "List", "Box", "Foot"]);
  const after = done(EMPTIED, first?.changes ?? []);
  expect(entryAt(after, "Page.List.Box")?.box.onlyIn).toBe("empty");
  expect(seen(looking(after, NO_STATES))).toEqual(["Page", "List", "One", "Two", "Foot"]);
});
it("goes on showing it when the box gets a row for what somebody draws beside it", () => {
  const tree = treeOf(`Page: screen, 390 x 844
  List: 200 x 300
    One: 60 high, only in filled
    Hint: text, only in empty
  Foot: 40 high`);
  const laid = looking(tree, choose(tree, NO_STATES, "Page.List", "empty"));
  const [first] = land(laid, { from: [230, 14], to: [370, 310], slack: 9 });
  expect(first?.box).toBe("Page.Row.Box");
  expect(seen(first?.after ?? laid)).toEqual(["Page", "Row", "List", "Hint", "Box", "Foot"]);
});
const carried = (laid: Laid, path: string, to: string): Tree => {
  const [own, home] = [path, to].map((one) => rectAt(laid, one)) as [Rect, Rect];
  const at = [home.x + home.wide / 2, home.y + home.high / 2] as const;
  const rect = { ...own, x: at[0] - own.wide / 2, y: at[1] - own.high / 2 };
  return done(laid.tree, drop(laid, { box: path, at, rect, slack: 9 })?.changes ?? []);
};
it("carries into the state that one looks at, and out of it", () => {
  const after = carried(IN_EMPTY, "Page.Foot", "Page.List");
  expect(entryAt(after, "Page.List.Foot")?.box.onlyIn).toBe("empty");
  const tree = treeOf(`Page: screen, 390 x 844
  List
    One: 60 high, only in filled
  Other
    Two: 60 high`);
  const out = carried(looking(tree, NO_STATES), "Page.List.One", "Page.Other");
  expect(entryAt(out, "Page.Other.One")?.box.onlyIn).toBeUndefined();
});
it("leaves the state of a box alone that only gets another place", () => {
  const tree = treeOf(STATES);
  const laid = looking(tree, choose(tree, NO_STATES, "Page.List", "filled"));
  const { x, y, wide, high } = rectAt(laid, "Page.List.Head");
  const { y: last } = rectAt(laid, "Page.List.One");
  const at = [x + wide / 2, last + 55] as const;
  const rect = { x, y: y + at[1] - high / 2, wide, high };
  const { changes = [] } = drop(laid, { box: "Page.List.Head", at, rect, slack: 9 }) ?? {};
  const after = done(tree, changes);
  expect(entryAt(after, "Page.List")?.box.inside?.map(({ name }) => name)).toEqual([
    ...["One", "Head", "Gray", "Hint"],
  ]);
  expect(entryAt(after, "Page.List.Head")?.box.onlyIn).toBeUndefined();
});
it("shows the same state of a box that hangs on a hand", () => {
  const states = choose(treeOf(STATES), NO_STATES, "Page.List", "empty");
  const laid = looking(treeOf(STATES), states);
  const held = inHand(laid, "Page.List", rectAt(laid, "Page.List"));
  expect(held && seen(held.laid)).toEqual(["List", "Head", "Hint"]);
});
it.each([
  ["across", [20, 48], [370, 48]],
  ["down", [195, 14], [195, 82]],
] as const)("cuts an empty state in two like an empty box: %s", (_, from, to) => {
  const reading = cut(IN_EMPTY, { from, to, slack: 9 });
  const after = done(EMPTIED, reading?.changes ?? []);
  const list = looking(after, choose(after, NO_STATES, "Page.List", "empty"));
  const names = list.page.cells
    .filter(({ at, box, isBare }) => list.part.isThere[at] && !isBare && box.high !== 40)
    .map(({ at }) => pathOf(list.page, at).split(".").at(-1));
  expect(names.slice(2)).toHaveLength(2);
  expect(seen(looking(after, NO_STATES))).toEqual(["Page", "List", "One", "Two", "Foot"]);
});
