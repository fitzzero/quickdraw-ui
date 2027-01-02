import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import {
  NEEDS_WORDS,
  ONLY_FIELD,
  ONLY_SPOKEN,
  resolve as checkTree,
  SHOWS_NO_WORDS,
} from "#bones/resolve";
import { readText, writeText } from "#bones/text";
import { type Box, entries, equal, type Facts, type Tree } from "#bones/tree";

/** What a text says when it's written again, and its mistakes with their lines. */
function again(text: string): { text: string; wrong: readonly string[] } {
  const { tree, wrong } = readText(text);
  return { text: writeText(tree), wrong: wrong.map(({ line, what }) => `line ${line}: ${what}`) };
}

it("writes one line a box, and the arrows at the end", () => {
  const inside: readonly Box[] = [
    { name: "New", kind: "button", words: "New" },
    { name: "Side", same: "Shop.Side" },
    { name: "Ask", over: "Home", at: "middle" },
  ];
  const tree: Tree = {
    boxes: [
      { name: "Home", kind: "screen", wide: 390, high: 844, inside },
      { name: "Shop", kind: "screen", inside: [{ name: "Side", inside: [{ name: "New" }] }] },
    ],
    arrows: [
      { from: "Home.New", to: "Home.Ask", does: "opens" },
      { from: "Shop.Side.New", to: "Home", does: "" },
    ],
  };
  const text = `Home: screen, 390 x 844
  "New": button
  Side: same as Shop.Side
  Ask: over Home, middle

Shop: screen
  Side
    New

Home.New -> Ask: opens
Side.New -> Home
`;
  expect(writeText(tree)).toBe(text);
  expect(readText(text)).toEqual({ tree, wrong: [] });
});

const LIST: Facts = { near: [{ side: "right of", to: "Save", by: 8 }] };
it.each<[line: string, facts: Facts]>([
  ['Hint: text "No chats yet."', { kind: "text", words: "No chats yet." }],
  ['Hint: text "Say \\"hi\\", or\\nnot"', { kind: "text", words: 'Say "hi", or\nnot' }],
  ['"Hint": link', { kind: "link", words: "Hint" }],
  ['Hint: text "Ada", example, 90 wide', { kind: "text", words: "Ada", example: true, wide: 90 }],
  ['"Hint": button, example', { kind: "button", words: "Hint", example: true }],
  ["Hint: switch", { kind: "toggle" }],
  ["Hint: 3D model, 200 x 160", { kind: "model", wide: 200, high: 160 }],
  ["Hint: 280 wide, 12 thick", { wide: 280, thick: 12 }],
  ["Hint: 64 high, row", { high: 64, row: true }],
  ["Hint: table, rest, scrolls", { table: true, rest: true, scrolls: true }],
  ["Hint: rest, many, scrolls", { rest: true, many: true, scrolls: true }],
  ["Hint: rest, scrolls from the end", { rest: true, scrolls: "from the end" }],
  ["Hint: switch, on, disabled", { kind: "toggle", on: true, disabled: true }],
  ['Hint: button "Go", 90 wide, on', { kind: "button", words: "Go", wide: 90, on: true }],
  ["Hint: field, rest, disabled", { kind: "field", rest: true, disabled: true }],
  ["Hint: choice, rest, disabled", { kind: "choice", rest: true, disabled: true }],
  ["Hint: slider, 200 wide, disabled", { kind: "slider", wide: 200, disabled: true }],
  ["Hint: field, 6 lines", { kind: "field", lines: 6 }],
  ["Hint: field, up to 5 lines", { kind: "field", lines: { upTo: 5 } }],
  [
    "Hint: field, 300 wide, 1 line, disabled",
    { kind: "field", wide: 300, lines: 1, disabled: true },
  ],
  ["Hint: over Save, top left", { over: "Save", at: "top left" }],
  ["Hint: 8 right of Save", LIST],
  [
    "Hint: right of Save, 400 behind Save",
    {
      near: [
        { side: "right of", to: "Save" },
        { side: "behind", to: "Save", by: 400 },
      ],
    },
  ],
  ["Hint: turned 30 left", { turned: 30 }],
  ["Hint: turned 45 right", { turned: -45 }],
])("knows what %s means", (line, facts) => {
  const { tree, wrong } = readText(`Save\n${line}\n`);
  expect(wrong).toEqual([]);
  expect(tree.boxes[1]).toEqual({ name: "Hint", ...facts });
  expect(writeText(tree)).toBe(`Save\n${line}\n`);
});

it.each<[line: string, left: string, wrong?: string]>([
  ["Wifi: switch, off", "Wifi: switch"],
  ["Log: scrolls from end", "Log: scrolls from the end"],
  ["Log: scrolls from the bottom, rest", "Log: rest, scrolls from the end"],
  [
    "Log: scrolls, scrolls from the end",
    "Log: scrolls",
    "`scrolls from the end` is left out: it contradicts what this line says before",
  ],
  ["Wifi: switch, on, enabled", "Wifi: switch, on"],
  [
    "Runs: table, column",
    "Runs: table",
    "`column` is left out: it contradicts what this line says before",
  ],
  ["Runs: column, table", "Runs", "`table` is left out: it contradicts what this line says before"],
  [
    "Runs: row, column",
    "Runs: row",
    "`column` is left out: it contradicts what this line says before",
  ],
  ["Wifi: disabled, on, switch", "Wifi: switch, on, disabled"],
  // Whoever says that a button is off means that nobody can press it.
  [
    'Go: button "Go now", off',
    'Go: button "Go now"',
    "`off` is left out: it isn't on. What is there but can't be used is `disabled`",
  ],
  [
    "Hint: text, disabled",
    "Hint: text",
    "`disabled` is left out: only a button, a link, a field, a choice, a slider or a switch can be disabled",
  ],
  [
    "Name: field, on",
    "Name: field",
    "`on` is left out: only a button, a link or a switch can be on",
  ],
  // Whoever writes words there means what it's for, and the sentence says how that goes.
  ['Loud: slider "Loudness"', "Loud: slider", `\`"Loudness"\` is left out: ${SHOWS_NO_WORDS}`],
  ['"Loud": slider', "Loud: slider", `\`"Loud"\` is left out: ${SHOWS_NO_WORDS}`],
  ["Loud: slider, row", "Loud: slider", `\`row\` is left out: ${SHOWS_NO_WORDS}`],
  ["Loud: slider, column", "Loud: slider", `\`column\` is left out: ${SHOWS_NO_WORDS}`],
])("reads how something is that one can use: %s", (line, left, wrong) => {
  expect(again(line)).toEqual({ text: `${left}\n`, wrong: wrong ? [`line 1: ${wrong}`] : [] });
});

it.each<[line: string, left: string, wrong?: string]>([
  ['Who: text, example "Ada"', 'Who: text "Ada", example'],
  ['Who: example, "Ada", text', 'Who: text "Ada", example'],
  ["Who: text, example", "Who: text", `\`example\` is left out: ${NEEDS_WORDS}`],
  ["Who: same as Shop, example", "Who: same as Shop", `\`example\` is left out: ${NEEDS_WORDS}`],
  ['Who: picture "Ada", example', 'Who: picture "Ada"', `\`example\` is left out: ${ONLY_SPOKEN}`],
  // The title of a page is never one, because nobody asks code for it.
  ['Who: screen "Ada", example', 'Who: screen "Ada"', `\`example\` is left out: ${ONLY_SPOKEN}`],
  // Whatever takes the words away takes that along, and says one thing about one mistake.
  [
    'Who: "Ada", example',
    "Who",
    '`"Ada", example` is left out: "Who" says something, so it needs a kind, such as text or button',
  ],
  [
    'Who: button "", example',
    "Who: button",
    '`"", example` is left out: a button needs words, because not everybody can see it',
  ],
  [
    'Who: text "Ada", exampel',
    'Who: text "Ada"',
    "I don't know `exampel`, so it's left out. Did you mean `example`?",
  ],
  [
    'Who: text "Ada", example "Ben"',
    'Who: text "Ada"',
    '`example "Ben"` is left out: it contradicts what this line says before',
  ],
])("reads that words are only an example: %s", (line, left, wrong) => {
  expect(again(`Shop\n${line}`)).toEqual({
    text: `Shop\n${left.includes("screen") ? "\n" : ""}${left}\n`,
    wrong: wrong ? [`line 2: ${wrong}`] : [],
  });
});

it.each<[line: string, left: string, wrong?: string]>([
  // Nobody counts letters to say it right.
  ["Say: field, 1 lines", "Say: field, 1 line"],
  ["Say: field, 5 line, rest", "Say: field, 5 lines, rest"],
  ["Say: field, up to 1 lines", "Say: field, up to 1 line"],
  [
    "Say: field, up tp 5 lines",
    "Say: field",
    "I don't know `up tp 5 lines`, so it's left out. Did you mean `up to 5 lines`?",
  ],
  [
    "Say: field, 6 lnes",
    "Say: field",
    "I don't know `6 lnes`, so it's left out. Did you mean `6 lines`?",
  ],
  [
    "Say: field, 6 lines, up to 5 lines",
    "Say: field, 6 lines",
    "`up to 5 lines` is left out: it contradicts what this line says before",
  ],
  [
    "Say: field, 0 lines",
    "Say: field",
    "`0 lines` is left out: lines wants a whole number above 0, not 0",
  ],
  [
    "Say: field, up to 2.5 lines",
    "Say: field",
    "`up to 2.5 lines` is left out: lines wants a whole number above 0, not 2.5",
  ],
  ["Say: text, 3 lines", "Say: text, up to 3 lines"],
  ["Say: text, up to 1 line", "Say: text, 1 line"],
  ["Say: title, 1 line", "Say: title, 1 line"],
  ["Say: button, 2 lines", "Say: button, up to 2 lines"],
  ["Say: link, up to 4 lines", "Say: link, up to 4 lines"],
  ["Say: picture, 3 lines", "Say: picture", `\`3 lines\` is left out: ${ONLY_FIELD}`],
  ["Say: switch, 2 lines", "Say: switch", `\`2 lines\` is left out: ${ONLY_FIELD}`],
  [
    "Say: same as Shop, up to 3 lines",
    "Say: same as Shop",
    `\`up to 3 lines\` is left out: ${ONLY_FIELD}`,
  ],
  [
    "Say: field, 200 high, 6 lines",
    "Say: field, 200 high",
    '`6 lines` is left out: "Say" can\'t be 200 high and 6 lines high',
  ],
])("reads how many lines a field has: %s", (line, left, wrong) => {
  expect(again(`Shop\n${line}`)).toEqual({
    text: `Shop\n${left}\n`,
    wrong: wrong ? [`line 2: ${wrong}`] : [],
  });
});

it("knows in which state of the box around it a box is there", () => {
  const text = "List\n  Hint: 40 high, only in empty\n";
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  expect(tree.boxes[0]?.inside).toEqual([{ name: "Hint", high: 40, onlyIn: "empty" }]);
  expect(writeText(tree)).toBe(text);
});

it.each(readdirSync("drawings"))("loses nothing of drawings/%s", async (file) => {
  const { default: tree } = (await import(resolve("drawings", file))) as { default: Tree };
  const { tree: back, wrong } = readText(writeText(tree));
  expect(wrong).toEqual([]);
  expect(back.boxes).toEqual(tree.boxes);
  expect(equal(back, tree)).toBe(true);
});

const UNKNOWN = "so it's left out";
const WORDS_NEED_A_NAME = "words with . : , / or quotes need a name of their own, like Hint: text";
/** A text, what is left of it, and what is said about the rest. */
const mistakes: readonly (readonly [text: string, left: string, ...wrong: readonly string[]])[] = [
  ["Save: button, red", "Save: button", `line 1: I don't know \`red\`, ${UNKNOWN}`],
  [
    "Save: scroll",
    "Save",
    `line 1: I don't know \`scroll\`, ${UNKNOWN}. Did you mean \`scrolls\`?`,
  ],
  [
    'Save: buton "Go", 120 wid',
    "Save",
    `line 1: I don't know \`buton "Go"\`, ${UNKNOWN}. Did you mean \`button "Go"\`?`,
    `line 1: I don't know \`120 wid\`, ${UNKNOWN}. Did you mean \`120 wide\`?`,
  ],
  [
    "Hint: only when empty",
    "Hint",
    `line 1: I don't know \`only when empty\`, ${UNKNOWN}. Did you mean \`only in empty\`?`,
  ],
  // Nothing is around a box at the top. So nothing could have that state.
  [
    "Hint: only in empty, 40 high",
    "Hint: 40 high",
    "line 1: `only in empty` is left out: \"Hint\" isn't in any box, so it can't be there only sometimes",
  ],
  [
    "Hint: turned left",
    "Hint",
    `line 1: I don't know \`turned left\`, ${UNKNOWN}. Did you mean \`turned 9 left\`?`,
  ],
  [
    'Hint: "Hello"',
    "Hint",
    'line 1: `"Hello"` is left out: "Hint" says something, so it needs a kind, such as text or button',
  ],
  ['Save: rest, button "Go', "Save: rest", 'line 1: `button "Go` is left out: a quote is missing'],
  [
    "Save: 40 wide, button, 50 wide",
    "Save: button, 40 wide",
    "line 1: `50 wide` is left out: it contradicts what this line says before",
  ],
  [
    "Save: 0 wide, button",
    "Save: button",
    "line 1: `0 wide` is left out: wide wants a whole number above 0, not 0",
  ],
  [
    "Save\n\nHint: over Sve, below Save",
    "Save\nHint: below Save",
    'line 3: `over Sve` is left out: no box is called "Sve"',
  ],
  // A side is one slot. And of several places, only the one goes that can't be.
  [
    "Lair\nMap: right of Lair, 40 right of Lair, 0 below Lair, above Lair",
    "Lair\nMap: right of Lair, above Lair",
    "line 2: `40 right of Lair` is left out: it contradicts what this line says before",
    "line 2: `0 below Lair` is left out: below wants a whole number above 0, not 0",
  ],
  ["Save\nSave -> Ask: opens", "Save", 'line 2: no box is called "Ask"'],
  [
    "Save\nAsk\nSave -> Ask: opens\nSave -> Ask: closes",
    "Save\nAsk\n\nSave -> Ask: opens",
    "line 4: Save -> Ask is there already",
  ],
  [
    "Home\n      Save",
    "Home\n  Save",
    "line 2: indented too far, so it counts as inside the box above",
  ],
  ["Home\n   Save", "Home\n  Save", "line 2: indented by 3 spaces, and a level is 2"],
  // A box that can't stay takes along what is in it, and that's said too.
  [
    "Home\n  Save\n  save\n    Icon\n    Hint",
    "Home\n  Save",
    `line 3: "Save" is already there, give one of them another name. So the 2 boxes in it can't stay either`,
  ],
  ['Save\n"Nothing here.": text', "Save", `line 2: ${WORDS_NEED_A_NAME} "Nothing here."`],
  ['Save\n"x -> y": text', "Save", `line 2: ${WORDS_NEED_A_NAME} "x -> y"`],
  [
    'Home\n  "Mon–Fri 9:00–18:00": text',
    "Home",
    `line 2: ${WORDS_NEED_A_NAME} "Mon–Fri 9:00–18:00"`,
  ],
  [
    'Home\n  "Mon-Fri 9:00-18:00": text',
    "Home",
    `line 2: ${WORDS_NEED_A_NAME} "Mon-Fri 9:00-18:00"`,
  ],
  ['Home\n  "Mon-Fri 9:00-18:00"', "Home", `line 2: ${WORDS_NEED_A_NAME} "Mon-Fri 9:00-18:00"`],
  [
    'Home\n  "Save: now": button',
    "Home",
    'line 2: words with . : , / or quotes need a name of their own, like Hint: button "Save: now"',
  ],
  ['Home\n  "Say \\"hi\\"": text', "Home", `line 2: ${WORDS_NEED_A_NAME} "Say \\"hi\\""`],
  [
    '"Save": button\n"Save": button',
    '"Save": button',
    `line 2: "Save" is already there, give one of them another name`,
  ],
  [
    'Head\nTop: same as Head, button "Go"',
    'Head\nTop: button "Go"',
    `line 2: \`same as Head\` is left out: "Top" is a part used again, so it can't hold anything of its own`,
  ],
  // One mistake after another, in the order of the lines.
  [
    "Save: over Nowhere\nHint: huge\nSave",
    "Save\nHint",
    'line 1: `over Nowhere` is left out: no box is called "Nowhere"',
    `line 2: I don't know \`huge\`, ${UNKNOWN}`,
    `line 3: "Save" is already there, give one of them another name`,
  ],
];
it.each(mistakes)("reads what it can of %j", (text, left, ...wrong) => {
  expect(again(text)).toEqual({ text: `${left}\n`, wrong });
});

it.each([
  [
    "a comma in place of the colon",
    "Head, row, 56 high\nSave -> Head, opens\nSave",
    "Head: 56 high, row\nSave\n\nSave -> Head: opens\n",
  ],
  [
    "the words of typed code",
    "Dark: toggle\nPage: column, rest\nGap: box, 8 high",
    "Dark: switch\nPage: rest\nGap: 8 high\n",
  ],
  [
    "quotes that nobody needs",
    '"Head": 56 high\n"Save": button "Go"\nHint: over "Head"',
    'Head: 56 high\nSave: button "Go"\nHint: over Head\n',
  ],
  ["a size without spaces", "Home: screen, 390x844", "Home: screen, 390 x 844\n"],
  [
    "sizes as on the web, and places as in typed code",
    "Home: screen, 390px x 844px\n  Save: button, 64px high, at bottom\n  Hint: 8 px below Save, at the top left",
    "Home: screen, 390 x 844\n  Save: button, 64 high, bottom\n  Hint: top left, 8 below Save\n",
  ],
  [
    "four spaces a level",
    "Home\n    Head\n        Save\n    List",
    "Home\n  Head\n    Save\n  List\n",
  ],
  ["tabs", "Home\n\tHead\n\t\tSave\n\tList", "Home\n  Head\n    Save\n  List\n"],
  ["a text out of a chat", "```\n  Home\n    Head\n\n  Shop\n```", "Home\n  Head\nShop\n"],
  [
    "a text out of a chat, with four spaces a level",
    "  Home\n      Head\n          Save",
    "Home\n  Head\n    Save\n",
  ],
  ["an arrow without a space", "Save\nAsk\nSave->Ask", "Save\nAsk\n\nSave -> Ask\n"],
  ["one thing said twice", "Head: rest, rest", "Head: rest\n"],
  ["a space before the colon", "Head : rest", "Head: rest\n"],
  [
    "two pages without anything in them",
    "Home: screen\nShop: screen",
    "Home: screen\n\nShop: screen\n",
  ],
  ["a backslash that isn't JSON", String.raw`Path: text "C:\dir"`, `Path: text "C:\\\\dir"\n`],
  [
    "arrows as chats write them",
    "One\nTwo\nThree\nOne → Two: opens\nTwo ⟶ Three\nThree => One: goes back",
    "One\nTwo\nThree\n\nOne -> Two: opens\nTwo -> Three\nThree -> One: goes back\n",
  ],
  [
    "sizes with height, width and tall",
    "Home: screen, width 390, height 844\n  Bar: 64 px tall, row\n  Save: button, 120px wide\n  Side: width: 240px, height: 400 px",
    "Home: screen, 390 x 844\n  Bar: 64 high, row\n  Save: button, 120 wide\n  Side: 240 x 400\n",
  ],
  [
    "curly quotes around words while keeping quotes inside them",
    'One: text “Three”\nTwo: text „Three“\nSingle: text ‘Three’\nFour: text “Say ‘hi’ to Ada’s cat”\nFive: text ‘Say “hi” to Ben’s dog’\nSix: text “Say "hi"”\nSeven: text "Say “hi” and ‘bye’"',
    'One: text "Three"\nTwo: text "Three"\nSingle: text "Three"\nFour: text "Say ‘hi’ to Ada’s cat"\nFive: text "Say “hi” to Ben’s dog"\nSix: text "Say \\"hi\\""\nSeven: text "Say “hi” and ‘bye’"\n',
  ],
])("understands %s", (_, text, written) => {
  expect(again(text)).toEqual({ text: written, wrong: [] });
});

it("goes 100 levels deep, and says so", () => {
  const { tree, wrong } = readText(
    Array.from({ length: 1000 }, (_, k) => `${"  ".repeat(k)}Box`).join("\n"),
  );
  expect(entries(tree)).toHaveLength(100);
  expect(wrong).toHaveLength(900);
  expect(wrong[0]).toEqual({ line: 101, what: "a drawing is at most 100 levels deep" });
});

// With the square of its length, each of these would take minutes.
it.each([
  ["lines", "Save\n".repeat(300_000)],
  ["spaces", `Save${" ".repeat(400_000)}Go: button`],
  ["facts", `Save: ${"40 wide, ".repeat(100_000)}`],
  ["letters that say nothing", `Save: ${"x".repeat(400_000)}`],
  ["quotes", `Save: ${'"a'.repeat(200_000)}`],
])("gets through a text with far too many %s", (_, text) => {
  expect(entries(readText(text).tree)).toHaveLength(1);
});

it("says whether two drawings are the same, whatever the order of their arrows", () => {
  const one = readText("Home: 40 wide\n  Save\n\nSave -> Home\nHome -> Save: opens").tree;
  const two = readText("Home: 40 wide\n  Save\n\nHome -> Save: opens\nSave -> Home").tree;
  expect(equal(one, two)).toBe(true);
  expect(equal(one, { ...two, arrows: two.arrows.slice(1) })).toBe(false);
  expect(
    equal(one, readText("Home: 41 wide\n  Save\n\nSave -> Home\nHome -> Save: opens").tree),
  ).toBe(false);
  // Neighbors have an order.
  expect(equal(readText("Save\nHome").tree, readText("Home\nSave").tree)).toBe(false);
  expect(entries(readText("").tree)).toEqual([]);
});

it("refuses the four names and sizes that short text could not bring back", () => {
  for (const badName of ["```", "```js", "a\u2028b", "a\u2029b", "x\\"]) {
    const { tree, wrong } = checkTree({
      boxes: [{ name: badName, kind: "button", words: badName }],
      arrows: [],
    });
    expect(tree.boxes).toEqual([]);
    expect(wrong.length).toBeGreaterThan(0);
  }
  const badState = checkTree({
    boxes: [{ name: "Home", inside: [{ name: "Hint", onlyIn: "empty\u2028now" }] }],
    arrows: [],
  });
  expect(badState.tree.boxes[0]?.inside?.[0]?.onlyIn).toBeUndefined();
  expect(badState.wrong).toHaveLength(1);

  const huge = checkTree({
    boxes: [{ name: "Home", wide: 1e21, high: 1_000_001, turned: 1e21 }],
    arrows: [],
  });
  expect(huge.tree.boxes[0]).toEqual({ name: "Home" });
  expect(huge.wrong).toHaveLength(3);
});

it("keeps backslashes in a box's name when its words are the same", () => {
  const { tree, wrong } = checkTree({
    boxes: [
      { name: String.raw`Yes\no`, kind: "button", words: String.raw`Yes\no` },
      { name: String.raw`A\u0042`, kind: "text", words: String.raw`A\u0042` },
    ],
    arrows: [],
  });
  expect(wrong).toEqual([]);
  expect(readText(writeText(tree))).toEqual({ tree, wrong: [] });
});

it("reads and writes open choices with example options, several, and ticks", () => {
  const text = `Booking: screen
  Size: choice "Small", "Medium", "Large", row
  Extras: choice "Breakfast", "Parking", column, several
  Tags: choice "Urgent", "Mine", several
  "Packed": tick, on
  Terms: tick "I've read the terms", disabled
`;
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  expect(tree.boxes[0]?.inside).toEqual([
    { name: "Size", kind: "choice", words: "Small", moreWords: ["Medium", "Large"], row: true },
    {
      name: "Extras",
      kind: "choice",
      words: "Breakfast",
      moreWords: ["Parking"],
      column: true,
      several: true,
    },
    { name: "Tags", kind: "choice", words: "Urgent", moreWords: ["Mine"], several: true },
    { name: "Packed", kind: "tick", words: "Packed", on: true },
    { name: "Terms", kind: "tick", words: "I've read the terms", disabled: true },
  ]);
  expect(writeText(tree)).toBe(text);
  expect(again("Packed: tick, off\n")).toEqual({ text: "Packed: tick\n", wrong: [] });
  expect(again('Size: choice "S", "M", row, column\n')).toEqual({
    text: 'Size: choice "S", "M", row\n',
    wrong: ["line 1: `column` is left out: it contradicts what this line says before"],
  });
});
