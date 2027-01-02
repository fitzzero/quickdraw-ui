import { expect, it } from "vitest";
import { find } from "#bones/address";
import { resolve, SHOWS_NO_WORDS } from "#bones/resolve";
import { type Box, entries, type Tree } from "#bones/tree";

/** Two screens. The boxes stand in the first one. */
const home = (...inside: readonly Box[]): Tree => ({
  boxes: [
    { name: "Home", kind: "screen", inside },
    { name: "Shop", kind: "screen" },
  ],
  arrows: [],
});
const save: Box = { name: "Save", kind: "button" };

it("makes every address whole, and what it doesn't touch stays the same object", () => {
  const list: Box = { name: "List", inside: [{ name: "Row", many: true }] };
  const raw: Tree = {
    ...home(
      { name: "Head", inside: [save] },
      list,
      { name: "Ask", over: "Home", near: [{ side: "below", to: "Save", by: 8 }] },
      { name: "Again", same: "Head" },
    ),
    arrows: [
      { from: "Save", to: "Ask", does: "opens" },
      { from: "Home.List.Row", to: "Shop", does: "" },
    ],
  };
  const { tree, wrong } = resolve(raw);
  expect(wrong).toEqual([]);
  expect(find(tree, "Ask").box).toEqual({
    name: "Ask",
    over: "Home",
    near: [{ side: "below", to: "Home.Head.Save", by: 8 }],
  });
  expect(find(tree, "Again").box).toEqual({ name: "Again", same: "Home.Head" });
  expect(tree.arrows[0]).toEqual({ from: "Home.Head.Save", to: "Home.Ask", does: "opens" });
  expect(tree.arrows[1]).toBe(raw.arrows[1]);
  expect(find(tree, "List").box).toBe(list);
  expect(resolve(tree).tree).toBe(tree);
});

const PART = "is a part used again, so it can't hold anything of its own";
/** `left` is what stays of the box. Without it, the whole box is gone. */
type Mistake = [mistake: string, boxes: readonly Box[], at: string, what: string, left?: Box];
const mistakes: readonly Mistake[] = [
  ["a box without a name", [{ name: "" }], "Home.", "a name can't be empty"],
  [
    "a dot in a name",
    [{ name: "Next.js" }],
    "Home.Next.js",
    "a name can't hold . : , / quotes or ->: Next.js",
  ],
  [
    "a space at the end of a name",
    [{ name: "Save " }],
    "Home.Save ",
    `a name can't start or end with a space, or go on in a new line: "Save "`,
  ],
  [
    "a name that is a number",
    [{ name: "12" }],
    "Home.12",
    "a number alone can't be a name, so put a word before it",
  ],
  [
    "a name that fill needs",
    [{ name: "value" }],
    "Home.value",
    "start this name with a capital letter, because small words are those of fill",
  ],
  [
    "a name that every object has",
    [{ name: "toString" }],
    "Home.toString",
    `"toString" is a word of JavaScript, so give the box another name`,
  ],
  [
    "a name that is there already",
    [save, { name: "save" }],
    "Home.save",
    `"Save" is already there, give one of them another name`,
  ],
  [
    "a comma in a state",
    [{ name: "Hint", rest: true, onlyIn: "a, b" }],
    "Home.Hint",
    "a name can't hold . : , / quotes or ->: a, b",
    { name: "Hint", rest: true },
  ],
  [
    "half a pixel",
    [{ name: "Head", high: 56.5 }],
    "Home.Head",
    "high wants a whole number above 0, not 56.5",
    { name: "Head" },
  ],
  [
    "an angle of zero",
    [{ name: "Head", turned: 0 }],
    "Home.Head",
    "turned wants a whole number above 0, not 0",
    { name: "Head" },
  ],
  [
    "a distance below zero",
    [save, { name: "Hint", near: [{ side: "behind", to: "Save", by: -4 }] }],
    "Home.Hint",
    "behind wants a whole number above 0, not -4",
    { name: "Hint" },
  ],
  [
    "one side twice",
    [
      save,
      {
        name: "Hint",
        near: [
          { side: "right of", to: "Save" },
          { side: "right of", to: "Save", by: 8 },
        ],
      },
    ],
    "Home.Hint",
    '"right of" is said twice',
    { name: "Hint", near: [{ side: "right of", to: "Home.Save" }] },
  ],
  [
    "the rest, and a size in the same direction",
    [{ name: "List", rest: true, high: 300, wide: 200 }],
    "Home.List",
    `"List" can't take the rest and be 300 high`,
    { name: "List", high: 300, wide: 200 },
  ],
  [
    "the rest, and lines in the same direction",
    [{ name: "Say", kind: "field", rest: true, lines: { upTo: 5 } }],
    "Home.Say",
    `"Say" can't take the rest and be up to 5 lines high`,
    { name: "Say", kind: "field", lines: { upTo: 5 } },
  ],
  [
    "the rest, and a place in the same direction",
    [{ name: "List", rest: true, at: "left middle" }],
    "Home.List",
    `"List" can't take the rest and sit at the left middle: it's as high as all the room there is`,
    { name: "List", at: "left middle" },
  ],
  [
    "a screen in a screen",
    [{ name: "Map", kind: "screen", words: "The map", wide: 390 }],
    "Home.Map",
    `"Map" is a screen, so it can't stand inside another box`,
    { name: "Map", wide: 390 },
  ],
  [
    "words without a kind",
    [{ name: "Hint", words: "No chats yet." }],
    "Home.Hint",
    `"Hint" says something, so it needs a kind, such as text or button`,
    { name: "Hint" },
  ],
  [
    "empty words where somebody has to hear what a thing is",
    [{ name: "Save", kind: "button", words: "" }],
    "Home.Save",
    "a button needs words, because not everybody can see it",
    save,
  ],
  [
    "a part used again that says something",
    [save, { name: "Side", same: "Save", words: "Hi" }],
    "Home.Side",
    `"Side" ${PART}`,
    { name: "Side" },
  ],
  [
    "a part used again that holds something",
    [save, { name: "Side", same: "Save", inside: [{ name: "Hint" }] }],
    "Home.Side",
    `"Side" ${PART}`,
    { name: "Side", inside: [{ name: "Hint" }] },
  ],
  [
    "a part used again that is a table",
    [save, { name: "Side", same: "Save", table: true }],
    "Home.Side",
    `"Side" ${PART}`,
    { name: "Side", table: true },
  ],
  [
    "a table that says something",
    [{ name: "List", kind: "text", words: "Runs", table: true }],
    "Home.List",
    "only a box that says nothing itself can be a table",
    { name: "List", kind: "text", words: "Runs" },
  ],
  [
    "something of a kind of its own that is a table",
    [{ name: "Runs", kind: "model", table: true, row: true }],
    "Home.Runs",
    "only a box that says nothing itself can be a table",
    { name: "Runs", kind: "model", row: true },
  ],
  [
    "a table that goes from left to right",
    [{ name: "Runs", table: true, row: true, rest: true }],
    "Home.Runs",
    `"Runs" is a table, and that goes from top to bottom. So it can't be a row`,
    { name: "Runs", table: true, rest: true },
  ],
  [
    "a box over nothing",
    [{ name: "Ask", over: "Hmoe" }],
    "Home.Ask",
    `no box is called "Hmoe"`,
    { name: "Ask" },
  ],
  [
    "a box over itself",
    [{ name: "Ask", over: "Ask" }],
    "Home.Ask",
    `no other box is called "Ask"`,
    { name: "Ask" },
  ],
  [
    "a box over something inside it",
    [{ name: "Ask", over: "Save", inside: [save] }],
    "Home.Ask",
    `"Ask" can't lie over itself`,
    { name: "Ask", inside: [save] },
  ],
  [
    "a box over another screen",
    [{ name: "Ask", over: "Shop" }],
    "Home.Ask",
    `"Ask" can't lie over a box of another screen`,
    { name: "Ask" },
  ],
  [
    "a box beside another screen",
    [{ name: "Ask", near: [{ side: "right of", to: "Shop", by: 8 }] }],
    "Home.Ask",
    `"Ask" can't stand beside a box of another screen`,
    { name: "Ask" },
  ],
  [
    "a box in front of the one it's inside of",
    [{ name: "Ask", near: [{ side: "in front of", to: "Home" }] }],
    "Home.Ask",
    "a box can't stand beside, behind or in front of the one it's inside of. To cover it, say over",
    { name: "Ask" },
  ],
  [
    "a part inside itself",
    [{ name: "List", inside: [{ name: "Row", same: "List" }] }],
    "Home.List.Row",
    `"Row" can't be a part of itself`,
    { name: "Row" },
  ],
];
it.each(mistakes)("leaves out %s", (_, boxes, at, what, left) => {
  const { tree, wrong } = resolve(home(...boxes));
  expect(wrong).toEqual([{ box: at, what }]);
  expect(entries(tree).find(({ path }) => path === at)?.box).toEqual(left);
  // What is left is in order.
  expect(resolve(tree)).toEqual({ tree, wrong: [] });
});

it("lets a page and a part that any page can show belong together, and never two screens", () => {
  const bar: Box = { name: "Bar", inside: [{ name: "More", kind: "button" }] };
  const at = (to: string): Box => ({ name: "Menu", over: "Home", near: [{ side: "below", to }] });
  const wrongOf = (part: Box, ...inside: readonly Box[]): readonly string[] => {
    const page: Box = { name: "Home", kind: "screen", inside };
    const other: Box = { name: "Shop", kind: "screen", inside: [bar] };
    return resolve({ boxes: [page, other, part], arrows: [] }).wrong.map(({ what }) => what);
  };
  // A menu at a button in there, and a dialog in there over the page.
  expect(wrongOf(bar, { name: "Bar", same: "Bar" }, at("Bar.More"))).toEqual([]);
  expect(wrongOf({ ...bar, inside: [{ name: "Sure", over: "Home" }] })).toEqual([]);
  // The same between two screens, or with a part of a back end.
  const wrong = [`"Menu" can't stand beside a box of another screen`];
  expect(wrongOf(bar, at("Shop.Bar.More"))).toEqual(wrong);
  expect(wrongOf({ ...bar, kind: "service", inside: [{ name: "Job" }] }, at("Bar.Job"))).toEqual(
    wrong,
  );
});

it("finds boxes that lie over, stand beside or repeat each other", () => {
  const over = resolve(
    home(
      { name: "Ada", over: "Ben" },
      { name: "Ben", over: "Cleo" },
      { name: "Cleo", over: "Ada" },
      // Not in the circle itself, so nothing is wrong with it.
      { name: "Dan", over: "Ada" },
    ),
  );
  expect(over.wrong).toEqual(
    ["Ada", "Ben", "Cleo"].map((name) => ({
      box: `Home.${name}`,
      what: `"${name}" can't lie over itself`,
    })),
  );
  const near = resolve(
    home(
      { name: "Ada", near: [{ side: "above", to: "Top" }] },
      { name: "Ben", inside: [{ name: "Top" }], near: [{ side: "right of", to: "Ada" }] },
    ),
  );
  expect(near.wrong).toEqual(
    ["Ada", "Ben"].map((name) => ({
      box: `Home.${name}`,
      what: `"${name}" can't get its place from itself`,
    })),
  );
  const same = resolve(
    home(
      { name: "Ada", inside: [{ name: "Top", same: "Ben" }] },
      { name: "Ben", inside: [{ name: "End", same: "Ada" }] },
      { name: "Cleo", same: "Ada" },
    ),
  );
  expect(same.wrong).toEqual([
    { box: "Home.Ada.Top", what: `"Top" can't be a part of itself` },
    { box: "Home.Ben.End", what: `"End" can't be a part of itself` },
  ]);
});

it("leaves out arrows that can't be, and lists every mistake at once", () => {
  const { tree, wrong } = resolve({
    ...home(save, { name: "Hint", wide: -1, over: "Hmoe" }),
    arrows: [
      { from: "Sve", to: "Hint", does: "opens" },
      { from: "Save", to: "Hnit", does: "opens" },
      { from: "Save", to: "Hint", does: "opens\nand closes" },
      { from: "Save", to: "Hint", does: "opens" },
    ],
  });
  expect(wrong.map(({ box, what }) => `${box}: ${what}`)).toEqual([
    "Home.Hint: wide wants a whole number above 0, not -1",
    `Home.Hint: no box is called "Hmoe"`,
    `Sve: no box is called "Sve"`,
    `Home.Save: no box is called "Hnit"`,
    `Home.Save: what an arrow does is one line, without a space around it: "opens\nand closes"`,
  ]);
  expect(tree.arrows).toEqual([{ from: "Home.Save", to: "Home.Hint", does: "opens" }]);
});

it("keeps one arrow from one box to another, because two couldn't be told apart", () => {
  const back = { from: "Hint", to: "Save", does: "closes" };
  const { tree, wrong } = resolve({
    ...home(save, { name: "Hint" }),
    arrows: [
      { from: "Save", to: "Hint", does: "opens" },
      { from: "Home.Save", to: "Hint", does: "closes" },
      back,
    ],
  });
  expect(wrong).toEqual([
    {
      box: "Home.Save",
      what: "Home.Save -> Home.Hint is there already",
    },
  ]);
  expect(tree.arrows.map(({ does }) => does)).toEqual(["opens", "closes"]);
});

it("goes along a chain as long as a text", () => {
  const boxes = Array.from({ length: 20_000 }, (_, k): Box => {
    const [before, name] = [`B${k - 1}`, `B${k}`];
    return k === 0 ? { name } : { name, near: [{ side: "right of", to: before }] };
  });
  expect(resolve(home(...boxes)).wrong).toEqual([]);
  // The first one stands beside the last one, so all of them are in one circle.
  const [first, ...others] = boxes;
  const closed = { ...(first as Box), near: [{ side: "below", to: "B19999" } as const] };
  expect(resolve(home(closed, ...others)).wrong).toHaveLength(20_000);
});

it("knows when a box can take the rest", () => {
  const wrongIn = (around: Partial<Box>, box: Partial<Box>): readonly string[] => {
    const inside = [{ name: "Main", rest: true as const, ...box }];
    return resolve(home({ name: "Row", ...around, inside })).wrong.map(({ what }) => what);
  };
  const inRow = { row: true } as const;
  // The other direction is free.
  expect(wrongIn(inRow, { high: 40, at: "top" })).toEqual([]);
  expect(wrongIn({}, { wide: 40, at: "right" })).toEqual([]);
  expect(wrongIn(inRow, { kind: "field", lines: 6 })).toEqual([]);
  expect(wrongIn(inRow, { wide: 40 })).toEqual([`"Main" can't take the rest and be 40 wide`]);
  expect(wrongIn(inRow, { at: "top middle" })).toHaveLength(1);
  expect(wrongIn({ scrolls: true }, {})).toEqual([
    `"Main" can't take the rest: in a box that scrolls, there is no end to the room`,
  ]);
  // In a row that wraps, lines scroll down and each line has an end, so `rest` and `wide + rest` both go.
  const inWrap = { row: true, wraps: true } as const;
  expect(wrongIn({ ...inWrap, scrolls: true }, { wide: 300 })).toEqual([]);
  expect(wrongIn(inWrap, { wide: 300, high: 40, at: "top" })).toEqual([]);
  expect(wrongIn(inWrap, { wide: 300, at: "left" })).toHaveLength(1);
});

it("only lets a row wrap, and drops wraps on a table or a plain slider with one message", () => {
  expect(resolve(home({ name: "Col", wraps: true, inside: [save] })).wrong).toEqual([
    { box: "Home.Col", what: "only a row can wrap, like row, wraps" },
  ]);
  const onChoice = resolve(home({ name: "Size", kind: "choice", wraps: true }));
  expect(onChoice.wrong).toEqual([
    { box: "Home.Size", what: "only a row can wrap, like row, wraps" },
  ]);
  expect(resolve(home({ name: "Size", kind: "choice", row: true, wraps: true })).wrong).toEqual([]);
  const onTable = resolve(home({ name: "Grid", table: true, row: true, wraps: true }));
  expect(onTable.wrong).toHaveLength(1);
  expect(onTable.tree.boxes[0]?.inside?.[0]).toEqual({ name: "Grid", table: true });
  const onSlider = resolve({ boxes: [{ name: "Loud", kind: "slider", wraps: true }], arrows: [] });
  expect(onSlider.wrong).toEqual([{ box: "Loud", what: SHOWS_NO_WORDS }]);
  expect(onSlider.tree.boxes).toEqual([{ name: "Loud", kind: "slider" }]);
});

it("keeps what somebody has put in a slider, but then it's a plain box", () => {
  const slider: Box = { name: "Loud", kind: "slider", disabled: true, row: true, inside: [save] };
  const { tree, wrong } = resolve({ boxes: [slider], arrows: [] });
  expect(wrong).toEqual([{ box: "Loud", what: '"Loud" is a slider, so nothing can stand in it' }]);
  expect(tree.boxes).toEqual([{ name: "Loud", row: true, inside: [save] }]);
  // And without anything in it, only its words go.
  const said: Box = { name: "Loud", kind: "slider", words: "Loudness", example: true, wide: 200 };
  expect(resolve({ boxes: [said], arrows: [] })).toEqual({
    tree: { boxes: [{ name: "Loud", kind: "slider", wide: 200 }], arrows: [] },
    wrong: [{ box: "Loud", what: SHOWS_NO_WORDS }],
  });
  // As a row or a column, it would hold something as well.
  for (const way of [{ row: true }, { column: true }] as const) {
    expect(resolve({ boxes: [{ name: "Loud", kind: "slider", ...way }], arrows: [] })).toEqual({
      tree: { boxes: [{ name: "Loud", kind: "slider" }], arrows: [] },
      wrong: [{ box: "Loud", what: SHOWS_NO_WORDS }],
    });
  }
});

it("refuses pointers to a choice's Option and lets a real Option box stand beside choices", () => {
  const { tree, wrong } = resolve({
    boxes: [
      {
        name: "Home",
        kind: "screen",
        inside: [
          { name: "Size", kind: "choice", row: true },
          { name: "Again", same: "Size.Option" },
          { name: "Label", kind: "text", words: "Pick", for: "Size.Option" },
          { name: "Below", near: [{ side: "below", to: "Size.Option" }] },
          { name: "Cover", over: "Size.Option" },
          save,
        ],
      },
      { name: "Shop", kind: "screen", inside: [{ name: "Option", kind: "button" }] },
    ],
    arrows: [
      { from: "Save", to: "Size.Option", does: "" },
      { from: "Save", to: "Option", does: "picks" },
    ],
  });
  expect(wrong.map(({ box, what }) => `${box}: ${what}`)).toEqual([
    'Home.Again: no box is called "Size.Option"',
    'Home.Label: no box is called "Size.Option". The fields, choices, sliders and switches on this page: Size',
    'Home.Below: no box is called "Size.Option"',
    'Home.Cover: no box is called "Size.Option"',
    'Home.Save: no box is called "Size.Option"',
  ]);
  expect(tree.arrows).toEqual([{ from: "Home.Save", to: "Shop.Option", does: "picks" }]);
  const withOptions = resolve({
    boxes: [
      {
        name: "Home",
        kind: "screen",
        inside: [
          { name: "Who", kind: "choice", words: "A name", takes: "search" },
          { name: "Again", same: "Who.Options" },
        ],
      },
      { name: "Shop", kind: "screen", inside: [{ name: "Options", kind: "button" }] },
    ],
    arrows: [{ from: "Home.Who", to: "Options", does: "picks" }],
  });
  expect(withOptions.wrong).toEqual([
    { box: "Home.Again", what: 'no box is called "Who.Options"' },
  ]);
  expect(withOptions.tree.arrows).toEqual([
    { from: "Home.Who", to: "Shop.Options", does: "picks" },
  ]);
});

it("refuses row or column on a choice that takes search", () => {
  for (const way of [{ row: true, wraps: true }, { column: true }] as const) {
    const { tree, wrong } = resolve(
      home({ name: "Who", kind: "choice", words: "A name", takes: "search", ...way }),
    );
    expect(wrong).toEqual([
      {
        box: "Home.Who",
        what: "a choice that takes search opens its list on a press, so it can't be a row or a column",
      },
    ]);
    expect(tree.boxes[0]?.inside).toEqual([
      { name: "Who", kind: "choice", words: "A name", takes: "search" },
    ]);
  }
});

it("normalizes lines on title, text, button, and link while keeping field fixed vs growing distinct", () => {
  const already = resolve(
    home(
      { name: "Bar", row: true, inside: [{ name: "Title", kind: "title", rest: true, lines: 1 }] },
      { name: "Body", kind: "text", lines: { upTo: 3 } },
      { name: "Action", kind: "button", lines: 1 },
      { name: "More", kind: "link", lines: { upTo: 2 } },
      { name: "Fixed", kind: "field", lines: 3 },
      { name: "Grows", kind: "field", lines: { upTo: 3 } },
    ),
  );
  expect(already.wrong).toEqual([]);
  // Already-normalized trees return the exact same root reference.
  expect(resolve(already.tree).tree).toBe(already.tree);

  const raw = resolve(
    home(
      { name: "Title", kind: "title", lines: { upTo: 1 } },
      { name: "Body", kind: "text", lines: 3 },
      { name: "Action", kind: "button", lines: 2 },
      { name: "More", kind: "link", lines: { upTo: 1 } },
      { name: "Fixed", kind: "field", lines: 3 },
      { name: "Grows", kind: "field", lines: { upTo: 3 } },
    ),
  );
  expect(raw.wrong).toEqual([]);
  expect(raw.tree.boxes[0]?.inside).toEqual([
    { name: "Title", kind: "title", lines: 1 },
    { name: "Body", kind: "text", lines: { upTo: 3 } },
    { name: "Action", kind: "button", lines: { upTo: 2 } },
    { name: "More", kind: "link", lines: 1 },
    { name: "Fixed", kind: "field", lines: 3 },
    { name: "Grows", kind: "field", lines: { upTo: 3 } },
  ]);
});
