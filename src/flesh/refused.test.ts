// What TypeScript 5.9 says about a look that tries to touch the bones. It has no word for what is there, in which
// order, and what's in what. A good message breaks without anybody noticing, so each one stands here.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { Compiler } from "../../scripts/compiler";

const compiler = new Compiler("garden/only-in-this-test.ts");
/** Real looks, to which each mistake adds one line: a flat one, and one in which things have a thickness. */
const OFFICE = readFileSync("garden/office.ts", "utf8");
const QUICKDRAW = readFileSync("garden/quickdraw.ts", "utf8");
/** The night of those is in their palettes. This one says something about it beside that. */
const LATE = `import { dress, palette } from "@fitzzero/quickdraw-ui/flesh";
import YourChats from "../drawings/your-chats";

const colors = palette({ page: [0xfaf9f6ff, 0x1c1d21ff], brand: [0x2155c4ff, 0x3a6fe0ff] });
const { page, brand } = colors;

export default dress(YourChats, {
  name: "Late",
  words: { font: "sans-serif", size: 15, weight: 400, line: 22 },
  behind: { fill: page },
  paper: { ink: brand, hint: brand, ring: brand, mark: brand.at(25), shadow: 0x000000ff },
  kinds: { button: { fill: page.mix(brand, 10), edge: { from: brand, to: page } } },
  dark: {
    boxes: {
      Create: { fill: 0x5b8bf4ff },
    },
  },
});
`;
/** What the compiler says when this line stands behind that one, and whether it says it about this line. */
function say(
  line: string,
  behind: string,
  above = "",
  look = behind === NIGHT ? LATE : OFFICE,
): readonly [says: string, isThere: boolean] {
  const at = look.indexOf(behind) + behind.length;
  expect(look.split(behind)).toHaveLength(2);
  const code = `${above}${look.slice(0, at)}\n${line}${look.slice(at)}`;
  const [first] = compiler.check(code);
  return [first?.says ?? "nothing", code.split("\n")[(first?.line ?? 0) - 1] === line];
}
const BOXES = "\n  boxes: {";
const [NIGHT, TOP] = ["\n    boxes: {", '\n  name: "Office",'];

it("takes a real look as it is", () => {
  for (const look of [OFFICE, QUICKDRAW, LATE]) {
    expect(compiler.check(look)).toEqual([]);
  }
});

const unknown = (word: string): string =>
  `Object literal may only specify known properties, and '${word}' does not exist in type 'OwnLook<Paint>'`;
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

it("says what a look calls a word of a skin", () => {
  const PRESS = "in a look, that is press: { fill: … }, or on: { fill: … } for a switch that is on";
  const [pressed, isThere] = say("Question: { ink: 255, pressed: 255 },", BOXES);
  expect(pressed).toContain(`Property '"pressed: ${PRESS}"' is missing in type`);
  expect(isThere).toBe(true);
  // Alone in its box, TypeScript finds it by itself.
  expect(say("Question: { pressed: 255 },", BOXES)[0]).toContain("Did you mean to write 'press'?");
  const [ground] = say("ground: 255,", "\n  paper: {");
  expect(ground).toContain(`"ground: in a look, that is behind: { fill: … }, beside paper"`);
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
  expect(hover).toContain("'moves' does not exist in type 'TouchLook<Paint>'");
});

it("moves nothing in the dark, and nothing below the mouse", () => {
  const [dark, isThere] = say("Heading: { ink: 255, pad: 4 },", NIGHT);
  expect(dark).toContain(
    `Property '"pad: only colors can be others here, or something would move"'`,
  );
  expect(isThere).toBe(true);
  const [hover] = say("Question: { hover: { pad: 4 } },", BOXES);
  expect(hover).toContain("'pad' does not exist in type 'TouchLook<Paint>'");
});

const FLAT = "a flat look has no such word. Take dress from @fitzzero/quickdraw-ui/solid";
it("says in a flat look where one gets things with a thickness", () => {
  expect(say("Question: { thick: 4 },", BOXES)).toEqual([
    expect.stringContaining(`Property '"thick: ${FLAT}"' is missing in type`),
    true,
  ]);
  const [rises] = say("Question: { hover: { rises: 4 } },", BOXES);
  expect(rises).toContain(`Property '"rises: ${FLAT}"' is missing in type`);
  const [leans] = say("Question: { hover: loose },", BOXES, "const loose = { leans: 3 };\n");
  expect(leans).toContain(`Property '"leans: ${FLAT}"' is missing in type`);
  const [low] = say("Question: { off: { rises: -3 } },", BOXES);
  expect(low).toContain(`Property '"rises: ${FLAT}"' is missing in type`);
});
it("lets what nobody can use lie lower, and never lean", () => {
  const solid = (line: string, above = ""): string => say(line, BOXES, above, QUICKDRAW)[0];
  expect(solid('"Your chats.Head": { off: { rises: -3, ink: 255 } },')).toBe("nothing");
  expect(solid("Head: { off: { leans: 3 } },")).toContain(
    "'leans' does not exist in type 'OffLook<Paint>'",
  );
  const both = solid("Head: { off: loose },", "const loose = { rises: -3, leans: 3 };\n");
  expect(both).toContain(`Property '"leans: nothing leans while nobody can use it"'`);
});
it("holds a look with a thickness against the drawing as any other, and leaves that out of the dark", () => {
  const solid = (line: string, behind = BOXES): string => say(line, behind, "", QUICKDRAW)[0];
  expect(solid('"Your chats.Head": { thick: 4, press: { rises: -2, leans: 1 } },')).toBe("nothing");
  expect(solid("Basket: { thick: 8 },")).toContain(`Property '"Basket: there is no such box"'`);
  expect(solid("Head: { rises: 8 },")).toContain("'rises' does not exist in type 'OwnLook<Paint>'");
  expect(solid("Head: { hover: { thick: 8 } },")).toContain("'thick' does not exist in type");
  const ONLY = "only colors can be others here, or something would move";
  const night = (look: string): string => `dark: { kinds: { button: ${look} } },`;
  const [top] = ['\n  name: "Quickdraw",'];
  expect(solid(night("{ thick: 4, ink: 1 }"), top)).toContain(`Property '"thick: ${ONLY}"'`);
  expect(solid(night("{ hover: { rises: 4, ink: 1 } }"), top)).toContain(
    `Property '"rises: ${ONLY}"'`,
  );
});

it("lets a single box stand at an angle, and says why nothing else can", () => {
  const solid = (line: string, behind = BOXES): string => say(line, behind, "", QUICKDRAW)[0];
  expect(solid('"Your chats.Head": { turned: { right: 9, up: 2 } },')).toBe("nothing");
  // A flat look has nobody who draws that.
  expect(say("Question: { turned: { right: 9 } },", BOXES)[0]).toContain(
    `Property '"turned: ${FLAT}"' is missing in type`,
  );
  expect(solid("turned: { right: 9 },", "\n    picture: {")).toContain(
    `Property '"turned: a look says that about a single box, in boxes"' is missing in type`,
  );
  expect(solid("Head: { turned: { right: 45 } },")).toContain(
    "Type '45' is not assignable to type 'Degrees",
  );
  expect(solid("Head: { turned: { round: 9 } },")).toContain(
    "'round' does not exist in type 'Readonly<",
  );
});

it("takes what words look like that stand out, and in the dark only their colors", () => {
  const LOUD =
    "{ bold: { weight: 800, ink: 255 }, code: { size: 13, fill: 255, round: 4, pad: 4 } }";
  expect(say(`marks: ${LOUD},`, TOP)).toEqual(["nothing", false]);
  expect(say(`Question: { marks: ${LOUD} },`, BOXES)).toEqual(["nothing", false]);
  expect(say("Heading: { marks: { bold: { ink: 255 } } },", NIGHT)).toEqual(["nothing", false]);
  const link =
    "{ ink: 255, under: false, weight: 600, hover: { ink: 255, fill: 255, under: true } }";
  expect(say(`marks: { link: ${link} },`, TOP)).toEqual(["nothing", false]);
  expect(say(`Heading: { marks: { link: { hover: { ink: 255 } } } },`, NIGHT)).toEqual([
    "nothing",
    false,
  ]);
  const [bald] = say("marks: { bald: { weight: 800 } },", TOP);
  expect(bald).toContain("bald");
  const [italic] = say("Question: { marks: { bold: { italic: true, ink: 255 } } },", BOXES);
  expect(italic).toContain("italic");
  for (const word of ["weight: 800", "size: 13", "pad: 4"]) {
    const [dark, isThere] = say(`Heading: { marks: { code: { ink: 255, ${word} } } },`, NIGHT);
    const name = word.split(":")[0];
    expect(dark).toContain(
      `Property '"${name}: only colors can be others here, or something would move"'`,
    );
    expect(isThere).toBe(true);
  }
  // Below a hand, a link keeps its size. And whether it has a line, only the light side says.
  const ONLY = "only colors can be others here, or something would move";
  const loose = say(
    "marks: { link: loud },",
    TOP,
    "const loud = { hover: { ink: 255, size: 20 } };\n",
  );
  expect(loose[0]).toContain(`Property '"size: ${ONLY}"'`);
  const [under] = say("Heading: { marks: { link: { ink: 255, under: false } } },", NIGHT);
  expect(under).toContain(`Property '"under: ${ONLY}"'`);
});

/** What it says about this line, which stands behind the palette of a look. */
const sayOf = (line: string): string => say(line, "\nconst { page, brand } = colors;", "", LATE)[0];
it("knows the names of a palette, and that a color is a number by day and one at night", () => {
  expect(sayOf("export const { bramd } = colors;")).toBe(
    "Property 'bramd' does not exist on type '{ readonly page: Tone; readonly brand: Tone; }'.",
  );
  expect(sayOf('export const wrong = palette({ brand: "#2155c4" });')).toBe(
    "Type 'string' is not assignable to type 'number | Pair'.",
  );
  expect(sayOf("export const more = palette({ brand: [1, 2, 3] });")).toContain(
    "is not assignable",
  );
  expect(sayOf("export const less = palette({ brand: [1] });")).toContain("'number | Pair'");
  expect(sayOf("export const one: number = brand;")).toBe(
    "Type 'Tone' is not assignable to type 'number'.",
  );
});
it("takes no color where a look wants a size or a shadow", () => {
  const ROOM = "number | readonly [updown: number, sides: number]";
  const [pad, isThere] = say("Question: { pad: brand },", BOXES);
  expect(pad).toContain(`Type 'Tone' is not assignable to type '${ROOM}'.`);
  expect(isThere).toBe(true);
  const [shadow] = say("Question: { shadow: brand },", BOXES);
  expect(shadow).toMatch(/^Type 'Tone' is not assignable to type '.*\bHalo\b/);
});
it("says that a share of a color is in hundredths", () => {
  const HUNDREDTHS = "these are hundredths, so a quarter is 25 and not 0.25";
  for (const [does, much] of [
    ["brand.at(0.25)", "0.25"],
    ["page.mix(brand, 0.04)", "0.04"],
    ["brand.darker(0.5)", "0.5"],
    ["brand.lighter(.5)", "0.5"],
  ] as const) {
    expect(sayOf(`export const part = ${does};`)).toBe(
      `Argument of type '${much}' is not assignable to parameter of type '"${HUNDREDTHS}"'.`,
    );
  }
  // One that somebody has calculated can be any number, and so can a part of one hundredth.
  const fine =
    "const much: number = 1 / 4;\nexport const all = [brand.at(much), brand.at(12.5), brand.on];";
  expect(sayOf(fine)).toBe("nothing");
});
it("says as little about the night as it likes, and only colors", () => {
  expect(say("Heading: { ink: brand, hover: { fill: brand.at(10) } },", NIGHT)[0]).toBe("nothing");
  const paper = say("paper: { ring: brand }, behind: { dots: 0 },", "\n  dark: {", "", LATE);
  expect(paper[0]).toBe("nothing");
  const [pad, isThere] = say("Heading: { ink: brand, pad: 4 },", NIGHT);
  expect(pad).toContain(
    `Property '"pad: only colors can be others here, or something would move"'`,
  );
  expect(isThere).toBe(true);
});
