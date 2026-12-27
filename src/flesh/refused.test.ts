// What TypeScript 5.9 says about a look that tries to touch the bones. It has no word for what is there, in which
// order, and what's in what. A good message breaks without anybody noticing, so each one stands here.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { Compiler } from "../../scripts/compiler";

const compiler = new Compiler("garden/only-in-this-test.ts");
/** A real look, to which each mistake adds one line. */
const OFFICE = readFileSync("garden/office.ts", "utf8");
/** What the compiler says when this line stands behind that one, and whether it says it about this line. */
function say(line: string, behind: string, above = ""): readonly [says: string, isThere: boolean] {
  const at = OFFICE.indexOf(behind) + behind.length;
  expect(OFFICE.split(behind)).toHaveLength(2);
  const code = `${above}${OFFICE.slice(0, at)}\n${line}${OFFICE.slice(at)}`;
  const [first] = compiler.check(code);
  return [first?.says ?? "nothing", code.split("\n")[(first?.line ?? 0) - 1] === line];
}
const BOXES = "\n  boxes: {";
const [NIGHT, TOP] = ["\n    boxes: {", '\n  name: "Office",'];

it("takes a real look as it is", () => {
  expect(compiler.check(OFFICE)).toEqual([]);
});

const unknown = (word: string): string =>
  `Object literal may only specify known properties, and '${word}' does not exist in type 'BoxLook'`;
const structure: readonly [what: string, line: string, says: string][] = [
  // What is there.
  ["hides a box", "Question: { hidden: true },", unknown("hidden")],
  ["shows a box only sometimes", 'Bar: { onlyIn: "filled" },', unknown("onlyIn")],
  ["makes many of one", "Head: { many: true },", unknown("many")],
  ["says something else", 'Cancel: { says: "Stop" },', unknown("says")],
  ["makes a button of a text", 'Question: { kind: "button" },', unknown("kind")],
  // In which order.
  ["puts a box before another one", "Head: { order: -1 },", unknown("order")],
  ["puts boxes side by side", "Buttons: { row: false },", unknown("row")],
  ["puts a box elsewhere", 'Head: { at: "bottom" },', unknown("at")],
  // What's in what.
  ["puts a new box into another one", "Head: { inside: { Icon: {} } },", unknown("inside")],
  ["puts one box into another one", 'Head: { in: "Chat" },', unknown("in")],
  ["lets something else scroll", "Page: { scrolls: true },", unknown("scrolls")],
];
it.each(structure)("refuses a look that %s", (_, line, says) => {
  const [said, isThere] = say(line, BOXES);
  expect([said.slice(0, says.length), isThere]).toEqual([says, true]);
});

const LINE = "Head: loose,";
const HIDDEN = "hidden: a look has no such word, because it can't touch the bones";
const addresses: readonly [
  what: string,
  line: string,
  says: string,
  behind?: string,
  above?: string,
][] = [
  ["a box that isn't there", "Basket: { round: 8 },", "Basket: there is no such box"],
  ["a box at another place", '"Bar.Chat": { round: 8 },', "Bar.Chat: there is no such box"],
  ["an address for two", '"Name the chat": {},', "Name the chat: two boxes are called that"],
  ["the same in the dark", "Basket: { ink: 255 },", "Basket: there is no such box", NIGHT],
  // Words that come in with a variable. TypeScript alone would let them through.
  ["a loose word", LINE, HIDDEN, BOXES, "const loose = { hidden: true, round: 4 };\n"],
  ["a spread word", "Head: { ...loose },", HIDDEN, BOXES, "const loose = { hidden: 1, gap: 4 };\n"],
];
it.each(addresses)("refuses %s", (_, line, says, behind = BOXES, above = "") => {
  const [said, isThere] = say(line, behind, above);
  expect(said).toContain(`Property '"${says}"' is missing in type`);
  expect(isThere).toBe(true);
});

it("refuses an order of all boxes, and a kind that no drawing knows", () => {
  const [order] = say('order: ["Bar", "Sidebar"],', TOP);
  expect(order).toContain(`Property '"order: a look has no such word`);
  const [card] = say("card: { round: 8 },", "\n  kinds: {");
  expect(card).toContain(`Property '"card: a look has no such word`);
});

it("says where a word about letters belongs", () => {
  const [caps] = say("caps: true,", "\n    title: {");
  expect(caps).toContain(`Property '"caps: it's about letters, so it belongs into words"'`);
});

it("takes how long the rows of all lists are on their way, or those of one", () => {
  expect(say("moves: 260,", "\n  many: {")).toEqual(["nothing", false]);
  expect(say('"Your chats.List.Chat": { moves: 0 },', BOXES)).toEqual(["nothing", false]);
  const [quick] = say('Question: { moves: "quick" },', BOXES);
  expect(quick).toBe("Type 'string' is not assignable to type 'number'.");
  const [dark] = say("Heading: { ink: 255, moves: 260 },", NIGHT);
  expect(dark).toContain(`Property '"moves: only colors can be others here`);
  const [hover] = say("Question: { hover: { moves: 260 } },", BOXES);
  expect(hover).toContain("'moves' does not exist in type 'TouchLook'");
});

it("moves nothing in the dark, and nothing below the mouse", () => {
  const [dark, isThere] = say("Heading: { ink: 255, pad: 4 },", NIGHT);
  expect(dark).toContain(
    `Property '"pad: only colors can be others here, or something would move"'`,
  );
  expect(isThere).toBe(true);
  const [hover] = say("Question: { hover: { pad: 4 } },", BOXES);
  expect(hover).toContain("'pad' does not exist in type 'TouchLook'");
});
