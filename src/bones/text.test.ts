import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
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
  ["Hint: switch", { kind: "toggle" }],
  ["Hint: 3D model, 200 x 160", { kind: "model", wide: 200, high: 160 }],
  ["Hint: 280 wide, 12 thick", { wide: 280, thick: 12 }],
  ["Hint: 64 high, row", { high: 64, row: true }],
  ["Hint: rest, many, scrolls", { rest: true, many: true, scrolls: true }],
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
  ["Hint: turned 45 right, only in empty", { turned: -45, onlyIn: "empty" }],
])("knows what %s means", (line, facts) => {
  const { tree, wrong } = readText(`Save\n${line}\n`);
  expect(wrong).toEqual([]);
  expect(tree.boxes[1]).toEqual({ name: "Hint", ...facts });
  expect(writeText(tree)).toBe(`Save\n${line}\n`);
});

it.each(readdirSync("drawings"))("loses nothing of drawings/%s", async (file) => {
  const { default: tree } = (await import(resolve("drawings", file))) as { default: Tree };
  const { tree: back, wrong } = readText(writeText(tree));
  expect(wrong).toEqual([]);
  expect(back.boxes).toEqual(tree.boxes);
  expect(equal(back, tree)).toBe(true);
});

const UNKNOWN = "so it's left out";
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
  ['Save: rest, button "Go', "Save: rest", 'line 1: `button "Go` is left out: a quote is missing'],
  [
    "Save: 40 wide, button, 50 wide",
    "Save: button, 40 wide",
    "line 1: `50 wide` is left out: it contradicts what this line says before",
  ],
  ["Save: 0 wide", "Save", "line 1: wide wants a whole number above 0, not 0"],
  ["Save\n\nHint: over Sve", "Save\nHint", 'line 3: no box is called "Sve"'],
  ["Save\nSave -> Ask: opens", "Save", 'line 2: no box is called "Ask"'],
  [
    "Save\nAsk\nSave -> Ask: opens\nSave -> Ask: closes",
    "Save\nAsk\n\nSave -> Ask: opens",
    "line 4: there is an arrow Save -> Ask already, and one is enough",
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
  [
    'Save\n"Nothing here.": text',
    "Save",
    "line 2: a name can't hold . : , / quotes or ->, so give these words a name of their own: Nothing here.",
  ],
  // One mistake after another, in the order of the lines.
  [
    "Save: over Nowhere\nHint: huge\nSave",
    "Save\nHint",
    'line 1: no box is called "Nowhere"',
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
    "four spaces a level",
    "Home\n    Head\n        Save\n    List",
    "Home\n  Head\n    Save\n  List\n",
  ],
  ["tabs", "Home\n\tHead\n\t\tSave\n\tList", "Home\n  Head\n    Save\n  List\n"],
  ["a text out of a chat", "```\n  Home\n    Head\n\n  Shop\n```", "Home\n  Head\nShop\n"],
  ["one thing said twice", "Head: rest, rest", "Head: rest\n"],
  ["a backslash that isn't JSON", String.raw`Path: text "C:\dir"`, `Path: text "C:\\\\dir"\n`],
])("understands %s", (_, text, written) => {
  expect(again(text)).toEqual({ text: written, wrong: [] });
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
