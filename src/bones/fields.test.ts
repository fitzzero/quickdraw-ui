// A text can be for a field, and a field says what somebody types there. Whoever writes a drawing or a change of one hears what
// can't be, and which fields there are.
import { describe, expect, it } from "vitest";
import { find } from "#bones/address";
import { act } from "#bones/act";
import { statesBeside } from "#bones/beside-field";
import { forNobody, ONLY_SEARCH_CHOICE, ONLY_TEXT, ONLY_TYPED } from "#bones/fields";
import { change } from "#bones/lines";
import { resolve } from "#bones/resolve";
import { readText, writeText } from "#bones/text";
import { isMistake, statesIn, statesOf, type Tree } from "#bones/tree";

const FORM = `Join: screen, 390 x 844
  Email label: text "E-mail address", for Email
  Email: field "you@example.com", takes email
  Email mistake: text "That's no address", for Email, only in wrong
  Password label: text "Password", for Password
  Password: field, takes new password
`;
function read(text: string): Tree {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
}
/** What is left out of a text, in the words that somebody gets to read. */
const wrongIn = (text: string): readonly string[] =>
  readText(text).wrong.map(({ line, what }) => `${line}: ${what}`);
/** What a few lines have changed, and what is wrong with them. */
function changed(text: string, lines: string): readonly string[] {
  const { did, wrong } = change(read(text), lines);
  return [...did.map(({ says }) => says), ...wrong.map(({ what }) => what)];
}

it("goes to text and back, with whole addresses in between", () => {
  const tree = read(FORM);
  expect(writeText(tree)).toBe(FORM);
  expect(find(tree, "Email mistake").box).toEqual({
    ...{ name: "Email mistake", kind: "text", words: "That's no address" },
    ...{ for: "Join.Email", onlyIn: "wrong" },
  });
  expect(find(tree, "Join.Password").box).toEqual({
    ...{ name: "Password", kind: "field", takes: "new password" },
  });
  expect(resolve(tree).tree).toBe(tree);
});

describe("what a text is for", () => {
  it("is the nearest field with that name, so two pages needn't call theirs otherwise", () => {
    const text = `Join: screen
  Email label: text "E-mail address", for Email
  Email: field "x"

Sign in: screen
  Email label: text "E-mail address", for Email
  Card
    Email: field "y"
`;
    const tree = read(text);
    expect(find(tree, "Join.Email label").box.for).toBe("Join.Email");
    expect(find(tree, "Sign in.Email label").box.for).toBe("Sign in.Card.Email");
    expect(writeText(tree)).toBe(text);
  });
  it("is never a box that nobody fills in, also when that has the same name", () => {
    const tree = read(`Join: screen
  Email: text "E-mail address", for Email
  Card
    Email: field "x"
`);
    expect(find(tree, "Join.Email").box.for).toBe("Join.Card.Email");
  });
  it("can be a choice, a slider or a switch, and a part that is one of them", () => {
    const tree = read(`Join: screen
  Size label: text "Shirt size", for Size
  Size: choice "Choose a size"
  Size mistake: text "None of these is left", for Size, only in wrong
  Loud label: text "Loudness", for Loud
  Loud: slider
  News label: text "News", for News
  News: switch
  Mail label: text "Mail", for Mail
  Mail: same as Our mail
Our mail: field, takes email
`);
    expect(find(tree, "Mail label").box.for).toBe("Join.Mail");
    expect(find(tree, "Size label").box.for).toBe("Join.Size");
    expect(find(tree, "Loud label").box.for).toBe("Join.Loud");
    expect(isMistake(find(tree, "Size mistake").box)).toBe(true);
  });
  it.each([
    [
      "Label: text, for Mail\n  Email: field\n  Send: button\n  Mute: switch",
      '2: `for Mail` is left out: no box is called "Mail". The fields, choices, sliders and switches on this page: Email, Mute',
    ],
    [
      "Label: text, for Send\n  Email: field\n  Send: button",
      '2: `for Send` is left out: "Send" is no field, no choice, no slider and no switch. The fields, choices, sliders and switches on this page: Email',
    ],
    [
      "Label: text, for Mail",
      `2: \`for Mail\` is left out: no box is called "Mail". There's no field, no choice, no slider and no switch on this page`,
    ],
    [
      "Label: text, for Email\n  Left\n    Email: field\n  Right\n    Email: field",
      '2: `for Email` is left out: "Email" fits 2 boxes: Home.Left.Email, Home.Right.Email',
    ],
    [
      "Label: text, for Shop.Name\n  Email: field\nShop: screen\n  Name: field",
      '2: `for Shop.Name` is left out: "Label" can\'t be for a box of another screen',
    ],
    [
      "Label: text, for Phone\n  Guest: many\n    Phone: field",
      '2: `for Phone` is left out: "Label" can\'t be for "Phone". Both have to stand in the same row of a list, or in none',
    ],
    ["Label: button, for Email\n  Email: field", `2: \`for Email\` is left out: ${ONLY_TEXT}`],
  ])("isn't there in %j", (inside, says) => {
    expect(wrongIn(`Home: screen\n  ${inside}`)).toEqual([says]);
  });
  it("names only the first few of many fields", () => {
    const fields = Array.from({ length: 9 }, (_, k) => `  Field ${k}: field`).join("\n");
    expect(wrongIn(`Home: screen\n  Label: text, for Email\n${fields}`)).toEqual([
      '2: `for Email` is left out: no box is called "Email". The fields, choices, sliders and switches on this page: Field 0, Field 1, Field 2, Field 3, Field 4, Field 5 and 3 more',
    ]);
  });
});

describe("what is wrong with a field", () => {
  it("is no state of the box around the text", () => {
    const { box } = find(read(FORM), "Join");
    const [, , mistake] = box.inside ?? [];
    expect(mistake && [isMistake(mistake), statesOf(mistake)]).toEqual([true, []]);
    expect(statesIn(box.inside ?? [])).toEqual([]);
    // Without a field, it's a state like any other.
    expect(statesOf({ onlyIn: "wrong" })).toEqual(["wrong"]);
    expect(statesOf({ for: "Join.Email", onlyIn: ["late", "wrong"] })).toEqual(["late"]);
  });
  it("can lie at the top, beside a field that's a part, where no box is around it", () => {
    const text = `Mail: field "x"
Mail mistake: text "No", for Mail, only in wrong
`;
    expect(writeText(read(text))).toBe(text);
    expect(wrongIn('Hint: text "x", only in wrong')).toEqual([
      "1: `only in wrong` is left out: \"Hint\" isn't in any box, so it can't be there only sometimes",
    ]);
    // Only a text can say that. On any other box it's a state like all others, and at the top there are none.
    expect(wrongIn('Mail: field "x"\nHint: for Mail, only in wrong')).toEqual([
      `2: \`for Mail\` is left out: ${ONLY_TEXT}`,
      "2: `only in wrong` is left out: \"Hint\" isn't in any box, so it can't be there only sometimes",
    ]);
  });
  it("asks for nothing when that field isn't there, wherever the text stands", () => {
    const text = { kind: "text", words: "No", for: "Mail" } as const;
    const inside = [
      { ...text, name: "Mistake", onlyIn: "wrong" },
      { ...text, name: "Late", onlyIn: ["late", "wrong"] },
    ];
    const { tree, wrong } = resolve({
      ...{
        boxes: [
          { name: "Home", inside },
          { ...text, name: "Note", onlyIn: "wrong" },
        ],
      },
      arrows: [],
    });
    expect(wrong.map(({ box }) => box)).toEqual(["Home.Mistake", "Home.Late", "Note"]);
    expect(writeText(tree)).toBe(`Home
  Mistake: text "No"
  Late: text "No", only in late
Note: text "No"
`);
    // So a second look finds nothing any more.
    expect(resolve(tree)).toEqual({ tree, wrong: [] });
  });
  it("drops wrong from an already-detached mistake box when told it was for a field", () => {
    expect(forNobody({ name: "Mistake", onlyIn: "wrong" }, true)).toEqual({ name: "Mistake" });
    expect(forNobody({ name: "Late", onlyIn: ["late", "wrong"] }, true)).toEqual({
      name: "Late",
      onlyIn: "late",
    });
    const plain = { name: "Plain", onlyIn: "late" } as const;
    expect(forNobody(plain, true)).toBe(plain);
    const own = { name: "Own", onlyIn: "wrong" } as const;
    expect(forNobody(own)).toBe(own);
  });
});

describe("what a field takes", () => {
  it.each([
    ['Email: field "x", takes emails', "Did you mean `takes email`?"],
    ['Email: field "x", taks email', "Did you mean `takes email`?"],
    ['Email: field "x", takes fax', "A field takes one of these: name, first name, last name, "],
    ['Photo: field "x", takes pictures', "Did you mean `takes picture`?"],
  ])("is one of our words, or else one hears them: %s", (line, says) => {
    const [wrong = "", ...others] = wrongIn(line);
    expect(wrong).toContain(says);
    expect(others).toEqual([]);
  });
  it("only a field can say, and a password has one line", () => {
    expect(wrongIn('Hint: text "x", takes email')).toEqual([
      `1: \`takes email\` is left out: ${ONLY_TYPED}`,
    ]);
    expect(wrongIn("Pass: field, takes password, 4 lines")).toEqual([
      '1: `4 lines` is left out: "Pass" takes a password, and that always has one line',
    ]);
    expect(wrongIn("Pass: field, takes password, 1 line")).toEqual([]);
    // Whoever wants more room for what somebody drops says how high it is.
    expect(wrongIn("Papers: field, takes files, 4 lines")).toEqual([
      '1: `4 lines` is left out: "Papers" takes files, and that always has one line',
    ]);
    expect(wrongIn("Photo: field, takes a picture, 4 lines")).toEqual([
      '1: `4 lines` is left out: "Photo" takes a picture, and that always has one line',
    ]);
    expect(wrongIn("Photo: field, takes a file, 120 high")).toEqual([]);
    const invite = `Invite: screen\n  Who: choice "A name", takes search\n  Guests: choice "Names", takes search, several\n`;
    expect(writeText(read(invite))).toBe(invite);
    expect(wrongIn('Who: choice "A name", takes email')).toEqual([
      `1: \`takes email\` is left out: ${ONLY_SEARCH_CHOICE}`,
    ]);
  });
});

describe("a change", () => {
  it.each([
    // What isn't there needn't be taken away.
    ["set Email: takes phone, not for", ["Email: takes phone (was takes email)"]],
    ["set Email: not takes", ["Email: no longer takes email"]],
    ["set Email: takes a telephone", ["Email: takes phone (was takes email)"]],
    ["set Email label: for Password", ["Email label: for Password (was for Email)"]],
    // Nobody has asked for a state of the page that is called "wrong".
    ["set Email mistake: not for", ["Email mistake: no longer for Email, only in wrong"]],
    [
      "set Email label: button",
      ['Email label: button "E-mail address" (was text "E-mail address"), no longer for Email'],
    ],
    [
      "set Email: takes password, 4 lines",
      [
        "Email: takes password (was takes email)",
        '`4 lines` is left out: "Email" takes a password, and that always has one line',
      ],
    ],
    [
      "set Email label: for Mail",
      [
        '`for Mail` is left out: no box is called "Mail". The fields, choices, sliders and switches on this page: Email, Password',
      ],
    ],
    [
      "remove Email",
      ["\"Email\" can't go, because it's still needed by Email label, Email mistake"],
    ],
  ])("says what it did: %s", (lines, says) => {
    expect(changed(FORM, lines)).toEqual(says);
  });
  it("adds a field with its texts at once, each for the new one", () => {
    const { tree, wrong } = change(
      read(FORM),
      `add Join.Group: after Password
  Email label: text "Another address", for Email
  Email: field, takes email`,
    );
    expect(wrong).toEqual([]);
    expect(find(tree, "Group.Email label").box.for).toBe("Join.Group.Email");
  });
  it("puts a new text at its field when the line says no place: a label above it, all others below", () => {
    const page = `Join: screen
  Row: row
    Email: field "x"
    "Look": button
  Guest: row, many
    Phone: field
`;
    const after = (...lines: readonly string[]): string => {
      const { tree, wrong } = change(read(page), lines.join("\n"));
      expect(wrong).toEqual([]);
      return writeText(tree);
    };
    // There's no room for it in a row, unless that's one of many.
    expect(
      after(
        `add Mistake: text "No", for Email, only in wrong`,
        `add Label: text "Mail", for Email`,
        `add Hint: text "Nobody sees it", for Email`,
        `add Wrong: text "No", for Phone, only in wrong`,
      ),
    ).toBe(`Join: screen
  Label: text "Mail", for Email
  Row: row
    Email: field "x"
    "Look": button
  Hint: text "Nobody sees it", for Email
  Mistake: text "No", for Email, only in wrong
  Guest: row, many
    Phone: field
    Wrong: text "No", for Phone, only in wrong
`);
    // Whoever says a place gets that one.
    expect(after(`add Join.Label: text "Mail", for Email`)).toMatch(/Phone: field\n {2}Label/);
    expect(after(`add Label: text "Mail", for Email, after Guest`)).toMatch(
      /Phone: field\n {2}Label/,
    );
    // And whoever means no field hears that, as before.
    const { wrong } = change(read(page), 'add Label: text "Mail", for Fax');
    expect(wrong.map(({ what }) => what)).toEqual([
      expect.stringContaining('`for Fax` is left out: no box is called "Fax"'),
    ]);
  });
  it("knows a state of a field by the texts for it, and by none that only stands at it", () => {
    const tree = read(`Join: screen
  Name: field
  Email: field
  Mistake: text "No", for Email, only in wrong, over Join, below Name
  Hint: text "Yes", for Name
  Box: text "Who", only in wrong
`);
    const statesOfAll = tree.boxes[0]?.inside?.map(({ name }) => [
      name,
      statesIn(statesBeside(tree, `Join.${name}`)),
    ]);
    expect(statesOfAll).toEqual([
      ["Name", []],
      ["Email", ["wrong"]],
      ...["Mistake", "Hint", "Box"].map((name) => [name, []]),
    ]);
  });
  it("lets the texts follow a field that gets another name or goes elsewhere", () => {
    const { tree } = change(read(`${FORM}Card\n`), "rename Email: Mail\nmove Mail: into Card");
    expect(find(tree, "Email label").box.for).toBe("Card.Mail");
    expect(find(tree, "Email mistake").box.for).toBe("Card.Mail");
  });
  it("is taken back to the letter, also when a text loses its field and with it its state", () => {
    const tree = read(FORM);
    for (const not of [["for"], ["onlyIn"], ["for", "onlyIn"], ["kind"]] as const) {
      const step = act(tree, { do: "set", box: "Join.Email mistake", facts: {}, not });
      const back = step?.back.reduce((now, one) => act(now, one)?.tree ?? now, step.tree);
      expect(back, not.join()).toEqual(tree);
    }
  });
  it("lets a text go to the board itself, and it still says what is wrong with its field", () => {
    const { tree } = change(read(FORM), "move Email mistake: to the top level");
    expect(find(tree, "Email mistake").box).toMatchObject({ for: "Join.Email", onlyIn: "wrong" });
  });
});
