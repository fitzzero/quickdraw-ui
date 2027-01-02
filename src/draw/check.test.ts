// What TypeScript 5.9 says about a drawing. A good message breaks without anybody noticing, so
// each one stands here with its line and its beginning.
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { expect, it } from "vitest";
import { seek, whole as allThatIsSaid } from "#bones/address";
import { IS_SMALL, isSmall } from "#bones/names";
import { type Needed, needs, type Own } from "#bones/needs";
import { type Box, entries, isUsed, type Tree } from "#bones/tree";
import * as every from "#draw/index";
import { AMONG, SHOWS_NOTHING } from "#draw/sentences";
import { Compiler, type Said } from "../../scripts/compiler";

const IMPORT = `import { ${Object.keys(every).join(", ")}, type Fill, type Words } from "@fitzzero/quickdraw-ui/draw";\n`;

const compiler = new Compiler("drawings/only-in-this-test.ts");
const { editor, file } = compiler;
/** What the compiler says, each time with its line in the text. */
const check = (text: string): readonly Said[] =>
  compiler.check(IMPORT + text).map(({ line, says }) => ({ line: line - 1, says }));
/** What it says about the boxes of a drawing, with the first box in line 1. */
const compile = (boxes: string): readonly Said[] =>
  check(`export default drawing({\n${boxes}\n});\n`).map(({ line, says }) => ({
    line: line - 1,
    says,
  }));

const NO_BOX = "there is no such box";
const WORDS_FIRST = "words come once, right after the kind: button(words).wide(120)";
const SAYS_NOTHING = "a plain box says nothing, so give it a kind: text(words)";
type Mistake = [mistake: string, boxes: string, line: number, says: string];
const mistakes: readonly Mistake[] = [
  [
    "a plain box that holds others",
    "Main: box.rest({ Hint: text }),",
    1,
    `Argument of type '{ Hint: SaysText; }' is not assignable to parameter of type '"a box that holds others is a row({ ... }) or a column({ ... })"'.`,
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
    `Argument of type '{ Save: SaysTurned<"button"> & Lined<"button", never, false>; }' is not assignable to parameter of type '"a part used again can't hold anything of its own"'.`,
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
    `Property 'scrols' does not exist on type 'Holder<"column", "rest">'. Did you mean 'scrolls'?`,
  ],
  [
    "words that nobody can use, and still they're disabled",
    `Hint: text("Hello").disabled,`,
    1,
    `Property 'disabled' does not exist on type 'Said<"text", "says", false>'.`,
  ],
  [
    "a field that is on",
    `Name: field("Name").on,`,
    1,
    `Property 'on' does not exist on type 'Said<"field", "says", false>'.`,
  ],
  [
    "lines for a switch",
    `Mute: toggle("Mute").lines(3),`,
    1,
    `Property 'lines' does not exist on type 'Said<"toggle", "says", false>'.`,
  ],
  [
    "how many lines a field has, without its brackets",
    `Name: field("Name").lines.rest,`,
    1,
    `Property 'rest' does not exist on type '(count: number) => Said<"field", "says" | "high", false>'.`,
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
    `Property 'rest' does not exist on type '(size: number) => Holder<"column", "wide">'.`,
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
    `Property 'rest' does not exist on type 'Drawn<"column", never, { Hint: SaysText; }>'.`,
  ],
  [
    "a row that is a column too",
    "Bar: row.column({ Save: button }),",
    1,
    "Property 'column' does not exist on type 'Holder<\"row\", never> & Wraps<\"row\", never, true>'.",
  ],
  [
    "a table that is a row too",
    "Runs: table.row({ Save: button }),",
    1,
    "Property 'row' does not exist on type 'Holder<\"table\", never>'.",
  ],
  [
    "a table that says something",
    'Runs: table("Runs"),',
    1,
    `Argument of type '"Runs"' is not assignable to parameter of type '"${SAYS_NOTHING}"'.`,
  ],
  [
    "a screen in a screen",
    "Home: screen({\n  Map: screen,\n}),",
    2,
    "Type 'EmptyScreen' is not assignable to type 'AnyBox'.",
  ],
  [
    "something that is no box",
    "Home: screen({\n  Save: 5,\n}),",
    2,
    "Type 'number' is not assignable to type 'AnyBox'.",
  ],
  [
    "a link that says where it leads",
    `Nav: link("Home", "/home"),`,
    1,
    `Property '[drawn]' is missing in type 'Linked<"${AMONG}">' but required in type 'Drawn<`,
  ],
  [
    "a link with a number for its words, and then nobody speaks of its address",
    "Nav: link(7),",
    1,
    "Argument of type 'number' is not assignable to parameter of type 'string'.",
  ],
  [
    "a state with a box instead of boxes",
    "List: column.states({ empty: text }),",
    1,
    `Type 'SaysText' is not assignable to type '{ readonly [x: string]: AnyBox; }'.`,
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
    `Property '"Hint is in another state too, give one of them another name"' is missing in type 'SaysText'`,
  ],
  [
    "a dot in a name",
    `Home: screen({ "Next.js": text }),`,
    1,
    `Property '"Home.Next.js: a name can't hold . : , / quotes or ->"' is missing in type`,
  ],
  [
    "a name that fill needs",
    `Home: screen({ Row: row({ Label: text("Plan"), value: text }) }),`,
    1,
    `Property '"Home.Row.value: ${IS_SMALL}"' is missing in type`,
  ],
  [
    "a small name that fill can need one day",
    `Home: screen({\n  Row: row({ hint: text("Plan") }),\n}),`,
    1,
    `Property '"Home.Row.hint: ${IS_SMALL}"' is missing in type`,
  ],
  [
    "a page with a small name",
    `Home: screen,\nhome: screen({ Save: button }),`,
    2,
    `Property '"home: ${IS_SMALL}"' is missing in type`,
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
  [
    "a text for a field that isn't there",
    `Join: screen({\n  Label: text("E-mail").for("Mail"),\n  Email: field("x"),\n  Row: row({ Mute: toggle("y") }),\n}),`,
    1,
    `Property '"Join.Label -> Mail: there is no such field, choice, slider or switch, only Email, Mute"' is missing in type`,
  ],
  [
    "a text for a button",
    `Join: screen({\n  Label: text("Go").for("Send"),\n  Send: button("Go"),\n  Email: field("x"),\n}),`,
    1,
    `Property '"Join.Label -> Send: there is no such field, choice, slider or switch, only Email"' is missing in type`,
  ],
  [
    "a text for a field where there is none",
    `Join: screen({\n  Label: text("E-mail").for("Email"),\n}),`,
    1,
    `Property '"Join.Label -> Email: there is no such field, choice, slider or switch"' is missing in type`,
  ],
  [
    "a text that could be for two fields",
    `Join: screen({\n  Label: text("E-mail").for("Email"),\n  Left: row({ Email: field("x") }),\n  Right: row({ Email: field("y") }),\n}),`,
    1,
    `Property '"Join.Label -> Email: two of them are called that"' is missing in type`,
  ],
  [
    "a text that could be for two repeated fields even with a same-named part at the top",
    `Join: screen({\n  Label: text("E-mail").for("Mail"),\n  Left: row({ Mail: same("Mail") }),\n  Right: row({ Mail: same("Mail") }),\n}),\nMail: field("x"),`,
    1,
    `Property '"Join.Label -> Mail: two of them are called that"' is missing in type`,
  ],
  [
    "a button for a field",
    `Join: screen({\n  Email: field("x"),\n  Send: button("Go").for("Email"),\n}),`,
    3,
    `Property 'for' does not exist on type`,
  ],
  [
    "a field that takes what nobody knows",
    `Join: screen({\n  Email: field("x").takes("emial"),\n}),`,
    2,
    `Argument of type '"emial"' is not assignable to parameter of type`,
  ],
  [
    "words on a slider",
    `Room: screen({\n  Loud: slider("Loudness"),\n}),`,
    2,
    `Argument of type '"Loudness"' is not assignable to parameter of type '"${SHOWS_NOTHING}"'.`,
  ],
  [
    "a box in a slider",
    `Room: screen({\n  Loud: slider({ Hint: text("Loud") }),\n}),`,
    2,
    "Argument of type '{ Hint: ",
  ],
  [
    "a slider that is on",
    `Room: screen({\n  Loud: slider.on,\n}),`,
    2,
    `Property 'on' does not exist on type 'PlainSlider<never>'.`,
  ],
  [
    "a part in a state that it doesn't know",
    `Home: screen({ Side: same("Side").as("signed of") }),\nSide: row({ In: link.onlyIn("signed out") }),`,
    1,
    `Property '"Home.Side: nothing in that part is only in signed of"' is missing in type`,
  ],
  [
    "a part in a state that only a part in there knows, which is always in another one",
    `Home: screen({ Side: same("Side").as("open") }),\nSide: row({ In: same("Bar").as("shut") }),\nBar: row({ A: link.onlyIn("open"), B: link.onlyIn("shut") }),`,
    1,
    `Property '"Home.Side: nothing in that part is only in open"' is missing in type`,
  ],
  [
    "a box of its own that is always in one state",
    `Home: screen({ Side: row.as("signed out") }),`,
    1,
    "Property 'as' does not exist on type 'Holder<\"row\", never> & Wraps<\"row\", never, true>'.",
  ],
  // It starts with one of them. Fixing that one brings up the other.
  [
    "two arrows into nowhere",
    `Home: screen({\n  Save: button.to("Aks"),\n  Hint: text.to("Kas"),\n}),`,
    1,
    `Property '"Home.Hint -> Kas: ${NO_BOX}"' is missing in type`,
  ],
  [
    "rest and a place in the same column",
    `Home: screen({\n  Bar: row.rest.at("left middle"),\n}),`,
    1,
    `Property '"Home.Bar: can't take the rest and sit at the left middle: it's as high as all the room there is"' is missing in type`,
  ],
  [
    "rest and a place in the same row",
    `Home: screen.row({\n  Side: column.rest.at("left"),\n}),`,
    1,
    `Property '"Home.Side: can't take the rest and sit at the left: it's as wide as all the room there is"' is missing in type`,
  ],
  [
    "rest and a height in a column",
    `Home: screen({\n  Bar: row.rest.high(64),\n}),`,
    1,
    `Property '"Home.Bar: can't take the rest and have a size: it's as high as all the room there is"' is missing in type`,
  ],
  [
    "rest and a width in a row",
    `Home: screen({\n  Bar: row({ Name: text.wide(80).rest }),\n}),`,
    1,
    `Property '"Home.Bar.Name: can't take the rest and have a size: it's as wide as all the room there is"' is missing in type`,
  ],
  [
    "rest and lines in a column",
    `Home: screen({\n  About: field("About").rest.lines(6),\n}),`,
    1,
    `Property '"Home.About: can't take the rest and have a size: it's as high as all the room there is"' is missing in type`,
  ],
  [
    "rest in a page that scrolls",
    `Home: screen.scrolls({\n  Hint: text.rest,\n}),`,
    1,
    `Property '"Home.Hint: can't take the rest: in a box that scrolls, there is no end to the room"' is missing in type`,
  ],
  [
    "rest in a list that scrolls from the end",
    `Home: screen({\n  List: column.rest.scrollsFromTheEnd({ Hint: text.rest }),\n}),`,
    1,
    `Property '"Home.List.Hint: can't take the rest: in a box that scrolls, there is no end to the room"' is missing in type`,
  ],
];
it.each(mistakes)("refuses %s", (_, boxes, line, says) => {
  const [first] = compile(boxes);
  expect(first?.says.slice(0, says.length)).toBe(says);
  expect(first?.line).toBe(line);
});

it("lets a box take the rest and sit at a side or have a size in the other direction", () => {
  expect(
    compile(`Home: screen({
  Bar: row.rest.at("left"),
  Strip: row({ Side: column.rest.at("top"), End: box.rest.at("bottom") }),
  Wide: row.rest.wide(280),
  Line: row({ High: column.high(64).rest, Draft: field("Draft").rest.linesUpTo(5) }),
  List: column.rest.scrolls({ Row: row.many({ Name: text.rest }) }),
}),`),
  ).toEqual([]);
});

it("finds the field that is meant, as running code does", () => {
  expect(
    compile(`Join: screen({
  "Email label": text("E-mail").for("Email"), Email: field("x").takes("email"),
  "Email mistake": text("No").for("Email").onlyIn("wrong"),
  Guest: row.many({ "Phone label": text("Ben").example.for("Phone"), Phone: field.takes("phone") }),
  Card: column({ "Storms label": text("Storms").for("Row.Storms"), Row: row({ Storms: toggle }) }),
  "Size label": text("Shirt size").for("Size"), Size: choice("Choose a size"),
  "Size mistake": text("None of these is left").for("Size").onlyIn("wrong"),
  "Our label": text("Mail").for("Ours"), Ours: same("Our mail"),
  "Loud label": text("Loudness").for("Loud"), Loud: slider.wide(200),
  "Loud mistake": text("Too loud").for("Loud").onlyIn("wrong"),
}),
"Sign in": screen({
  "Email label": text("E-mail").wide(90).for("Email").rest, Card: row({ Email: field("x") }),
}),
"Our mail": field("x"),`),
  ).toEqual([]);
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

it("takes a part in each state that something in there knows, and a field with something wrong", () => {
  const all = `Home: screen({ Side: same("Side").as("open").as("shut"), Mail: same("Mail").as("wrong") }),
Side: row({ In: same("Bar"), Out: link.onlyIn("shut"), Size: same("Size").as("wrong") }),
Bar: row({ A: link.onlyIn("open") }), Mail: field, Size: choice("S", "M"),`;
  expect(compile(all)).toEqual([]);
});
it("refuses each small letter at the beginning of a name, and nothing else there", () => {
  const letters = [..."abcdefghijklmnopqrstuvwxyz"];
  const small = compile(letters.map((letter) => `${letter}X: box`).join(",\n"));
  expect(small.map(({ line }) => line)).toEqual(letters.map((_, at) => at + 1));
  expect(letters.every(isSmall)).toBe(true);
  const others = ["Save", "É", "é", "ß", "日本", "3D model", "$x", "_x", "A b"];
  expect(compile(others.map((name) => `"${name}": box`).join(",\n"))).toEqual([]);
  expect(others.some(isSmall)).toBe(false);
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
  const arrows = addresses.map((address, at) => `"To ${at}": text.to("${address}")`);
  const refused = compile([...tree.boxes.map(write), ...arrows].join(",\n")).map(({ line }) =>
    addresses.at(line - 1 - tree.boxes.length),
  );
  const lost = addresses.filter((address) => typeof seek(tree, address) === "string");
  expect(refused).toEqual(lost);
  expect([addresses.length, lost.length]).toEqual([63, 15]);
});

const FACTS =
  "above at behind below high inFrontOf leftOf many onlyIn over placed rest rightOf scrolls scrollsFromTheEnd thick to turned wide";
it.each([
  ["box.", `${FACTS} row column`],
  // Only what somebody can use can be disabled, and a field is never on.
  ['button("Save").', `${FACTS} row column on disabled example lines linesUpTo`],
  ['title("Home").', `${FACTS} row column example lines linesUpTo`],
  ['link("More").', `${FACTS} row column on disabled example lines linesUpTo`],
  ["toggle.row.", `${FACTS} states wraps on disabled`],
  ["field.", `${FACTS} row column disabled lines linesUpTo takes`],
  ['field("Name").linesUpTo(5).', `${FACTS} row column disabled lines linesUpTo takes example`],
  ["field.row.", `${FACTS} states wraps disabled lines linesUpTo takes`],
  // A choice holds no boxes, and row, column and several lay its options open on the page.
  ["choice.", `${FACTS} row column several takes disabled`],
  ['choice("Choose a size").wide(90).', `${FACTS} row column several takes disabled example`],
  ["choice.row.", `${FACTS} wraps several disabled`],
  ["choice.row.wraps.", `${FACTS} several disabled`],
  ["choice.column.", `${FACTS} several disabled`],
  ["choice.several.", `${FACTS} row column takes disabled`],
  ["choice.column.several.", `${FACTS} disabled`],
  ['choice.takes("search").', `${FACTS} several disabled`],
  ['choice("A name").takes("search").', `${FACTS} several disabled example`],
  ['choice.takes("search").several.', `${FACTS} disabled`],
  ['choice.several.takes("search").', `${FACTS} disabled`],
  ['tick("Terms").', `${FACTS} row column on disabled example`],
  // A slider shows no words, and nothing stands in it.
  ["slider.", `${FACTS} disabled`],
  ["slider.wide(200).", `${FACTS} disabled`],
  // And only a text is for a field.
  ['text("Hello").', `${FACTS} row column example for lines linesUpTo`],
  // Once is enough, and without words there is none.
  ['text("Hello").wide(90).example.', `${FACTS} row column for lines linesUpTo`],
  ["text.", `${FACTS} row column for lines linesUpTo`],
  ["text.row.", `${FACTS} states wraps for lines linesUpTo`],
  ['screen("Home").', `${FACTS} states row`],
  ['screen("Home").row.', `${FACTS} states row wraps`],
  ["service.row.", `${FACTS} states wraps`],
  ["row.", `${FACTS} states wraps`],
  ["row.wraps.", `${FACTS} states`],
  ["column.", `${FACTS} states`],
  ["table.", `${FACTS} states`],
  ["screen.", `${FACTS} states row`],
  ['same("Menu").', `${FACTS} as`],
  // After its boxes there is nothing more to say.
  ["column({}).", ""],
  ["every.", Object.keys(every).join(" ")],
])("lists behind %s only what fits, with a line that explains it", (begin, expected) => {
  const start = `import * as every from "@fitzzero/quickdraw-ui/draw";\nexport const one = ${begin};\n`;
  compiler.open(IMPORT + start);
  const at = compiler.code.lastIndexOf(";");
  const names =
    editor.getCompletionsAtPosition(file, at, {})?.entries.map(({ name }) => name) ?? [];
  expect([...names].sort()).toEqual(expected.split(" ").filter(Boolean).sort());
  const silent = names.filter((name) => {
    const about = editor.getCompletionEntryDetails(file, at, name, {}, undefined, {}, undefined);
    return ts.displayPartsToString(about?.documentation) === "";
  });
  expect(silent).toEqual([]);
});

const CHATS = `const Chats = drawing({
  Chats: screen({
    New: button("New").to("Ask", "opens"),
    List: column({
      Chat: row.many({ Name: text, Online: picture.onlyIn("online") }),
      Hint: text("No chats yet.").onlyIn("empty"),
    }),
    Ask: column.over("Chats")({ Topic: field }),
  }),
});
const go = (): void => undefined;
interface Chat { readonly id: string; readonly name: string }
declare const chats: readonly Chat[];
const ChatRow = (chat: Chat): Fill<typeof Chats, "Chat"> => ({ Name: chat.name, is: null });
fill(Chats, "Chats", {
`;
/** One line for each value, in this order. */
const VALUES = {
  New: "go",
  List: 'chats.length === 0 ? "empty" : null',
  Chat: "each(chats, ChatRow)",
  Ask: '{ Topic: { value: "", onType: go, says: "Chat title" } }',
};
/** What the compiler says when code gives something else. The first value is in line 1. */
function fillChats(values: Readonly<Record<string, string | undefined>>): readonly Said[] {
  const lines = Object.entries({ ...VALUES, ...values }).map(([name, value]) =>
    value === undefined ? "" : `  ${name}: ${value},`,
  );
  const above = CHATS.split("\n").length - 1;
  return check(`${CHATS}${lines.join("\n")}\n});\n`).map(({ line, says }) => ({
    line: line - above,
    says,
  }));
}
it("takes what the drawing asks for, short or as an object", () => {
  expect(fillChats({})).toEqual([]);
  // Escape, or a press beside it.
  const closing = VALUES.Ask.replace(/ }$/, ", onClose: go }");
  expect(fillChats({ Ask: closing })).toEqual([]);
  // A field can also hear of its keys, and that somebody has left it.
  const hearing = VALUES.Ask.replace("says", "onEnter: go, onEscape: go, onLeave: go, says");
  expect(fillChats({ Ask: hearing })).toEqual([]);
  const others = {
    New: '{ onPress: null, says: "New chat" }',
    List: '["empty"]',
    Chat: "each(undefined, ChatRow)",
    Ask: "null",
  };
  expect(fillChats(others)).toEqual([]);
  // `null` says that nobody can use something now. For a field, that's what happens when somebody types.
  const off = VALUES.Ask.replace("onType: go", "onType: null");
  expect(fillChats({ Ask: off })).toEqual([]);
  const Name = (type: string): string =>
    `const go = (): void => undefined;
const Off = drawing({ Off: screen({ Name: field("Name")${type}, Say: field("Say").linesUpTo(5) }) });
fill(Off, "Off", { Name: { value: "", onType: null }, Say: { value: "", onType: null, onEnter: go } });\n`;
  expect(check(Name(""))).toEqual([]);
  expect(check(Name(".disabled"))).toEqual([]);
  const Mute = `const Off = drawing({ Off: screen({ Mute: toggle("Mute") }) });
fill(Off, "Off", { Mute: { on: true, onToggle: null } });\n`;
  expect(check(Mute)).toEqual([]);
});

const TYPE = `'{ New: Button; `;
type WrongValue = [
  mistake: string,
  values: Record<string, string | undefined>,
  line: number,
  says: string,
];
const wrongValues: readonly WrongValue[] = [
  [
    "a name that no box has",
    { New: undefined, Nwe: "go" },
    5,
    `Object literal may only specify known properties, and 'Nwe' does not exist in type ${TYPE}`,
  ],
  [
    "words that the drawing has already",
    { Hint: '"Nothing"' },
    5,
    `Object literal may only specify known properties, and 'Hint' does not exist in type ${TYPE}`,
  ],
  [
    "words where a press goes",
    { New: '"New"' },
    1,
    "Type 'string' is not assignable to type 'Button'.",
  ],
  [
    "a state that nobody drew",
    { List: '"emty"' },
    2,
    `Type '"emty"' is not assignable to type '"empty" | readonly "empty"[] | null'. Did you mean '"empty"'?`,
  ],
  [
    "the items without `each`",
    { Chat: "chats" },
    3,
    `Type 'readonly Chat[]' is missing the following properties from type 'Each<{ Name: string | Words; is: "`,
  ],
  [
    "items without an id",
    { Chat: 'each([{ name: "Ada" }], () => ({ Name: "Ada", is: null }))' },
    3,
    "Object literal may only specify known properties, and 'name' does not exist in type '{ readonly id: string | number; }'.",
  ],
  [
    "a dialog without its values",
    { Ask: "{}" },
    4,
    "Property 'Topic' is missing in type '{}' but required in type '{ Topic: ",
  ],
  [
    "a field without words",
    { Ask: '{ Topic: { value: "", onType: go } }' },
    4,
    "Property 'says' is missing in type '{ value: string; onType: () => void; }' but required in type",
  ],
  [
    "a field without a word about what happens when somebody types",
    { Ask: '{ Topic: { value: "", says: "Chat title" } }' },
    4,
    "Property 'onType' is missing in type '{ value: string; says: string; }' but required in type",
  ],
];
it.each(wrongValues)("refuses %s", (_, values, line, says) => {
  const [first] = fillChats(values);
  expect(first?.says.slice(0, says.length)).toBe(says);
  expect(first?.line).toBe(line);
});
it("says which row, part or screen doesn't exist", () => {
  const row = (address: string): string =>
    `${CHATS}});\nexport const one = (): Fill<typeof Chats, "${address}"> => ({ Name: "Ada", is: null });`;
  const last = (address: string): string | undefined => check(row(address)).at(-1)?.says;
  expect(last("Chta")).toMatch(/is not assignable to type '"no box is called Chta"'\.$/);
});

const TEAM = `const Team = drawing({
  Team: screen({
    List: column.onlyIn("ready")({ Member: row.many({ Who: text("Ada").example, Role: text("Smith") }) }),
    Send: button("Send 3 files").example,
  }),
  Phone: screen({ List: same("Team.List"), Main: column({ Again: same("Phone.List") }) }),
});
const go = (): void => undefined;
const Row = (): Fill<typeof Team, "Member"> => ({ Who: "Ben" });
const Member = each([1], Row);
`;
it.each<[forgotten: string, code: string, says: string]>([
  [
    "nothing",
    'fill(Team, "Team", { is: "ready", Member, Send: { onPress: go, says: "Send" } });',
    "",
  ],
  [
    "nothing at all",
    'fill(Team, "Phone", { is: null, List: { Member }, Main: "ready", Again: { Member } });',
    "",
  ],
  [
    "the real name in a row",
    'export const Other = (): Fill<typeof Team, "Member"> => ({});',
    "Property 'Who' is missing in type '{}' but required in type '{ Who: string | Words; ",
  ],
  [
    "what a button really says",
    'fill(Team, "Team", { is: "ready", Member, Send: go });',
    "Type '() => void' is not assignable to type '{ onPress: Press; says: string; ",
  ],
  [
    "the state that a part brings along",
    'fill(Team, "Phone", { List: { Member }, Main: "ready", Again: { Member } });',
    "Property 'is' is missing in type '{ List: ",
  ],
  [
    "the state that a part of a part brings along",
    'fill(Team, "Phone", { is: "ready", List: { Member }, Again: { Member } });',
    "Property 'Main' is missing in type '{ is: ",
  ],
])("says so when code forgets %s", (_, code, says) => {
  const all = check(TEAM + code);
  expect(all.map(({ line }) => line)).toEqual(says === "" ? [] : [TEAM.split("\n").length]);
  expect(all[0]?.says ?? "").toContain(says);
});

const PLANS = `const Plans = drawing({
  Plans: screen({
    Name: title, Intro: text, Open: text.to("Plans"),
    Message: column.many({ Says: text, Mine: text.onlyIn("mine") }),
    Save: button, Home: link, Draft: field, Dark: toggle,
  }),
});
const go = (): void => undefined;
`;
it("takes words that stand out for a text and a title", () => {
  const all = [
    `(): Fill<typeof Plans, "Name"> => bold("Plan 7")`,
    `(): Fill<typeof Plans, "Intro"> => words("Run ", code("bun dev"), " first. ", bold("Today."))`,
    `(): Fill<typeof Plans, "Intro"> => words(bold(words("All of it, ", code("this"))), "")`,
    `(isNew: boolean): Fill<typeof Plans, "Intro"> => (isNew ? words("New: ", bold("1")) : "Nothing new")`,
    `(): Fill<typeof Plans, "Open"> => ({ says: words("See ", bold("plan 7")), onPress: go })`,
    `(says: string | Words): Fill<typeof Plans, "Message"> => ({ Says: says, Mine: code("4faeec6"), is: null })`,
    `(): Words => words()`,
    `(): Fill<typeof Plans, "Intro"> => words("See ", link("the plan", "/plans/7"), ", or ", link(code("undo"), go))`,
    `(can: boolean): Fill<typeof Plans, "Name"> => bold(link(words("Plan ", bold("7")), can ? go : null))`,
    `(all: readonly { name: string; to: string }[]): Words => words(...all.map(({ name, to }) => link(name, to)))`,
  ];
  const lines = all.map((one, at) => `export const one${at} = ${one};`);
  expect(check(PLANS + lines.join("\n"))).toEqual([]);
});
it.each([
  [
    "Save",
    `{ says: bold("Save"), onPress: go }`,
    "Type 'Words' is not assignable to type 'string'.",
  ],
  ["Home", `{ says: words("Home"), to: "/" }`, "Type 'Words' is not assignable to type 'string'."],
  ["Draft", `{ says: code("x"), value: "", onType: go }`, "Type 'Words' is not assignable to type"],
  [
    "Draft",
    `{ says: "x", value: code("x"), onType: go }`,
    "Type 'Words' is not assignable to type",
  ],
  ["Dark", `{ says: bold("x"), on: true, onToggle: go }`, "Type 'Words' is not assignable to type"],
  // Nobody else can write one.
  ["Intro", `{ html: "<b>x</b>", says: "x" }`, "Object literal may only specify known properties"],
  ["Intro", `code(words("a", bold("b")))`, "Argument of type 'Words' is not assignable to"],
  ["Intro", `words("Plan ", 7)`, "Argument of type 'number' is not assignable to"],
  // A link with an address is only a part of a text, and the compiler says where it goes.
  [
    "Intro",
    `link("Plan 7", "/plans/7")`,
    `Type 'Linked<"${AMONG}">' is not assignable to type 'string`,
  ],
  ["Home", `link("Home", "/")`, `Type 'Linked<"${AMONG}">' is missing the following properties`],
  ["Intro", `code(link("x", "/x"))`, `Argument of type 'Linked<"${AMONG}">' is not assignable to`],
  ["Intro", `words(link("x", 7))`, "Argument of type '7' is not assignable to parameter of type"],
  ["Intro", "7", "Type 'number' is not assignable to type 'string | Words"],
])("refuses these words for %s: %s", (box, value, says) => {
  const [first, ...others] = check(
    `${PLANS}export const one: Fill<typeof Plans, "${box}"> = ${value};`,
  );
  expect(first?.says.slice(0, says.length)).toBe(says);
  expect(others).toEqual([]);
});

const TEAM_PAGE = `const Team = drawing({
  Team: screen({
    Logo: picture, Photos: picture.many, Door: picture.many.to("Team"),
    Member: row.many({ Face: picture, Who: text }), Card: button("Card").row.many({ Badge: picture }),
  }),
});
const go = (): void => undefined;
const src = "/ada.png";
`;
it.each<[what: string, code: string, says: string]>([
  [
    "a picture that says nothing",
    'export const one: Fill<typeof Team, "Logo"> = { src };',
    "Type '{ src: string; }' is not assignable to type 'PictureOrSketch'.\n  Property 'says' is missing in type",
  ],
  [
    "the same in a row",
    'export const one = (): Fill<typeof Team, "Member"> => ({ Who: "Ada", Face: { src } });',
    "Type '{ src: string; }' is not assignable to type 'PictureOrSketch'.\n  Property 'says' is missing in type",
  ],
  [
    "only an address",
    'export const one: Fill<typeof Team, "Logo"> = src;',
    "Type 'string' is not assignable to type 'PictureOrSketch'.",
  ],
  [
    "the same for one of many",
    'export const one = (): Fill<typeof Team, "Photos"> => ({ src });',
    "Type '{ src: string; }' is not assignable to type '{ onPress?: Press; on?: boolean; } | ",
  ],
])("refuses %s", (_, code, says) => {
  const [first, ...others] = check(TEAM_PAGE + code);
  expect(first?.says.slice(0, says.length)).toBe(says);
  expect(others).toEqual([]);
});
const RUNS = `const Runs = drawing({
  Runs: screen({
    List: table.rest.scrolls({
      Heads: row({ Name: button("Name"), Started: button("Started").wide(90), Extra: button.many }),
      Run: row.many({ Name: text, Started: text, Extra: text.many }),
    }),
    Next: text("Name"),
  }),
});
const go = (): void => undefined;
const Cell = (says: string): Fill<typeof Runs, "Run.Extra"> => says;
const Extra = each(["Branch", "Commit"], Cell);
`;
it("takes columns, the one that a table is sorted by, and the row that somebody has chosen", () => {
  const Head = `(name: string): Fill<typeof Runs, "Heads.Extra"> => ({ onPress: go, says: name, sorted: "up" })`;
  const Run = `(name: string): Fill<typeof Runs, "Run"> =>
    ({ onPress: go, on: name === "Build", Name: name, Started: "14:02", Extra })`;
  const Plain = `(): Fill<typeof Runs, "Run"> => ({ Name: "Build", Started: "14:02", Extra })`;
  const heads = (Name: string): string => `fill(Runs, "Runs", { Name: ${Name}, Started: go,
    Extra: each(["Branch", "Commit"], Head), Run: each(["Build"], Run) });`;
  const all = [
    `const Head = ${Head};\nconst Run = ${Run};\nexport const Plain = ${Plain};`,
    `const by: "down" | undefined = undefined;`,
    ...['{ onPress: go, sorted: "down" }', "{ onPress: go, sorted: by }", "go"].map(heads),
  ];
  expect(check(RUNS + all.join("\n"))).toEqual([]);
});
it.each<[what: string, code: string, says: string]>([
  [
    "a third way to sort",
    `export const one = (): Fill<typeof Runs, "Heads.Extra"> => ({ onPress: go, says: "", sorted: "off" });`,
    `Type '"off"' is not assignable to type '"up" | "down" | undefined'.`,
  ],
  [
    "a row that is sorted",
    `export const one = (): Fill<typeof Runs, "Run"> => ({ Name: "", Started: "", Extra, sorted: "up" });`,
    "Object literal may only specify known properties, and 'sorted' does not exist in type",
  ],
])("refuses %s", (_, code, says) => {
  const [first, ...others] = check(RUNS + code);
  expect(first?.says.slice(0, says.length)).toBe(says);
  expect(others).toEqual([]);
});
it("takes a picture for one of many, with or without a press", () => {
  const all = [
    `(): Fill<typeof Team, "Photos"> => ({})`,
    `(): Fill<typeof Team, "Photos"> => ({ onPress: go })`,
    `(): Fill<typeof Team, "Photos"> => ({ src, says: "Ada" })`,
    `(): Fill<typeof Team, "Photos"> => ({ src, says: "Ada", onPress: go, fit: "whole" })`,
    `(): Fill<typeof Team, "Door"> => go`,
    `(): Fill<typeof Team, "Door"> => ({ src, says: "Ada", onPress: go })`,
    `(): Fill<typeof Team, "Card"> => go`,
    `(): Fill<typeof Team, "Card"> => ({ onPress: go, Badge: { src, says: "Ada" } })`,
    `(): Fill<typeof Team, "Photos"> => ({ src, letter: "Ada" })`,
    `(): Fill<typeof Team, "Logo"> => ({ src, says: "Lamps", letter: "" })`,
    `(): Fill<typeof Team, "Member"> => ({ Who: "Ada", Face: { src, letter: "Ada" } })`,
    `(user: { image?: string | null; name: string }): Fill<typeof Team, "Member"> => ({
      Who: user.name, Face: { src: user.image, says: user.name },
    })`,
  ];
  const lines = all.map((one, at) => `export const row${at} = ${one};`);
  expect(check(TEAM_PAGE + lines.join("\n"))).toEqual([]);
});

const BOAT = `const Boat = drawing({
  Boat: screen({
    "Photo label": text("Photo").for("Photo"), Photo: field("Add a photo").takes("picture").high(120),
    Papers: field.wide(200).takes("files").rest, Name: field("Name").takes("name"),
    Sailor: row.many({ Pass: field("Passport").takes("picture") }),
  }),
});
const go = (): void => undefined;
`;
it("gives files to a field that takes some, and they are what a browser calls so", () => {
  const all = [
    `(show: (one: File | undefined) => void): Fill<typeof Boat, "Photo"> => ({ onFiles: ([first]) => show(first) })`,
    `(send: (one: File) => Promise<void>): Fill<typeof Boat, "Photo"> => ({ onFiles: (files) => files.forEach(send) })`,
    `(why?: string): Fill<typeof Boat, "Photo"> => ({ onFiles: null, wrong: why })`,
    `(): Fill<typeof Boat, "Papers"> => ({ says: "Add some", several: true, onFiles: (all) => all.map(({ name, size }) => name + size) })`,
    `(keep: (all: readonly File[]) => void): Fill<typeof Boat, "Sailor"> => ({ Pass: { onFiles: keep } })`,
  ];
  const lines = all.map((one, at) => `export const one${at} = ${one};`);
  // Only the types of a browser know what is in one, and an app for the web has those.
  const browser =
    "declare global { interface File { readonly name: string; readonly size: number } }";
  expect(check([BOAT, browser, ...lines].join("\n"))).toEqual([]);
});
it.each<[box: string, value: string, says: string]>([
  [
    "Photo",
    `{ value: "", onType: go }`,
    "Object literal may only specify known properties, and 'value' does not exist in type 'Files'.",
  ],
  ["Photo", "go", "Type '() => void' is not assignable to type 'Files'."],
  ["Photo", "{ several: true }", "Property 'onFiles' is missing in type '{ several: true; }' but"],
  [
    "Papers",
    "{ onFiles: go }",
    "Property 'says' is missing in type '{ onFiles: () => void; }' but",
  ],
  [
    "Name",
    `{ value: "", onType: go, onFiles: go }`,
    "Object literal may only specify known properties, and 'onFiles' does not exist in type 'Field'.",
  ],
])("refuses this for %s: %s", (box, value, says) => {
  const [first, ...others] = check(
    `${BOAT}export const one: Fill<typeof Boat, "${box}"> = ${value};`,
  );
  expect(first?.says.slice(0, says.length)).toBe(says);
  expect(others).toEqual([]);
});

/** Fields that take what a variable says, so the compiler only knows what it can be. */
const LOOSE = `import type { Takes } from "#bones/takes";
declare const anyKind: Takes;
declare const someKind: "email" | "picture";
declare const fileKind: "files" | "picture";
declare const typedKind: "email" | "date";
const Loose = drawing({
  Loose: screen({
    Any: field("Any").takes(anyKind), Bare: field.takes(anyKind), Off: field("Off").disabled.takes(anyKind), Dim: field.takes(anyKind).disabled,
    Some: field("Some").takes(someKind), Files: field("Files").takes(fileKind), Typed: field("Typed").takes(typedKind),
    Row: row.many({ One: field("One").takes(anyKind) }),
  }),
});
const go = (): void => undefined;
`;
it("gives a field that takes one of several what each of them needs", () => {
  const all = [
    ...["Any", "Some", "Off"].flatMap((box) => [
      [box, `{ value: "", onType: go }`],
      [box, "{ onFiles: go, several: true }"],
    ]),
    ...["Bare", "Dim"].flatMap((box) => [
      [box, `{ says: "It", value: "", onType: go }`],
      [box, `{ says: "It", onFiles: go }`],
    ]),
    ["Dim", `"It"`],
    ["Row", `{ One: { value: "", onType: go } }`],
    ["Row", "{ One: { onFiles: go } }"],
    ["Files", "{ onFiles: go }"],
    ["Typed", `{ value: "", onType: go }`],
  ];
  const lines = all.map(
    ([box, value], at) => `export const one${at}: Fill<typeof Loose, "${box}"> = ${value};`,
  );
  expect(check(LOOSE + lines.join("\n"))).toEqual([]);
});
it.each<[box: string, value: string, says: string]>([
  [
    "Files",
    `{ value: "", onType: go }`,
    "Object literal may only specify known properties, and 'value' does not exist in type 'Files'.",
  ],
  [
    "Typed",
    "{ onFiles: go }",
    "Object literal may only specify known properties, and 'onFiles' does not exist in type 'Field'.",
  ],
  [
    "Any",
    "{ several: true }",
    "Type '{ several: true; }' is not assignable to type 'Field | Files'.",
  ],
  ["Any", `{ value: "" }`, "Type '{ value: string; }' is not assignable to type 'Field | Files'."],
  ["Bare", "{ onFiles: go }", "Type '{ onFiles: () => void; }' is not assignable to type"],
])("refuses this for %s, which takes one of several: %s", (box, value, says) => {
  const [first, ...others] = check(
    `${LOOSE}export const one: Fill<typeof Loose, "${box}"> = ${value};`,
  );
  expect(first?.says.slice(0, says.length)).toBe(says);
  expect(others).toEqual([]);
});

const SOUND = `const Sound = drawing({
  Sound: screen({
    "Loud label": text("Loudness").for("Loud"), Loud: slider, Bright: slider, Slider: slider,
    Lamp: row.many({ Name: text, Light: slider.rest }),
  }),
});
const go = (): void => undefined;
`;
it("gives numbers to a slider, and gets one back", () => {
  const all = [
    `(set: (to: number) => void): Fill<typeof Sound, "Loud"> => ({ value: 30, onChoose: set })`,
    `(set: (to: number | null) => void): Fill<typeof Sound, "Loud"> => ({ value: 0.5, least: 0, most: 1, step: 0.1, onChoose: set, onMove: set })`,
    `(most?: number): Fill<typeof Sound, "Bright"> => ({ value: null, most, onChoose: null, wrong: "Too bright" })`,
    `(): Fill<typeof Sound, "Bright"> => ({ value: 30, says: "How bright it is", onChoose: (value) => value.toFixed(1) })`,
    `(): Fill<typeof Sound, "Slider"> => ({ value: 30, says: "How bright it is", onChoose: go })`,
    `(): Fill<typeof Sound, "Lamp"> => ({ Name: "Desk", Light: { value: 30, onChoose: go } })`,
  ];
  const lines = all.map((one, at) => `export const one${at} = ${one};`);
  expect(check(SOUND + lines.join("\n"))).toEqual([]);
});
it.each<[box: string, value: string, says: string]>([
  ["Loud", `{ value: "30", onChoose: go }`, "Type 'string' is not assignable to type 'number'."],
  ["Loud", "{ value: 30 }", "Property 'onChoose' is missing in type '{ value: number; }' but"],
  [
    "Loud",
    "{ onChoose: go }",
    "Property 'value' is missing in type '{ onChoose: () => void; }' but",
  ],
  ["Loud", "30", "Type 'number' is not assignable to type 'Slider'."],
  // Whoever hears where the knob goes also has to say what they do when nothing comes of that.
  [
    "Loud",
    "{ value: 30, onChoose: go, onMove: (to: number) => to.toFixed(1) }",
    "Type '(to: number) => string' is not assignable to type '(value: number | null) => void'.",
  ],
  [
    "Loud",
    "{ value: 30, options: [10, 30], onChoose: go }",
    "Object literal may only specify known properties, and 'options' does not exist in type 'Slider'.",
  ],
  [
    "Loud",
    `{ value: 30, most: "60", onChoose: go }`,
    "Type 'string' is not assignable to type 'number'.",
  ],
  [
    "Slider",
    "{ value: 30, onChoose: go }",
    "Property 'says' is missing in type '{ value: number; onChoose: () => void; }' but",
  ],
])("refuses this for %s: %s", (box, value, says) => {
  const [first, ...others] = check(
    `${SOUND}export const one: Fill<typeof Sound, "${box}"> = ${value};`,
  );
  expect(first?.says.slice(0, says.length)).toBe(says);
  expect(others).toEqual([]);
});

/** Every way in which a box can need something from code. */
const EVERYTHING = `
  Kinds: screen({
    Title: title, Hint: text, Fixed: text("Hi"), Photo: picture, Plain: box,
    Save: button("Save"), Icon: button, Home: link("Home"), Back: link,
    Search: field("Search"), Name: field, Dark: toggle("Dark"), Loud: toggle, Terms: tick("Terms"), Packed: tick,
    Size: choice("Size"), Day: choice, Open: choice("S", "M").row, Ways: choice.column, Many: choice("A", "B").several,
    "Choice 2": choice.row, "Choice 3": choice.several,
    Who: choice("A name").takes("search"), Guests: choice("Names").takes("search").several,
    "Choice 4": choice.takes("search"), "Choice 5": choice.takes("search").several,
    Bright: slider, Slider: slider.wide(90), "Slider 2": slider,
    Papers: field("Papers").takes("files"), Shot: field.takes("picture").high(120), Mail: field("Mail").takes("email"),
  }),
  Dead: screen({
    Save: button("Save").disabled, Icon: button.disabled, Home: link("Home").disabled.on, Back: link.disabled,
    Search: field("Search").disabled, Name: field.disabled, Dark: toggle("Dark").on.disabled, Loud: toggle.on,
    Terms: tick("Terms").on.disabled, Packed: tick.disabled,
    Size: choice("Size").disabled, Day: choice.disabled, Open: choice.row.disabled, "Choice 2": choice.row.disabled,
    Bright: slider.disabled, "Slider 2": slider.disabled,
    Papers: field("Papers").disabled.takes("files"), Shot: field.takes("picture").disabled,
    Tab: button("Tab").on, Tile: button.row.disabled({ Dot: picture.onlyIn("busy") }), Again: same("Dead.Save"),
    Late: button("Late").disabled.onlyIn("late"), All: button("All").many.disabled, Drop: button("Drop"),
  }),
  Splash: screen.to("Kinds", "after a moment"), Login: screen.over("Kinds")({ Name: field }),
  Arrows: screen({
    Terms: text("Terms").to("Kinds"), Path: title.to("Kinds"), Logo: picture.to("Kinds"),
    Card: row.to("Kinds")({ Price: text, Icon: picture }), Save: button("Save").to("Kinds"),
  }),
  States: screen({
    Busy: button("Go").row({ Dot: picture.onlyIn("busy"), Count: text }),
    Sign: button.column({ Dot: picture.onlyIn("busy") }),
    List: column({
      Row: text.many.onlyIn("filled"), Hint: text.onlyIn("empty"), Icon: picture.onlyIn("empty"),
      Failed: column.onlyIn("failed")({ Why: text, Retry: button("Retry") }),
    }),
    Offline: text("Offline").onlyIn("offline"),
  }),
  Rows: screen({
    Row: row.many({ Name: text, Star: picture.onlyIn("liked"), Drop: button("Drop") }),
    Tab: button.many, Word: text.many, Gray: box.many, Go: box.many.to("Kinds"),
    Table: row.many({ Cell: text.many }),
  }),
  Parts: screen({
    Again: same("States.List"), Once: same("Kinds.Save"), Twice: same("Once"), Open: same("Fixed").to("Kinds"),
    Quiet: same("Fixed"), Warm: same("Kinds.Slider"), Small: same("Splash"), Late: same("States.List").onlyIn("late"), Many: same("Card").many,
  }),
  Examples: screen({
    Title: title("Ada").example, Hint: text("Ada").example, Save: button("Save").example, Home: link("Home").example,
    Search: field("Search").example, Dark: toggle("Dark").on.example, Off: button("Off").example.disabled,
    Size: choice("Size").example,
    Go: text("Go").example.to("Kinds"), Busy: button("Go").example.row({ Dot: picture.onlyIn("busy") }),
    Late: text("Late").example.onlyIn("late"), Over: text("Saved").example.over("Examples"),
    Who: row.many({ Name: text("Ada").wide(90).example, Age: text("34").example }), Word: text("Ada").example.many,
    Again: same("Examples.Hint"), Dead: same("Examples.Off"), Rows: same("Examples.Who"),
  }),
  Lent: screen({
    List: column({
      Ready: column.onlyIn("ready")({ Name: text, Icon: picture }), Hint: text("None yet").onlyIn("empty"),
      Drop: button("Drop").onlyIn("ready"), Plain: picture.onlyIn("loading"),
      Slow: text("Still working").onlyIn("loading").onlyIn("slow"),
    }),
    Cards: row.many({ Price: text }), Ask: column.over("Lent")({ Yes: button("Yes") }),
    Offline: text("Offline").over("Lent").onlyIn("offline"),
  }),
  Borrows: screen({
    Small: column({ Ready: same("Lent.Ready"), Hint: same("Lent.Hint"), Drop: same("Lent.Drop") }),
    Own: column({ Ready: same("Lent.Ready").onlyIn("mine"), Hint: same("Lent.Hint").onlyIn("none") }),
    Third: column({ Again: same("Small.Ready"), More: same("Own.Ready"), Last: same("Third.More").onlyIn("last") }),
    Plain: same("Lent.Plain"), Cards: same("Lent.Cards"), Few: same("Lent.Cards").onlyIn("there"),
    Offline: same("Lent.Offline"), Ask: same("Lent.Ask"), Deep: same("Borrows.Ask"), Here: same("Lent.Ask").over("Borrows.Small"),
  }),
  Twins: screen({
    Save: button("Save"), One: row({ Save: button("Save"), Icon: link }),
    Two: row({ Save: button("Save"), Name: text }),
  }),
  Top: screen({
    Ask: column.over("Top")({ Topic: field, List: column({ Hint: text.onlyIn("empty") }) }),
    Note: text("Saved").over("Top"), Offline: text("Offline").over("Top").onlyIn("offline"),
    Why: text.over("Top").onlyIn("offline"), Toast: text.many.over("Top"),
    Menu: same("Kinds").over("Top"),
  }),
  Faces: screen({
    One: picture, Late: picture.onlyIn("late"), Again: same("Kinds.Photo"), Go: same("Kinds.Photo").to("Kinds"),
    Away: same("Arrows.Logo"), Large: picture.column({ Play: button("Play") }), Many: picture.many,
    Links: picture.many.to("Kinds"), Over: picture.over("Faces"), Offline: picture.over("Faces").onlyIn("offline"),
    Overs: picture.many.over("Faces"), Doors: picture.many.over("Faces").to("Kinds"),
    Pair: row({ Left: picture, Right: picture }), Stamp: button("Stamp").row({ Cover: picture }),
    Dead: button("Dead").row.disabled({ Seal: picture }), Row: row.many({ Thumb: picture }),
    Tab: button.row.many({ Badge: picture }), Toast: row.over("Faces")({ Mark: picture }),
    Hint: row.over("Faces").onlyIn("hint")({ Sign: picture }), Door: button.row.over("Faces")({ Handle: picture }),
  }),
  Lends: screen({
    Pair: same("Faces.Pair"), Stamp: same("Faces.Stamp"), Dead: same("Faces.Dead"), Deep: column({ Twice: same("Lends.Pair") }),
    Late: same("Faces.Pair").onlyIn("late"), Hint: same("Faces.Hint"), Toast: same("Faces.Toast"), Row: same("Faces.Row"),
    Wide: column.over("Lends")({ Inner: same("Faces.Pair") }), Rows: row.many({ Both: same("Faces.Pair") }),
  }),
  Forms: screen({
    "Nick label": text("Name").for("Nick"), Nick: field, Tip: text.for("Nick"), Mistake: text.for("Nick").onlyIn("wrong"),
    "Pass mistake": text.for("Pass").onlyIn("wrong"), Pass: field.takes("password"),
    "Lamp label": text.for("Lamp"), Lamp: toggle, "Lamp mistake": text("No").for("Lamp").onlyIn("wrong"),
    "Fit label": text("Fit").for("Fit"), Fit: choice, "Fit mistake": text.for("Fit").onlyIn("wrong"),
    "Loud label": text("Loudness").for("Slider 3"), "Slider 3": slider, "Loud mistake": text.for("Slider 3").onlyIn("wrong"),
    Contact: column.onlyIn("open")({
      "Mail label": text("Mail").for("Mail"), Mail: field.takes("email"),
      "Mail mistake": text.for("Mail").onlyIn("late").onlyIn("wrong"),
    }),
    Guest: row.many({ "Phone label": text.for("Phone"), Phone: field, "Phone mistake": text("No").for("Phone").onlyIn("wrong") }),
    "Lent label": text("Lent").for("Lent field"), "Lent field": same("Kinds.Name"), "Off label": text.for("Off field"),
    "Off field": field.disabled, Photo: field.takes("picture"), "Photo label": text("Photo").for("Photo"),
    "Photo mistake": text("No").for("Photo").onlyIn("wrong"), Lent: same("Kinds.Papers"), Shots: field("Shot").takes("files").many,
  }),
  As: screen({
    Off: same("States.List").as("empty"), Bad: same("States.List").as("failed"), All: same("States.List").as("filled").as("failed"),
    Go: same("States.List").as("empty").to("Kinds"), Late: same("States.List").as("failed").onlyIn("late"),
    Deep: same("Borrows.Small").as("ready"), Own: same("Borrows.Own").as("mine"), First: same("Bad"), Second: same("First").as("filled"),
  }),
  Always: screen({
    Many: same("States.List").as("failed").many, Over: same("States.List").as("failed").over("Always"),
    Lies: same("States.List").as("empty").over("Always"), Rows: row.many({ In: same("States.List").as("failed") }),
    Wide: column.over("Always").onlyIn("late")({ In: same("States.List").as("failed") }),
  }),
  Deeper: screen({
    Shut: same("Deeper.Door").as("shut"), Door: column({
      Main: column({ In: button("In").onlyIn("open"), Out: button("Out").onlyIn("shut"), Why: text.onlyIn("shut"), Late: text.onlyIn("late") }),
    }),
  }),
  Within: screen({
    Kept: same("Within.Pair").as("empty"), Pair: column({ One: same("States.List"), Two: same("States.List").as("failed") }),
    Top: same("Within.Tops").as("asked"), Tops: column({
      Ask: column.over("Within").onlyIn("asked")({ Yes: button("Yes") }), Said: text("Saved").over("Within").onlyIn("asked"),
      Icon: picture.onlyIn("asked"), Other: button("Go").onlyIn("done"), Lower: same("Within.Pair"),
    }),
  }),
  Both: screen({
    Slow: same("Both.List").as("slow"), Gray: same("Both.List").as("loading"), Calm: same("Both.List").as("filled").as("slow"),
    Two: same("Both.List").as("loading").as("slow"), List: column({
      Row: row.many.onlyIn("filled")({ Name: text }), Wait: text.onlyIn("loading"), Note: text.onlyIn("loading").onlyIn("slow"),
      Stop: button("Stop").onlyIn("slow").onlyIn("filled"), Always: text,
    }),
  }),
  Faults: screen({
    All: same("Faults.Join").as("wrong"), Late: same("Faults.Join").as("late"), Each: same("Faults.Join").as("late").as("wrong"),
    Site: same("Faults.Join.Web").as("wrong"), Join: column({
      "Web label": text("Web").for("Web"), Web: field.takes("web address"), "Web mistake": text.for("Web").onlyIn("wrong"),
      Fan: toggle, "Fan mistake": text("No").for("Fan").onlyIn("late").onlyIn("wrong"), Early: button("Go").onlyIn("early"),
      "Web link": text("Why?").for("Web").onlyIn("wrong").to("Kinds"),
    }),
  }),
  Named: screen({
    Left: row({ Face: picture, Save: picture }), Right: row({ Face: picture, Save: button("Save") }),
    Face: button("Face"), End: picture, Last: row({ End: button("End") }),
  }),
  SameMail: screen({
    "Mail label": text("Mail").for("Mail"), Mail: same("Mail"), "Mail mistake": text("No").for("Mail").onlyIn("wrong"),
  }),
  Mail: field.takes("email"),
`;
const OWN: Readonly<Record<Own, string>> = {
  ...{ says: '"words"', onPress: "go", to: '"/there"', value: '"words"' },
  ...{ onType: "go", on: "true", onToggle: "go", options: '["words", 7]', onChoose: "go" },
  onFiles: "go",
};
const PICTURE = '"src": "/ada.png", "says": "Ada"';
/** There are words in a field, a list of them in a choice for several, and a number in a slider. */
const ownIn = (name: Own, { kind, several }: Box): string =>
  name === "value" && several
    ? '["words"]'
    : name === "value" && kind === "slider"
      ? "7"
      : OWN[name];
/** Hears of every place in a page, and can write something else there. Nothing leaves it out. */
type Change = (place: string, value: string, needed: Needed) => string;
/** Whether it only takes a picture. Whatever else can be left out lies on top, or nobody can use it. */
const isPicture = ({ isOptional, group, box }: Needed): boolean =>
  isOptional && group !== "on top" && !box.disabled;
/** What code had to give before it could give a picture. */
const withoutPictures = (needed: Needed): Needed => ({
  ...needed,
  inside: needed.inside.filter((one) => !isPicture(one)).map(withoutPictures),
});

/** Writes what code gives to a box, from what running code says that it needs. */
function writeValue(needed: Needed, place: string, change: Change): string {
  const { own, states, inside, group, box } = needed;
  const all = [
    ...own.map((name) => [name, ownIn(name, box)] as const),
    ...states.slice(0, 1).map((state) => ["is", JSON.stringify(state)] as const),
  ];
  const hasClose = change(`${place} / onClose`, "", needed) !== "";
  const hasRead = change(`${place} / onRead`, "", needed) !== "";
  const isClosing = hasClose || hasRead;
  if (all.length + inside.length === 0 && group === "on top" && !isClosing) {
    return "true";
  }
  if (isPicture(needed) && inside.length === 0) {
    const [closes, reads, nobody] = ["onClose", "onRead", "Nobody"].map((name) => {
      const value = change(`${place} / ${name}`, "", needed);
      return value === "" ? "" : `, ${name}: ${value}`;
    });
    return `{ ${PICTURE}${closes}${reads}${nobody} }`;
  }
  // What stands alone needs no object: a single value, or the state of a box among others. Only a field for files has no short way.
  const [single] = all.length + inside.length === 1 && (own.length > 0 || !group) ? all : [];
  const isShort = single !== undefined && !isClosing && single[0] !== "onFiles";
  return isShort ? single[1] : writeObject(needed, all, place, change);
}
function writeObject(
  needed: Needed,
  own: readonly (readonly [name: string, value: string])[],
  place: string,
  change: Change,
): string {
  const parts = [
    ...own.map(([name, value]) => [name, change(`${place} / ${name}`, value, needed)] as const),
    ...needed.inside.map((one) => {
      const at = `${place} / ${one.key}`;
      const value = writeValue(one, at, change);
      const row = `each([1], (): Fill<typeof Drawing, ${JSON.stringify(one.entry.path)}> => (${value}))`;
      const right = one.group === "rows" ? row : value;
      return [one.key, change(at, one.isOptional && value === "true" ? "" : right, one)] as const;
    }),
    ["onClose", change(`${place} / onClose`, "", needed)] as const,
    ["onRead", change(`${place} / onRead`, "", needed)] as const,
    ["Nobody", change(`${place} / Nobody`, "", needed)] as const,
  ];
  const given = parts.filter(([, value]) => value !== "");
  return `{ ${given.map(([name, value]) => `${JSON.stringify(name)}: ${value}`).join(", ")} }`;
}
/** A whole page is always an object. */
function writePage(needed: Needed, change: Change): string {
  const is = needed.states.slice(0, 1).map((state) => ["is", JSON.stringify(state)] as const);
  return `fill(Drawing, ${JSON.stringify(needed.key)}, ${writeObject(needed, is, needed.key, change)});`;
}
/** Every other thing that can stand at a place, and whether it's right there. */
function elseAt(
  tree: Tree,
  place: string,
  needed: Needed,
): readonly (readonly [value: string, isRight: boolean])[] {
  const name = place.split(" / ").at(-1);
  if (name === "Nobody") {
    return [["go", false]];
  }
  if (name === "onClose") {
    return [["go", allThatIsSaid(tree, needed.entry.box).over !== undefined]];
  }
  if (name === "onRead") {
    return [
      [
        "go",
        allThatIsSaid(tree, needed.entry.box).over !== undefined || needed.box.kind === "button",
      ],
    ];
  }
  if (name === "says") {
    return [["", false], ...STANDS_OUT.map((one) => [one, !isUsed(needed.box.kind)] as const)];
  }
  if (name !== needed.key) {
    return [["", false]];
  }
  const { box, own, group } = needed;
  const canShow = box.kind === "picture" && !box.inside && group !== "rows";
  const isText = own.join() === "says" && !isUsed(box.kind) && group !== "rows";
  return [
    ...(isText ? STANDS_OUT.map((one) => [one, true] as const) : []),
    ["", needed.isOptional],
    ["undefined", needed.isMaybe],
    ...(canShow && place.startsWith("Faces") ? pictures(own.includes("onPress")) : []),
  ];
}
/** Words of which some stand out go wherever one only reads them. */
const STANDS_OUT = [`words("a ", bold("b"))`, `code("c")`];
/** What a picture can get. With an arrow, it needs its press all the same. */
const pictures = (isPressed: boolean): readonly (readonly [value: string, isRight: boolean])[] => {
  const press = isPressed ? "onPress: go, " : "";
  return [
    [`{ ${press}${PICTURE}, fit: "whole" }`, true],
    [`{ ${press}src: null, says: "" }`, true],
    [`{ ${press}src: undefined, says: "Ada" }`, true],
    [`{ ${press}src: "/ada.png" }`, false],
    [`{ ${press}says: "Ada" }`, false],
    [`{ ${press}${PICTURE}, fit: "all" }`, false],
    ["go", isPressed],
    [`{ ${PICTURE} }`, !isPressed],
  ];
};

it("asks for the same as running code, no more and no less", { timeout: 120_000 }, () => {
  const tree = runInNewContext(`drawing({${EVERYTHING}})`, { ...every }) as Tree;
  const right: string[] = [];
  const wrong: string[] = [];
  for (const { name, kind } of tree.boxes) {
    if (kind !== "screen") {
      continue;
    }
    const page = (change: Change): string => writePage(needs(tree, name), change);
    // Whatever code gave before still goes.
    right.push(writePage(withoutPictures(needs(tree, name)), (_, value) => value));
    const places = new Map<string, Needed>();
    right.push(
      page((place, value, needed) => {
        places.set(place, needed);
        return value;
      }),
    );
    for (const [at, needed] of places) {
      for (const [other, isRight] of elseAt(tree, at, needed)) {
        const text = page((place, value) => (place === at ? other : value));
        (isRight ? right : wrong).push(text);
      }
    }
  }
  const lines = [`const Drawing = drawing({${EVERYTHING}});`, "const go = (): void => undefined;"];
  const above = lines.join("\n").split("\n").length;
  const said = new Set(
    check([...lines, ...right, ...wrong].join("\n")).map(({ line }) => line - above),
  );
  expect(right.filter((_, at) => said.has(at + 1))).toEqual([]);
  expect(wrong.filter((_, at) => !said.has(right.length + at + 1))).toEqual([]);
  expect(right.length).toBeGreaterThanOrEqual(473);
  expect(wrong.length).toBeGreaterThanOrEqual(1738);
});

it("accepts rest and wide + rest in row.wraps.scrolls and refuses wraps on non-rows or horizontal at with rest", () => {
  const valid = `const Cards = drawing({
  Home: screen.row.wraps({
    Deck: row.wraps.rest.scrolls({
      Card: column.wide(300).rest.at("top").many({ Name: title("Soup") }),
      Pick: choice("One", "Two").row.wraps.several,
    }),
  }),
});`;
  expect(check(valid)).toEqual([]);
  const badAt = check(
    `const Bad = drawing({ Home: screen({ Deck: row.wraps({ Card: box.wide(300).at("left").rest }) }) });`,
  );
  expect(badAt[0]?.says ?? "").toContain("can't take the rest and sit at the left");
  const badCol = check(`const Bad = drawing({ Home: screen({ Col: column.wraps({ A: box }) }) });`);
  expect(badCol[0]?.says ?? "").toContain("Property 'wraps' does not exist");
  const badChoice = check(`const Bad = drawing({ Home: screen({ Pick: choice("A").wraps }) });`);
  expect(badChoice[0]?.says ?? "").toContain("Property 'wraps' does not exist");
});

it("checks search choices, their wire fields, and their look addresses", () => {
  const valid = `const Invite = drawing({
  Invite: screen({
    "Who label": text("Who comes along?").for("Who"),
    Who: choice("A name").takes("search"),
    Guests: choice("Names", "Ada", "Ben").takes("search").several,
    Tags: choice.several.takes("search"),
  }),
});
const go = (): void => undefined;
export const who: Fill<typeof Invite, "Who"> = {
  value: null,
  options: undefined,
  onChoose: go,
  onSearch: (query, signal) => { if (!signal.aborted) query.trim(); },
  empty: "Nobody by that name",
  waiting: "Looking…",
};
export const guests: Fill<typeof Invite, "Guests"> = {
  value: ["ada"],
  options: [{ id: "ada", says: "Ada" }],
  onChoose: (ids: readonly string[]) => ids.length,
  onSearch: (query) => { query.trim(); },
  says: "Guests",
  empty: "No matches",
  waiting: "Loading…",
};
export const tags: Fill<typeof Invite, "Tags"> = {
  value: [],
  options: [],
  onChoose: go,
  says: "Tags",
};`;
  expect(check(valid)).toEqual([]);
  const missingSays = check(
    `const Bad = drawing({ Home: screen({ Tags: choice.takes("search").several }) });
const go = (): void => undefined;
export const tags: Fill<typeof Bad, "Tags"> = { value: [], options: [], onChoose: go };`,
  );
  expect(missingSays[0]?.says ?? "").toContain("Property 'says' is missing");
  const badTakes = check(
    `const Bad = drawing({ Home: screen({ Who: choice("A").takes("email") }) });`,
  );
  expect(badTakes[0]?.says ?? "").toContain(
    `Argument of type '"email"' is not assignable to parameter of type '"search"'`,
  );
  const badRow = check(
    `const Bad = drawing({ Home: screen({ Who: choice("A").takes("search").row }) });`,
  );
  expect(badRow[0]?.says ?? "").toContain("Property 'row' does not exist");
});

it("accepts onRead on overlays, lifted list rows, and buttons, and rejects it on links and empty fixed overlays", () => {
  const valid = `const Notes = drawing({
  Home: screen({
    Copy: button("Copy"),
    Go: link("Go"),
    Saved: text("Saved").over("Home"),
    Note: row.many.over("Home")({ Says: text, Undo: button("Undo").onlyIn("undo") }),
  }),
});
const go = (): void => undefined;
export const page = fill(Notes, "Home", {
  Copy: { onPress: go, says: "Copied", onRead: go },
  Go: "/go",
  Saved: { onRead: go },
  Note: each([1], () => ({ is: null, Says: "Saved", Undo: undefined, onRead: go })),
});
export const both: Fill<typeof Notes, "Saved"> = { onClose: go, onRead: go };
export const unset: Fill<typeof Notes, "Copy"> = { onPress: go, onRead: undefined };`;
  expect(check(valid)).toEqual([]);
  const emptyFixed = check(
    `const Notes = drawing({ Home: screen({ Saved: text("Saved").over("Home") }) });
export const bad = fill(Notes, "Home", { Saved: {} });`,
  );
  expect(emptyFixed.length).toBeGreaterThan(0);
  const badLink = check(
    `const Notes = drawing({ Home: screen({ Go: link("Go") }) });
const go = (): void => undefined;
export const bad = fill(Notes, "Home", { Go: { to: "/go", onRead: go } });`,
  );
  expect(badLink[0]?.says ?? "").toContain("'onRead' does not exist");
});
