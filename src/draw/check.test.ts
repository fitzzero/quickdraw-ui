// What TypeScript 5.9 says about a drawing. A good message breaks without anybody noticing, so
// each one stands here with its line and its beginning.
import { resolve } from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";
import { seek } from "#bones/address";
import { type Box, entries, type Tree } from "#bones/tree";
import * as words from "#draw/index";

const IMPORT = `import { ${Object.keys(words).join(", ")} } from "@fitzzero/quickdraw-ui/draw";\n`;

/** A file that is only here. The compiler sees it beside the real drawings. */
const FILE = resolve("drawings/only-in-this-test.ts");
let [code, version] = ["", 0];
const read = (file: string): string | undefined => (file === FILE ? code : ts.sys.readFile(file));
const { config } = ts.readConfigFile("tsconfig.shared.json", (file) => ts.sys.readFile(file)) as {
  config: unknown;
};
const { options } = ts.parseJsonConfigFileContent(config, ts.sys, resolve("."));
/** TypeScript as an editor runs it. */
const editor = ts.createLanguageService({
  getCompilationSettings: () => ({ ...options, noUnusedLocals: false }),
  getScriptFileNames: () => [FILE],
  getScriptVersion: (file) => (file === FILE ? String(version) : "0"),
  getScriptSnapshot: (file) => ts.ScriptSnapshot.fromString(read(file) ?? ""),
  getCurrentDirectory: () => resolve("."),
  getDefaultLibFileName: ts.getDefaultLibFilePath,
  fileExists: (file) => file === FILE || ts.sys.fileExists(file),
  readFile: read,
});
function open(text: string): void {
  code = IMPORT + text;
  version += 1;
}

/** What the compiler says about these boxes, each with its line, counted from the first box. */
function compile(boxes: string): readonly { readonly line: number; readonly says: string }[] {
  open(`export default drawing({\n${boxes}\n});\n`);
  return editor.getSemanticDiagnostics(FILE).map(({ start = 0, messageText }) => ({
    line: code.slice(0, start).split("\n").length - 2,
    says: ts.flattenDiagnosticMessageText(messageText, "\n"),
  }));
}

const NO_BOX = "there is no such box";
const WORDS_FIRST = "words come once, right after the kind: button(words).wide(120)";
const SAYS_NOTHING = "a plain box says nothing, so give it a kind: text(words)";
type Mistake = [mistake: string, boxes: string, line: number, says: string];
const mistakes: readonly Mistake[] = [
  [
    "a plain box that holds others",
    "Main: box.rest({ Hint: text }),",
    1,
    `Argument of type '{ Hint: Says<"text">; }' is not assignable to parameter of type '"a box that holds others is a row({ ... }) or a column({ ... })"'.`,
  ],
  [
    "a button that holds others",
    "Save: button({ Icon: picture }),",
    1,
    `Argument of type '{ Icon: Says<"picture">; }' is not assignable to parameter of type '"a box that holds others says .row or .column before its boxes"'.`,
  ],
  [
    "a part used again that holds something",
    `Bar: row,\nSide: same("Bar")({ Save: button }),`,
    2,
    `Argument of type '{ Save: Says<"button">; }' is not assignable to parameter of type '"a part used again can't hold anything of its own"'.`,
  ],
  [
    "words after another fact",
    `Bar: row,\nSave: button.wide(120)("Save").to("Bar", "opens"),`,
    2,
    `Argument of type '"Save"' is not assignable to parameter of type '"${WORDS_FIRST}"'.`,
  ],
  [
    "a title after another fact",
    `Home: screen.wide(390)("My home")({ Hint: text }),`,
    1,
    `Argument of type '"My home"' is not assignable to parameter of type '"${WORDS_FIRST}"'.`,
  ],
  [
    "a plain box that says something",
    `Main: box("Hello"),`,
    1,
    `Argument of type '"Hello"' is not assignable to parameter of type '"${SAYS_NOTHING}"'.`,
  ],
  [
    "a word that doesn't exist",
    "List: column.rest.scrols({ Hint: text }),",
    1,
    `Property 'scrols' does not exist on type 'Holder<"column", never>'. Did you mean 'scrolls'?`,
  ],
  [
    "a kind that doesn't exist",
    `Save: buton("Save"),`,
    1,
    "Cannot find name 'buton'. Did you mean 'button'?",
  ],
  [
    "a place that doesn't exist",
    `Ask: box.at("midle"),`,
    1,
    `Argument of type '"midle"' is not assignable to parameter of type '"middle" | "left" | "right" | "top"`,
  ],
  [
    "a size in quotes",
    `Bar: row,\nHead: row.high("56"),`,
    2,
    "Argument of type 'string' is not assignable to parameter of type 'number'.",
  ],
  [
    "a number for the words",
    "Save: button(5),",
    1,
    "Argument of type 'number' is not assignable to parameter of type 'string'.",
  ],
  [
    "a word without its brackets",
    "Main: column.wide.rest,",
    1,
    `Property 'rest' does not exist on type '(size: number) => Holder<"column", never>'.`,
  ],
  [
    "brackets behind a word that has none",
    "Main: column.rest(),",
    1,
    "Expected 1 arguments, but got 0.",
  ],
  [
    "a fact after the boxes",
    "Main: column({ Hint: text }).rest,",
    1,
    `Property 'rest' does not exist on type 'Drawn<"column", never, { Hint: Says<"text">; }>'.`,
  ],
  [
    "a row that is a column too",
    "Bar: row.column({ Save: button }),",
    1,
    "Property 'column' does not exist on type 'Holder<\"row\", never>'.",
  ],
  [
    "a screen in a screen",
    "Home: screen({\n  Map: screen,\n}),",
    2,
    "Type 'Screen' is not assignable to type 'AnyBox'.",
  ],
  [
    "something that is no box",
    "Home: screen({\n  Save: 5,\n}),",
    2,
    "Type 'number' is not assignable to type 'AnyBox'.",
  ],
  [
    "a state with a box instead of boxes",
    "List: column.states({ empty: text }),",
    1,
    `Type 'Says<"text">' is not assignable to type '{ readonly [x: string]: AnyBox; }'.`,
  ],
  [
    "one name twice",
    "Save: button,\nSave: button,",
    2,
    "An object literal cannot have multiple properties with the same name.",
  ],
  [
    "one name in two states",
    "List: column.states({\n  empty: { Hint: text },\n  failed: { Hint: text },\n}),",
    2,
    `Property '"Hint is in another state too, give one of them another name"' is missing in type 'Says<"text">'`,
  ],
  [
    "a dot in a name",
    `Home: screen({ "Next.js": text }),`,
    1,
    `Property '"Home.Next.js: a name can't hold . : , / quotes or ->"' is missing in type`,
  ],
  [
    "a name that fill needs",
    `Home: screen({ Row: row({ label: text("Plan"), value: text }) }),`,
    1,
    `Property '"Home.Row.value: this name is a word of fill, so start it with a capital letter"' is missing in type`,
  ],
  [
    "a number as a name",
    `Keys: screen({\n  1: button("1"),\n}),`,
    1,
    `Property '"Keys.1: a number alone can't be a name, so put a word before it"' is missing in type`,
  ],
  [
    "a box in front of the one it's inside of",
    `Settings: screen({ Ask: column.inFrontOf("Settings") }),`,
    1,
    `Property '"Settings.Ask -> Settings: a box can't stand beside, behind or in front of the one it's inside of. To cover it, say over"' is missing in type`,
  ],
  [
    "an arrow into nowhere",
    `Ask: column,\nHome: screen({\n  Save: button.to("Aks", "opens"),\n}),`,
    2,
    `Property '"Home.Save -> Aks: ${NO_BOX}"' is missing in type`,
  ],
  [
    "a box over nothing",
    `Home: screen({ Ask: column.over("Hmoe") }),`,
    1,
    `Property '"Home.Ask -> Hmoe: ${NO_BOX}"' is missing in type`,
  ],
  [
    "a box behind nothing",
    `Map: screen.behind("Hmoe", 400),`,
    1,
    `Property '"Map -> Hmoe: ${NO_BOX}"' is missing in type`,
  ],
  [
    "a part that isn't there",
    `Home: screen({ Side: same("Home.Sidebar") }),`,
    1,
    `Property '"Home.Side -> Home.Sidebar: ${NO_BOX}"' is missing in type`,
  ],
  [
    "an address that fits two boxes",
    `Home: screen({\n  Top: row({ Save: button }),\n  End: row({ Save: button }),\n  Hint: text.to("Save"),\n}),`,
    1,
    `Property '"Home.Hint -> Save: two boxes are called that"' is missing in type`,
  ],
  // It starts with one of them. Fixing that one brings up the other.
  [
    "two arrows into nowhere",
    `Home: screen({\n  Save: button.to("Aks"),\n  Hint: text.to("Kas"),\n}),`,
    1,
    `Property '"Home.Hint -> Kas: ${NO_BOX}"' is missing in type`,
  ],
];
it.each(mistakes)("refuses %s", (_, boxes, line, says) => {
  const [first] = compile(boxes);
  expect(first?.says.slice(0, says.length)).toBe(says);
  expect(first?.line).toBe(line);
});

it.each([
  // Whatever is refused still counts, so an arrow to what is in it isn't wrong too.
  `Main: box({ Save: button }),`,
  `Main: button({ Save: button }),`,
  `Main: row("Hello")({ Save: button }),`,
  // A name that nobody knows is `any`, and that fits everything.
  `Save: buton("Save"),`,
])("says one thing about one mistake: %s", (boxes) => {
  expect(compile(`Home: screen({ ${boxes} Hint: text.to("Save") }),`)).toHaveLength(1);
});

it("takes an address exactly when the tree finds it", () => {
  const box = (name: string, ...inside: readonly Box[]): Box => ({ name, inside });
  const row = box("Row", box("Save"), box("Name", box("Bold")));
  const tree: Tree = {
    boxes: [
      box("Home", box("Menu", box("Menu"), box("Save")), box("List", row)),
      box("Shop", box("List", box("Price")), box("Bold")),
    ],
    arrows: [],
  };
  // Every address with whatever can be left out of it, and some in the wrong order.
  const parts = (names: readonly string[]): readonly string[][] =>
    names.length === 0
      ? [[]]
      : parts(names.slice(1)).flatMap((rest) => [rest, [names[0] ?? "", ...rest]]);
  const whole = entries(tree).map(({ path }) => path.split("."));
  const all = whole.flatMap((names) => [...parts(names), [...names].reverse()]);
  const addresses = [...new Set(all.map((names) => names.join(".")))].filter(Boolean);

  const write = ({ name, inside = [] }: Box): string =>
    `${name}: ${inside.length === 0 ? "text" : `column({ ${inside.map(write).join(", ")} })`}`;
  const arrows = addresses.map((address, at) => `"to ${at}": text.to("${address}")`);
  const refused = compile([...tree.boxes.map(write), ...arrows].join(",\n")).map(({ line }) =>
    addresses.at(line - 1 - tree.boxes.length),
  );
  const lost = addresses.filter((address) => typeof seek(tree, address) === "string");
  expect(refused).toEqual(lost);
  expect([addresses.length, lost.length]).toEqual([63, 15]);
});

const FACTS =
  "above at behind below high inFrontOf leftOf many onlyIn over rest rightOf scrolls thick to turned wide";
it.each([
  ["box.", `${FACTS} row column`],
  ['button("Save").', `${FACTS} row column`],
  ["service.row.", `${FACTS} states`],
  ["column.", `${FACTS} states`],
  ["screen.", `${FACTS} states row`],
  ['same("Menu").', FACTS],
  // After its boxes there is nothing more to say.
  ["column({}).", ""],
  ["words.", Object.keys(words).join(" ")],
])("lists behind %s only what fits, with a line that explains it", (start, expected) => {
  open(`import * as words from "@fitzzero/quickdraw-ui/draw";\nexport const one = ${start};\n`);
  const at = code.lastIndexOf(";");
  const names =
    editor.getCompletionsAtPosition(FILE, at, {})?.entries.map(({ name }) => name) ?? [];
  expect([...names].sort()).toEqual(expected.split(" ").filter(Boolean).sort());
  const silent = names.filter((name) => {
    const about = editor.getCompletionEntryDetails(FILE, at, name, {}, undefined, {}, undefined);
    return ts.displayPartsToString(about?.documentation) === "";
  });
  expect(silent).toEqual([]);
});
