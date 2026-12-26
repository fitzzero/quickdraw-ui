import { expect, it } from "vitest";
import { entryAt } from "#bones/address";
import { type Answer, type Change, change } from "#bones/index";
import { readText, writeText } from "#bones/text";
import { type Box, entries, type Entry, equal, type Tree } from "#bones/tree";

const CHATS = `Chats: screen, 390 x 844
  Head: 56 high, row
    Title: title "Your chats", rest
    "New": button
  List: rest
    Chat: 72 high, row, many
      Name: text, rest
      Online: picture, only in online
    Hint: text "No chats yet.", middle
  Ask: 300 wide, over Chats, middle
    Topic: field "Chat title"
    "Create": button

Phone: screen, 390 x 844
  Menu: 40 high, over Phone
  Rows: same as Chats.List

New -> Ask: opens
Create -> Ask: closes
`;
const read = (text: string): Tree => {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
};
const chats = read(CHATS);
const saysOf = ({ did }: Answer): readonly string[] => did.map(({ says }) => says);
const wrongOf = ({ wrong }: Answer): readonly string[] =>
  wrong.map(({ line, what }) => `line ${line}: ${what}`);
/** Takes a whole answer back, one change after another. */
const takeBack = ({ tree, did }: Answer): Tree =>
  [...did].reverse().reduce((now, { back }) => {
    const answer = change(now, back);
    expect(answer.wrong).toEqual([]);
    return answer.tree;
  }, tree);

const FAILED: Box = { name: "Failed", kind: "text", words: "Oh" };
const HEAD = { into: "Chats.Head", place: { after: "Chats.Head.Title" } } as const;
const OPENS = { from: "Chats.Head.New", to: "Chats.Ask", does: "opens" };
const GOES = { from: "Chats.List.Chat", to: "Phone", does: "goes there" };
it.each<[change: Change, says: string, done: Change, back: readonly Change[]]>([
  [
    { do: "add", into: "Chats.List", box: FAILED },
    'new Failed: text "Oh", in List',
    { do: "add", into: "Chats.List", box: FAILED, place: { after: "Chats.List.Hint" } },
    [{ do: "remove", box: "Chats.List.Failed" }],
  ],
  [
    { do: "set", box: "Chats.Head", facts: { high: 64, wide: 300 }, not: ["row"] },
    "Head: 300 x 64 (was 56 high), no longer row",
    { do: "set", box: "Chats.Head", facts: { high: 64, wide: 300 }, not: ["row"] },
    [{ do: "set", box: "Chats.Head", facts: { high: 56, row: true }, not: ["wide"] }],
  ],
  [
    { do: "move", box: "Chats.Head.New", place: "first" },
    "New is now in Head, first",
    { do: "move", box: "Chats.Head.New", into: "Chats.Head", place: "first" },
    [{ do: "move", box: "Chats.Head.New", ...HEAD }],
  ],
  [
    { do: "rename", box: "Chats.List.Chat", name: "Row" },
    "Chat is now called Row",
    { do: "rename", box: "Chats.List.Chat", name: "Row" },
    [{ do: "rename", box: "Chats.List.Row", name: "Chat" }],
  ],
  [
    { do: "remove", box: "Chats.Head.New" },
    "New is gone, with 1 arrow",
    { do: "remove", box: "Chats.Head.New" },
    [
      { do: "add", box: { name: "New", kind: "button", words: "New" }, ...HEAD },
      { do: "connect", arrow: OPENS },
    ],
  ],
  [
    { do: "connect", arrow: GOES },
    "new arrow Chat -> Phone: goes there",
    { do: "connect", arrow: GOES },
    [{ do: "disconnect", arrow: GOES }],
  ],
  [
    { do: "disconnect", arrow: { ...OPENS, does: "" } },
    "the arrow New -> Ask is gone",
    { do: "disconnect", arrow: OPENS },
    [{ do: "connect", arrow: OPENS }],
  ],
])("does %j, and knows what takes it back", (one, says, done, back) => {
  const answer = change(chats, [one]);
  expect(answer.wrong).toEqual([]);
  expect(answer.did).toEqual([{ says, done, back }]);
  // The same once more, from what it says it did.
  expect(equal(change(chats, [done]).tree, answer.tree)).toBe(true);
  expect(equal(takeBack(answer), chats)).toBe(true);
});

it("takes several changes back, the last one first", () => {
  const answer = change(
    chats,
    `rename List: Everybody
add Everybody.Failed: text "Oh", before Hint
move Hint: into Head, first
remove Ask
set Head: 80 high, not row
add New -> Phone: goes there`,
  );
  expect(wrongOf(answer)).toEqual([]);
  expect(saysOf(answer)).toContain("Ask is gone, with 2 boxes in it and 2 arrows");
  expect(answer.did).toHaveLength(6);
  expect(equal(takeBack(answer), chats)).toBe(true);
});

it("never takes another box for one that's gone", () => {
  const { tree } = change(read("Home\n  Save\n  Bar\n    Save\n"), "remove Home.Save");
  // "Home.Save" fits the other one now, and a line may well mean that.
  expect(saysOf(change(tree, "set Home.Save: 40 wide"))).toEqual(["Save: 40 wide"]);
  const answer = change(tree, [
    { do: "set", box: "Home.Save", facts: { wide: 40 } },
    { do: "set", box: "Save", facts: { wide: 40 } },
    { do: "move", box: "Home.Bar", into: "Save" },
    { do: "add", into: "Home", box: { name: "Tip", over: "Home.Save" } },
    { do: "connect", arrow: { from: "Home.Save", to: "Home", does: "" } },
  ]);
  expect(answer.tree).toBe(tree);
  expect(answer.wrong.map(({ what }) => what)).toEqual([
    'no box is called "Home.Save"',
    'no box is called "Save"',
    'no box is called "Save"',
    'no box is called "Home.Save"',
    'no box is called "Home.Save"',
  ]);
});

it("puts a box last when its neighbor is gone, but before what lies on top", () => {
  const place = { after: "Phone.Gone" };
  const answer = change(chats, [
    { do: "add", into: "Phone", box: { name: "Foot" }, place },
    { do: "add", into: "Phone", box: { name: "Note", over: "Phone" }, place },
    { do: "move", box: "Phone.Rows", place },
    { do: "add", into: "Phone", box: { name: "Tab" } },
    { do: "add", into: "Phone", box: { name: "Tip", over: "Phone.Tab" } },
  ]);
  expect(saysOf(answer)).toEqual([
    "new Foot, in Phone, after Rows",
    "new Note: over Phone, in Phone, after Foot",
    "Rows is now in Phone, after Foot",
    "new Tab, in Phone",
    "new Tip: over Tab, in Phone",
  ]);
  // "Menu" lies on top as well. But it was written first, and there it stays.
  const names = entryAt(answer.tree, "Phone")?.box.inside?.map(({ name }) => name);
  expect(names).toEqual(["Menu", "Foot", "Rows", "Tab", "Note", "Tip"]);
});

it("moves a box out to the top level", () => {
  const out: Change = { do: "move", box: "Chats.Ask", into: "", place: { before: "Phone" } };
  const answer = change(chats, [out]);
  expect(saysOf(answer)).toEqual(["Ask is now at the top level, after Chats"]);
  expect(answer.tree.boxes.map(({ name }) => name)).toEqual(["Chats", "Ask", "Phone"]);
  expect(answer.tree.arrows).toContainEqual({ from: "Ask.Create", to: "Ask", does: "closes" });
  expect(equal(takeBack(answer), chats)).toBe(true);
});

it("has one arrow from one box to another, and connecting them again changes its words", () => {
  const connect = (does: string): Change => ({ do: "connect", arrow: { ...OPENS, does } });
  const answer = change(chats, [connect("shows"), connect("shows"), connect(""), connect("opens")]);
  expect(saysOf(answer)).toEqual([
    "the arrow New -> Ask: shows (was: opens)",
    "the arrow New -> Ask stays as it is",
    "the arrow New -> Ask says nothing now (was: shows)",
    "the arrow New -> Ask: opens (said nothing before)",
  ]);
  expect(answer.tree.arrows).toEqual(chats.arrows);
  expect(answer.did[0]?.back).toEqual([connect("opens")]);
});

it("lets what is new win over what was there, where a box can't have both", () => {
  const tree = read(`Page
  Head: 56 high, row
    Title: title "Hi", rest
  Side: same as Page.Head
  Foot: button "Go", row
`);
  const answer = change(
    tree,
    `set Head: rest
set Head: 40 high
set Head: rest, 300 wide
set Side: text "Hi"
set Side: same as Title
set Foot: not button`,
  );
  expect(wrongOf(answer)).toEqual([]);
  expect(saysOf(answer)).toEqual([
    "Head: rest, no longer 56 high",
    "Head: 40 high, no longer rest",
    "Head: 300 wide (was 40 high), rest",
    'Side: text "Hi", no longer same as Page.Head',
    'Side: same as Page.Title, no longer text "Hi"',
    'Foot: no longer button "Go"',
  ]);
  expect(equal(takeBack(answer), tree)).toBe(true);
});

it("takes the rest from a box where it can't have it, and gives it back", () => {
  const tree = read("Page\n  Main: 300 wide, rest\n  Bar: 40 high, row\n    Save\n");
  const answer = change(tree, "move Main: into Bar");
  expect(saysOf(answer)).toEqual(["Main is now in Bar, after Save, no longer rest"]);
  expect(answer.did[0]?.back).toEqual([
    { do: "move", box: "Page.Bar.Main", into: "Page", place: "first" },
    { do: "set", box: "Page.Main", facts: { rest: true } },
  ]);
  expect(equal(takeBack(answer), tree)).toBe(true);
});

it.each<[change: Change, what: string]>([
  [
    { do: "add", into: "Chats", box: { name: "head" } },
    '"Head" is already there, give one of them another name',
  ],
  [
    { do: "add", box: { name: "Tab", inside: [{ name: "Save" }, { name: "save" }] } },
    '"Save" is already there, give one of them another name',
  ],
  [{ do: "rename", box: "Chats.Head", name: "a.b" }, "a name can't hold . : , / quotes or ->: a.b"],
  [{ do: "move", box: "Chats.List", into: "Chats.List.Chat" }, `"List" can't move into itself`],
  [
    { do: "move", box: "Chats.List", place: { after: "Chats.List" } },
    `"List" can't move beside itself`,
  ],
  [{ do: "remove", box: "Chats.List" }, `"List" can't go, because it's still needed by Rows`],
  [
    { do: "set", box: "Chats.Ask", facts: { over: "Phone" } },
    `"Ask" can't lie over a box of another screen`,
  ],
  [
    { do: "set", box: "Chats.List", facts: { rest: true, high: 40 } },
    `"List" can't take the rest and be 40 high`,
  ],
  [
    { do: "set", box: "Chats.Head", facts: { words: "Hi" } },
    `"Head" says something, so it needs a kind, such as text or button`,
  ],
  // Another box would be wrong then, and a change only ever changes its own.
  [
    { do: "add", into: "Phone.Rows", box: { name: "Tip" } },
    "it doesn't go with Rows, which is a part used again, so it can't hold anything of its own",
  ],
  [
    { do: "set", box: "Chats.Head", facts: { scrolls: true } },
    "it doesn't go with Title, which can't take the rest: in a box that scrolls, there is no end to the room",
  ],
  [
    { do: "disconnect", arrow: { from: "Chats.Ask", to: "Chats.Head.New", does: "" } },
    "there is no arrow Ask -> New",
  ],
  [
    { do: "connect", arrow: { from: "Chats.Ask", to: "Phone", does: "opens\nit" } },
    'what an arrow does is one line, without a space around it: "opens\nit"',
  ],
])("refuses %j and changes nothing", (one, what) => {
  const answer = change(chats, [one]);
  expect(answer.wrong).toEqual([{ line: 1, what }]);
  expect(answer.did).toEqual([]);
  expect(answer.tree).toBe(chats);
});

it("tells which addresses are others now", () => {
  const tree = read("Home\n  Head\n    Save\n  List\n    Row\nShop\n  Save\n");
  const answer = change(
    tree,
    `rename Head: Bar
move List: into Bar
add Home.Head
rename Home.Head: Top
remove Shop.Save
add Shop.Save
rename Shop.Save: Go`,
  );
  expect(wrongOf(answer)).toEqual([]);
  // Neither the new "Head" nor the new "Save" was there before, so nobody has to look for them.
  expect([...answer.moved]).toEqual([
    ["Home.Head", "Home.Bar"],
    ["Home.Head.Save", "Home.Bar.Save"],
    ["Home.List", "Home.Bar.List"],
    ["Home.List.Row", "Home.Bar.List.Row"],
  ]);
});

it("counts the boxes that no change has touched", () => {
  const tree = read("Home\n  Head\n    Save\n    Icon\n  List\n");
  const same = (...changes: readonly Change[]): number => change(tree, changes).same;
  const save: Change = { do: "set", box: "Home.Head.Save", facts: { wide: 40 } };
  expect(same()).toBe(5);
  expect(same(save)).toBe(4);
  // What is inside a box that moves is still what it was. But "Save" is another one.
  expect(same(save, { do: "move", box: "Home.Head", into: "Home.List" })).toBe(3);
  expect(same({ do: "remove", box: "Home.Head" })).toBe(2);
  expect(same({ do: "add", box: { name: "Shop", inside: [{ name: "Save" }] } })).toBe(5);
  expect(same({ do: "rename", box: "Home.List", name: "List" })).toBe(5);
});

it("shares every box that a change doesn't touch", () => {
  const { tree } = change(chats, "set Chat: 80 high");
  const old = new Set(entries(chats).map(({ box }) => box));
  const isNew = ({ box }: Entry): boolean => !old.has(box);
  const news = entries(tree).filter(isNew);
  expect(news.map(({ path }) => path)).toEqual(["Chats", "Chats.List", "Chats.List.Chat"]);
  expect(tree.arrows).toBe(chats.arrows);
  // Nothing is different here, so there is nothing to draw again.
  const nothing = "set Chat: 72 high\nmove New: last\nrename Hint: Hint";
  expect(change(chats, nothing).tree).toBe(chats);
});

it("costs its own page, and never looks at another one again", () => {
  let looks = 0;
  const far = (name: string): Box => ({
    name,
    kind: "screen",
    get inside() {
      looks += 1;
      return [{ name: "Head", inside: [{ name: "Save" }] }];
    },
  });
  const [home] = chats.boxes as readonly [Box];
  const tree = { boxes: [home, far("Shop"), far("Map")], arrows: chats.arrows };
  const { tree: known } = change(tree, "rename Chats.Head: Top");
  expect(looks).toBeGreaterThan(0);
  looks = 0;
  const answer = change(
    known,
    `set Chats.Top: 58 high
add Chats.Top.Save: button, first
rename Chats.Save: Keep
move Keep: into List, before Hint
add Keep -> Shop: goes there
remove Keep`,
  );
  expect(wrongOf(answer)).toEqual([]);
  expect(answer.did).toHaveLength(6);
  expect(looks).toBe(0);
});

it("keeps no empty lists, because an empty list says nothing", () => {
  const { tree } = change(chats, [
    { do: "add", into: "Chats", box: { name: "Foot", inside: [], near: [] } },
    { do: "set", box: "Chats.Head", facts: { near: [] } },
  ]);
  expect(entryAt(tree, "Chats.Foot")?.box).toEqual({ name: "Foot" });
  expect(entryAt(tree, "Chats.Head")?.box).toEqual(entryAt(chats, "Chats.Head")?.box);
});

it("writes the drawing after a change as if it had always been like that", () => {
  const { tree } = change(chats, 'add Head.Find: field "Find a chat", after Title\nremove Phone');
  expect(writeText(tree)).toBe(
    CHATS.replace(
      '    "New": button\n',
      '    Find: field "Find a chat"\n    "New": button\n',
    ).replace(/\nPhone(?:.*\n)+?\n/, "\n"),
  );
});
