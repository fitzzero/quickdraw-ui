// The pages that explain the wordings, and what the readers say to a mistake.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as blocks from "../blocks";
import * as marks from "../marks";
import { apply, PAGE as SMALL } from "../ops";
import * as ours from "../ours";
import { Wrong } from "../tree";
import { type Found, WORDINGS } from "./shared";

/** The words that are only names in the examples. */
const NAMES = ["home", "sidebar", "drawer", "empty"];

const wordsOf = (text: string): string[] => text.toLowerCase().match(/[a-z]+/g) ?? [];

/** Two lines as the models saw them, and as they are since we know better. */
const LINES = [
  [
    `"Save": button has it as its name too
`,
    `"Save": button has it as its name too.
             Links, fields and switches say something as well: "Mute": switch
`,
  ],
  [
    `12 place     middle, left, right, top, bottom, top left: it sits there, only as big as what is inside.
             turned 30 left. 400 behind Home, in front of Home, right of Home, left of Home, above Home,
             below Home
`,
    `12 place     middle, left, right, top, bottom, top left, top middle, bottom middle, left middle, right middle:
             it sits there, only as big as what is inside. turned 30 left. 400 behind Home, in front of Home,
             right of Home, left of Home, above Home, below Home
`,
  ],
] as const;

/** Whether a page is short enough, and names everything that its reader knows. */
export function pages(): Found {
  const known: Readonly<Record<string, readonly string[]>> = {
    marks: marks.KNOWN,
    blocks: [...blocks.FIRST, ...blocks.KNOWN, "-> Home: opens"],
    ours: ours.KNOWN,
  };
  const wrong = Object.entries(WORDINGS).flatMap(([name, { PAGE }]) => {
    const numbered = PAGE.split("\n").filter((line) => /^ ?\d+ /.test(line)).length;
    const there = new Set(wordsOf(PAGE));
    const missing = (known[name] ?? [])
      .flatMap(wordsOf)
      .filter((word) => !there.has(word) && !NAMES.includes(word));
    return [
      ...(numbered <= 14 ? [] : [`the page of ${name} has ${numbered} numbered lines`]),
      ...[...new Set(missing)].map((word) => `${name} knows "${word}", and its page doesn't`),
    ];
  });
  // Whoever only reads the page in docs/ has to find there what the code does. The prompts stay as they were.
  const shown = readFileSync(join(import.meta.dirname, "../../docs/short-text.md"), "utf8");
  const now = LINES.reduce((page, [then, since]) => page.replace(then, since), ours.PAGE);
  const old = [now, SMALL].filter((page) => !shown.includes(page));
  return {
    said: "3 pages with at most 14 lines, and no word that isn't on them",
    wrong: [
      ...wrong,
      ...old.map((page) => `docs/short-text.md lacks "${page.split("\n")[0]}" as it is now`),
    ],
  };
}

const MARKS: readonly (readonly [text: string, line: number])[] = [
  ["Save: button, 40 acent", 1],
  ["A: button\nB: over Nowhere", 2],
  ["A: only when empty", 1],
  ["Main\n  Hint: text\n  Hint: text", 3],
  ["A: scroll", 1],
  ["A: fill", 1],
  ["A: button\nA -> B: opens", 2],
  ['"Nothing here.": text', 1],
  ["A\n      B", 2],
  ["A\n\tB", 2],
  ["A\n   B", 2],
  ["A: 40 wide, 50 wide", 1],
  ["A: button, link", 1],
  ["A: 40 wide\nB: same as A, button", 2],
  ['Save: button "Save', 1],
  ["Home\n  Save\nShop\n  Save\n\nSave -> Home: opens", 6],
  ["A: over A", 1],
  ["A\n  B: over C\nC\n  D: over B", 2],
  [": button", 1],
  ["A.B: button", 1],
  ["A: only in a.b", 1],
  ["A: right of A", 1],
  ['B: text\nA: "Hello"', 2],
  ["B: row\nA: same as B, row", 2],
];

const BLOCKS: readonly (readonly [text: string, line: number])[] = [
  ["buton Save", 1],
  ["box A: rest", 1],
  ["over it", 1],
  ["-> A: opens", 1],
  ["box A\n-> A: opens", 2],
  ["box", 1],
  ["use Nowhere", 1],
  ["box A\n  state x\n    state y\n      box B", 3],
  ["box A: 40 wide, 50 wide", 1],
  ["box Main\n  text Hint\n  text Hint", 3],
  ["box A\n      box B", 2],
  ["Save: button", 1],
  ["box A\n  over it\n    box B\n  box B", 3],
  ["button Save\n  -> Confirm: opens", 2],
];

const START = "Bar: row\n  Save: button\n  Quit: button, many\n  Menu: over Save\n";

const OPS: readonly string[] = [
  "delete Save",
  "set Save: 40 wid",
  "set Save: not many",
  "move Save: after Gone",
  "move Save: up",
  "remove Save -> Quit",
  "add Bar.Save: button",
  "add Nowhere.Print: button",
  "rename Save: Quit",
  "rename Save to Quit",
  "remove Save",
  "set Gone: 40 wide",
];

/** What a mistake says, or nothing when nobody noticed it. */
function said(act: () => unknown): Wrong | undefined {
  try {
    act();
    return undefined;
  } catch (error) {
    return error instanceof Wrong ? error : undefined;
  }
}

/** A mistake is an error that names its line, and never another drawing. */
export function mistakes(): Found {
  const inText = (name: string, read: (text: string) => unknown, list: typeof MARKS): string[] =>
    list.flatMap(([text, line]) => {
      const error = said(() => read(text));
      return error?.line === line
        ? []
        : [`${name} says ${error ? `"${error.message}"` : "nothing"} to ${JSON.stringify(text)}`];
    });
  const start = marks.read(START);
  const small = OPS.flatMap((line) => {
    const { drawing, wrong } = apply(start, `\n${line}`, marks.readFact);
    const same = marks.write(drawing) === marks.write(start);
    return wrong.length === 1 && wrong[0]?.line === 2 && same
      ? []
      : [
          `the small change "${line}" gives ${wrong.map(({ message }) => message).join() || "no error"}`,
        ];
  });
  const near = [
    [said(() => marks.read("A: scroll")), 'did you mean "scrolls"?'],
    [said(() => marks.read("A: only when empty")), 'did you mean "only in empty"?'],
    [said(() => blocks.read("buton Save")), 'did you mean "button"?'],
  ].flatMap(([error, guess]) =>
    String(error).includes(String(guess))
      ? []
      : [`"${String(error)}" doesn't say ${String(guess)}`],
  );
  // What the page of the small changes shows has to work.
  const example = marks.read(
    "Toolbar: row\n  Save: button, many\nHeader\n  Logo: picture\nStats\nExplorer\nConfirm\n",
  );
  const shown = apply(example, SMALL.replace(/ {4,}.*$/gm, ""), marks.readFact).wrong;
  return {
    said: `${MARKS.length + BLOCKS.length + OPS.length} mistakes, each an error with its line`,
    wrong: [
      ...inText("Marks", marks.read, MARKS),
      ...inText("Blocks", blocks.read, BLOCKS),
      ...small,
      ...near,
      ...shown.map(({ message }) => `an example on the page of small changes fails: ${message}`),
    ],
  };
}
