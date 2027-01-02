import { expect, it } from "vitest";
import { entryAt } from "#bones/address";
import { type ChangedTree, type Change, change } from "#bones/index";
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
const saysOf = ({ did }: ChangedTree): readonly string[] => did.map(({ says }) => says);
const wrongOf = ({ wrong }: ChangedTree): readonly string[] =>
  wrong.map(({ line, what }) => `line ${line}: ${what}`);
/** Takes a whole answer back, one change after another. */
const takeBack = ({ tree, did }: ChangedTree): Tree =>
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
    [{ do: "remove", box: "Chats.List.Failed", ifEmpty: true }],
  ],
  [
    { do: "set", box: "Chats.Head", facts: { high: 64, wide: 300 }, not: ["row"] },
    "Head: 300 wide, 64 high (was 56 high), no longer row",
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
  expect(answer.did).toStrictEqual([{ says, done, back }]);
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

it("refuses a kind of change that it doesn't know like any other mistake, and does the rest", () => {
  // A newer version can know more of them. And the last two are what every object has.
  const verbs = ["glue", "", undefined, "toString", "constructor"];
  const odd = verbs.map((one) => ({ do: one, box: "Chats.Head" }) as unknown as Change);
  const answer = change(chats, [...odd, { do: "remove", box: "Chats.List.Hint" }]);
  expect(wrongOf(answer)).toEqual(verbs.map((one, k) => `line ${k + 1}: unknown change "${one}"`));
  // An agent can write anything into that list. The others are done all the same.
  const rename: Change = { do: "rename", box: "Phone", name: "Pocket" };
  const written = [null, undefined, 7, "x", {}, rename] as unknown as readonly Change[];
  const next = change(chats, written);
  expect(wrongOf(next)).toEqual(
    ["null", ...Array(4).fill("undefined")].map(
      (one, k) => `line ${k + 1}: unknown change "${one}"`,
    ),
  );
  expect(saysOf(next)).toEqual(["Phone is now called Pocket"]);
  expect(saysOf(answer)).toEqual(["Hint is gone"]);
});

it("takes a box away only if it's empty, when that is asked for", () => {
  const ifEmpty = true;
  const full = change(chats, [
    { do: "remove", box: "Chats.Head", ifEmpty },
    // Somebody else was faster.
    { do: "remove", box: "Chats.Gone", ifEmpty },
  ]);
  expect(full.tree).toBe(chats);
  expect([...full.did, ...full.wrong]).toEqual([]);
  const hint: Change = { do: "remove", box: "Chats.List.Hint", ifEmpty };
  const empty = change(chats, [hint]);
  expect(saysOf(empty)).toEqual(["Hint is gone"]);
  // It still says so for a tree on which something is in there by then.
  expect(empty.did[0]?.done).toEqual(hint);
  expect(equal(takeBack(empty), chats)).toBe(true);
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
  const steps: readonly (readonly [line: string, says: string])[] = [
    ["set Head: rest", "Head: rest, no longer 56 high"],
    ["set Head: 40 high", "Head: 40 high, no longer rest"],
    ["set Head: rest, 300 wide", "Head: 300 wide, rest, no longer 40 high"],
    // In a row it's the other direction that counts.
    ["set Title: 40 high, top", "Title: 40 high, top"],
    ["set Title: 90 wide", "Title: 90 wide, no longer rest"],
    ["set Title: 80 x 30", "Title: 80 x 30 (was 90 x 40)"],
    ["set Title: rest", "Title: rest, no longer 80 wide"],
    ["set Title: right", "Title: right (was top), no longer rest"],
    ["set Title: rest", "Title: rest, no longer right"],
    ["set Side: 80 wide", "Side: 80 wide"],
    ["set Side: row", "Side: row, no longer same as Page.Head"],
    ["set Side: same as Head", "Side: same as Page.Head, no longer row"],
    // It's a table or a row. The one that was said last counts.
    ["set Side: table", "Side: table, no longer same as Page.Head"],
    ["set Side: row", "Side: row, no longer table"],
    ["set Side: table, scrolls", "Side: table, scrolls, no longer row"],
    ["set Side: 3D model", "Side: 3D model, no longer table"],
    ["set Side: not 3D model, table", "Side: table, no longer 3D model"],
    ["set Side: same as Head", "Side: same as Page.Head, no longer table"],
    ['set Side: text "Hi"', 'Side: text "Hi", no longer same as Page.Head'],
    ["set Side: same as Title", 'Side: same as Page.Title, no longer text "Hi"'],
    ["set Foot: not button", 'Foot: no longer button "Go"'],
  ];
  const answer = change(tree, steps.map(([line]) => line).join("\n"));
  expect(wrongOf(answer)).toEqual([]);
  expect(saysOf(answer)).toEqual(steps.map(([, says]) => says));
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

it("lets one fact say how high a field is, the last one, and takes all of it back", () => {
  const tree = read(`Page
  About: field, 200 high
  Say: field, up to 5 lines
  Note: field, rest
  Bar: row
    Ask: field, 3 lines, rest
`);
  const steps: readonly (readonly [line: string, says: string])[] = [
    ["set About: 6 lines", "About: 6 lines, no longer 200 high"],
    ["set About: not lines", "About: no longer 6 lines"],
    ["set Say: 90 high", "Say: 90 high, no longer up to 5 lines"],
    ["set Note: up to 3 lines", "Note: up to 3 lines, no longer rest"],
    ["set Note: rest", "Note: rest, no longer up to 3 lines"],
    // In a row, that says how wide it is.
    ["set Ask: up to 4 lines", "Ask: up to 4 lines (was 3 lines)"],
    ["set Ask: rest", "Ask stays as it is"],
    ["move Ask: into Page, last", "Ask is now in Page, after Bar, no longer rest"],
    ["set Ask: button", "Ask: button (was field)"],
    ["set Ask: switch", "Ask: switch (was button), no longer up to 4 lines"],
    ["set Say: field, 2 lines", "Say: 2 lines, no longer 90 high"],
    ["set Say: text", "Say: text (was field), up to 2 lines (was 2 lines)"],
    ["set Say: same as Note", "Say: same as Page.Note, no longer text, up to 2 lines"],
  ];
  const answer = change(tree, steps.map(([line]) => line).join("\n"));
  expect(wrongOf(answer)).toEqual([]);
  expect(saysOf(answer)).toEqual(steps.map(([, says]) => says));
  expect(equal(takeBack(answer), tree)).toBe(true);
});

it("lets a box go that was only there in a state, and gives that back, too", () => {
  const tree = read("Page\n  List\n    Hint: rest, only in empty\n");
  const answer = change(tree, [{ do: "move", box: "Page.List.Hint", into: "" }]);
  expect(answer.tree.boxes[1]).toEqual({ name: "Hint", rest: true });
  expect(answer.did[0]?.back[1]).toEqual({
    ...{ do: "set", box: "Page.List.Hint", facts: { onlyIn: "empty" } },
  });
  expect(equal(takeBack(answer), tree)).toBe(true);
});

it.each<[change: Change, what: string]>([
  [
    { do: "add", box: { name: "Tab", onlyIn: "empty" } },
    `"Tab" isn't in any box, so it can't be there only sometimes`,
  ],
  [
    { do: "set", box: "Chats", facts: { onlyIn: "empty" } },
    `"Chats" isn't in any box, so it can't be there only sometimes`,
  ],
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
    { do: "set", box: "Chats.Ask.Topic", facts: { lines: 3, high: 40 } },
    `"Topic" can't be 40 high and 3 lines high`,
  ],
  [
    { do: "set", box: "Chats.Ask.Topic", facts: { lines: { upTo: 3 }, rest: true } },
    `"Topic" can't take the rest and be up to 3 lines high`,
  ],
  [
    { do: "set", box: "Chats.List", facts: { lines: 3 } },
    "only a title, a text, a button, a link or a field can say how many lines it has",
  ],
  [
    { do: "set", box: "Chats.Head", facts: { words: "Hi" } },
    `"Head" says something, so it needs a kind, such as text or button`,
  ],
  [
    {
      do: "set",
      box: "Chats.List",
      facts: {
        near: [
          { side: "below", to: "Chats.Head" },
          { side: "below", to: "Chats.Ask" },
        ],
      },
    },
    `"below" is said twice`,
  ],
  [
    { do: "set", box: "Phone.Rows", facts: { same: "Chats.Head", row: true } },
    `"Rows" is a part used again, so it can't hold anything of its own`,
  ],
  // Another box would be wrong then, and a change only ever changes its own.
  [
    { do: "add", into: "Phone.Rows", box: { name: "Tip" } },
    `it doesn't go with Rows: "Rows" is a part used again, so it can't hold anything of its own`,
  ],
  [
    { do: "set", box: "Chats.Head", facts: { scrolls: true } },
    `it doesn't go with Title: "Title" can't take the rest: in a box that scrolls, there is no end to the room`,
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

it("names the other boxes that are in the way", () => {
  const tree = read("Home\n  Card\n    Tip: right of List\n  List\n  Copy: same as Home.List\n");
  expect(wrongOf(change(tree, "move Card: into List\nremove List"))).toEqual([
    "line 1: it doesn't go with Tip: a box can't stand beside, behind or in front of the one it's inside of. To cover it, say over",
    `line 2: "List" can't go, because it's still needed by Tip, Copy`,
  ]);
});

it("refuses to go deeper than a drawing can", () => {
  const deep = (levels: number): Box =>
    levels === 1 ? { name: "Box" } : { name: "Box", inside: [deep(levels - 1)] };
  const what = "a drawing is at most 100 levels deep";
  const { tree, wrong } = change(chats, [{ do: "add", box: deep(100) }]);
  expect(wrong).toEqual([]);
  expect(
    change(tree, [
      { do: "add", box: { ...deep(101), name: "Other" } },
      { do: "add", into: "Chats.List", box: deep(99) },
      { do: "move", box: "Box", into: "Phone" },
    ]).wrong,
  ).toEqual([1, 2, 3].map((line) => ({ line, what })));
  expect(change(tree, [{ do: "add", into: "Chats.List", box: deep(98) }]).wrong).toEqual([]);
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

it("tells where the empty ones were that have gone", () => {
  const tree = read("Home\n  Card\n    Row\n      Column\n      Save\n  Bar\n    Save\nShop\n");
  const { moved } = change(tree, [
    { do: "remove", box: "Home.Card.Row.Save" },
    { do: "remove", box: "Home.Card.Row.Column", ifEmpty: true },
    { do: "remove", box: "Home.Card.Row", ifEmpty: true },
    { do: "rename", box: "Home.Card", name: "Board" },
    // Whoever takes this one away means it, and everything in it.
    { do: "remove", box: "Home.Bar" },
    // Around this one, there is no box.
    { do: "remove", box: "Shop", ifEmpty: true },
  ]);
  expect([...moved]).toEqual([
    ["Home.Card", "Home.Board"],
    ["Home.Card.Row.Column", "Home.Board."],
    ["Home.Card.Row", "Home.Board."],
    // Whoever means this one finds nothing, and no other "Save".
    ["Home.Card.Row.Save", "Home.Card.Row.Save"],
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
});

it("says so when nothing is different, and then there is nothing to draw or to take back", () => {
  const answer = change(
    chats,
    "set Chat: 72 high\nmove New: last\nrename Hint: Hint\nadd New -> Ask: opens",
  );
  expect(saysOf(answer)).toEqual([
    "Chat stays as it is",
    "New stays where it is",
    "Hint is called that already",
    "the arrow New -> Ask stays as it is",
  ]);
  expect(answer.tree).toBe(chats);
  expect(answer.did[0]?.back).toStrictEqual([{ do: "set", box: "Chats.List.Chat", facts: {} }]);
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
