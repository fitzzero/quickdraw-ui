// A text can be for a field, and a field says what somebody types there. Whoever writes a drawing or a change of one hears what
// can't be, and which fields there are.
import { describe, expect, it } from "vitest";
import { find } from "#bones/address";
import { act, type Change } from "#bones/act";
import { statesBeside } from "#bones/beside-field";
import { forNobody, ONLY_SEARCH_CHOICE, ONLY_TEXT, ONLY_TYPED } from "#bones/fields";
import { change } from "#bones/lines";
import { resolve } from "#bones/resolve";
import { readText, writeText } from "#bones/text";
import { isMistake, isSame, statesIn, statesOf, type Tree } from "#bones/tree";
import { Dice } from "#board/robot";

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
  it("means the box on its page when a field part has the same name", () => {
    const text = `Join: screen
  Reply: same as Mail
  Mail label: text "Mail", for Mail
  Mail: same as Mail
  Mail mistake: text "No", for Mail, only in wrong
Mail: field, takes email
`;
    const tree = read(text);
    expect(find(tree, "Join.Mail label").box.for).toBe("Join.Mail");
    expect(find(tree, "Join.Mail mistake").box.for).toBe("Join.Mail");
    expect(writeText(tree)).toBe(text);
    expect(resolve(tree).tree).toBe(tree);
    expect(statesIn(statesBeside(tree, "Join.Mail"))).toEqual(["wrong"]);
    expect(statesIn(statesBeside(tree, "Mail"))).toEqual([]);

    // In a list row, a repeated field with its part's name also owns its label.
    const listText = `Join: screen
  Guest: row, many
    Mail label: text "Mail", for Mail
    Mail: same as Mail
Mail: field, takes email
`;
    const listTree = read(listText);
    expect(find(listTree, "Join.Guest.Mail label").box.for).toBe("Join.Guest.Mail");
    expect(writeText(listTree)).toBe(listText);

    // A text at the top still means the top-level part, even when a screen repeats it under the same name.
    const topText = `Join: screen
  Mail: same as Mail
Mail: field, takes email
Mail mistake: text "No", for Mail, only in wrong
`;
    const topTree = read(topText);
    expect(find(topTree, "Mail mistake").box.for).toBe("Mail");
    expect(writeText(topTree)).toBe(topText);

    // A whole address on the same screen still picks the outer field over a nearer one of the same short name.
    const outer = read(`Join: screen
  Mail: same as Mail
  Card
    Label: text "Outer", for Join.Mail
    Mail: same as Mail
Mail: field, takes email
`);
    expect(find(outer, "Join.Card.Label").box.for).toBe("Join.Mail");

    // Two matching boxes on the page stay ambiguous even when a top-level field part shares the name.
    expect(
      wrongIn(`Join: screen
  Label: text "Mail", for Mail
  Left
    Mail: same as Mail
  Right
    Mail: same as Mail
Mail: field, takes email
`),
    ).toEqual(['2: `for Mail` is left out: "Mail" fits 2 boxes: Join.Left.Mail, Join.Right.Mail']);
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
  it("drops for and its wrong state when a same cycle strips the repeated field", () => {
    const cycle = readText(`Box: field
  Label: text "Name", for Name, only in wrong
  Name: same as Box
`);
    expect(cycle.wrong.map(({ line, what }) => `${line}: ${what}`)).toEqual([
      '2: `for Name` is left out: "Name" is no field, no choice, no slider and no switch. The fields, choices, sliders and switches on this page: Box',
      '3: `same as Box` is left out: "Name" can\'t be a part of itself',
    ]);
    expect(find(cycle.tree, "Box.Label").box).toEqual({
      name: "Label",
      kind: "text",
      words: "Name",
    });
    expect(resolve(cycle.tree).tree).toBe(cycle.tree);

    const outer = readText(`Home: screen
  Label: text "Name", for Name
  Name: same as Box.Inner
Box: field
  Inner: same as Box
`);
    expect(outer.wrong.map(({ line, what }) => `${line}: ${what}`)).toEqual([
      '2: `for Name` is left out: "Name" is no field, no choice, no slider and no switch. There\'s no field, no choice, no slider and no switch on this page',
      '5: `same as Box` is left out: "Inner" can\'t be a part of itself',
    ]);
    expect(find(outer.tree, "Home.Label").box.for).toBeUndefined();
    expect(resolve(outer.tree).tree).toBe(outer.tree);

    const added = change(
      read("Home: screen\n"),
      'add Box: field\n  Label: text "Name", for Name\n  Name: same as Box',
    );
    expect(added.did).toHaveLength(1);
    expect(added.wrong.map(({ line, what }) => `${line}: ${what}`)).toEqual([
      '2: `for Name` is left out: "Name" is no field, no choice, no slider and no switch. The fields, choices, sliders and switches on this page: Box',
      '3: `same as Box` is left out: "Name" can\'t be a part of itself',
    ]);
    expect(find(added.tree, "Box.Label").box.for).toBeUndefined();
    expect(resolve(added.tree).tree).toBe(added.tree);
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
  it("refuses turning a repeated field part away from a field, just like a direct field", () => {
    const direct = read('Home: screen\n  Label: text "Name", for Name\n  Name: field\n');
    const repeated = read(
      'Home: screen\n  Label: text "Name", for Name\n  Name: same as Box\nBox: field\n',
    );
    const cases: readonly (readonly [string | readonly Change[], string | readonly Change[]])[] = [
      ['set Home.Name: button "Go"', 'set Box: button "Go"'],
      ['set Home.Name: button "Go", 200 wide', 'set Box: button "Go", 200 wide'],
      ["set Home.Name: not field", "set Box: not field"],
      [
        [{ do: "set", box: "Home.Name", facts: { kind: "button", words: "Go" } }],
        [{ do: "set", box: "Box", facts: { kind: "button", words: "Go" } }],
      ],
    ];
    for (const [onDirect, onRepeated] of cases) {
      const a = change(direct, onDirect);
      const b = change(repeated, onRepeated);
      expect(b.wrong).toEqual(a.wrong);
      expect(b.wrong.length).toBeGreaterThan(0);
      expect(b.did.length).toBe(a.did.length);
      expect(resolve(b.tree).tree).toBe(b.tree);
      if (a.did.length === 0) {
        expect(b.tree).toBe(repeated);
      } else {
        expect(find(b.tree, "Box").box).toEqual({ name: "Box", kind: "field", wide: 200 });
      }
    }
    const cleared = change(repeated, 'set Label: not for\nset Box: button "Go"');
    expect(cleared.wrong).toEqual([]);
    expect(find(cleared.tree, "Box").box).toEqual({ name: "Box", kind: "button", words: "Go" });
    expect(find(cleared.tree, "Home.Label").box.for).toBeUndefined();
    const again = readText(writeText(cleared.tree));
    expect(again.wrong).toEqual([]);
    expect(isSame(again.tree, cleared.tree)).toBe(true);
  });
  it("follows chains, mistakes, pages, filled kinds and list rows on repeated parts", () => {
    const chained = read(`Home: screen
  Label: text "Name", for Name
  Name: same as Mid
Mid: same as Box
Box: field
Other: switch
Plain: button "No"
`);
    for (const line of [
      'set Box: button "Go"',
      "set Box: not field",
      "set Box: same as Plain",
      'set Mid: button "Go"',
      "set Mid: same as Plain",
    ]) {
      const out = change(chained, line);
      expect(out.tree, line).toBe(chained);
      expect(
        out.wrong.map(({ what }) => what),
        line,
      ).toEqual([expect.stringContaining('it doesn\'t go with Label: "Name" is no field')]);
      expect(resolve(out.tree).tree).toBe(out.tree);
    }
    for (const line of [
      'set Box: choice "Pick"',
      "set Box: slider",
      "set Box: switch",
      'set Box: tick "Yes"',
      "set Box: same as Other",
    ]) {
      const out = change(chained, line);
      expect(out.wrong, line).toEqual([]);
      expect(find(out.tree, "Home.Label").box.for).toBe("Home.Name");
      expect(resolve(out.tree).tree).toBe(out.tree);
    }
    const listRow = change(chained, "set Box: many");
    expect(listRow.tree).toBe(chained);
    expect(listRow.wrong.map(({ what }) => what)).toEqual([
      '`many` is left out: it doesn\'t go with Label: "Label" can\'t be for "Name". Both have to stand in the same row of a list, or in none',
    ]);

    const topMistake = read(`Home: screen
  Name: same as Box
Note: text "No", for Home.Name, only in wrong
Box: field
`);
    const topOut = change(topMistake, 'set Box: button "Go"');
    expect(topOut.tree).toBe(topMistake);
    expect(topOut.wrong.map(({ what }) => what)).toEqual([
      expect.stringContaining('it doesn\'t go with Note: "Name" is no field'),
    ]);

    const oneLabeled = read(`Home: screen
  Name: same as Box
Shop: screen
  Label: text "Name", for Name
  Name: same as Box
Box: field
`);
    expect(change(oneLabeled, 'set Box: button "Go"').wrong.map(({ what }) => what)).toEqual([
      expect.stringContaining('it doesn\'t go with Label: "Name" is no field'),
    ]);

    const twoLabeled = read(`Home: screen
  Label: text "Name", for Name
  Name: same as Box
Shop: screen
  Label: text "Name", for Name
  Name: same as Box
Box: field
`);
    expect(change(twoLabeled, 'set Box: button "Go"').wrong.map(({ what }) => what)).toEqual([
      expect.stringContaining('it doesn\'t go with Home.Label: "Name" is no field'),
    ]);

    const sameNamed = read(`Join: screen
  Mail label: text "Mail", for Mail
  Mail: same as Mail
  Mail mistake: text "No", for Mail, only in wrong
Mail: field, takes email
`);
    for (const line of ['set Mail: button "Go"', "set Mail: not field", "set Mail: many"]) {
      const out = change(sameNamed, line);
      expect(out.tree, line).toBe(sameNamed);
      expect(
        out.wrong.map(({ what }) => what),
        line,
      ).toEqual([expect.stringContaining("it doesn't go with Mail label: ")]);
      expect(resolve(out.tree).tree).toBe(out.tree);
    }
  });
  it("keeps repeated-field labels in order through random part changes", () => {
    const filled = ["field", 'choice "Pick"', "slider", "switch", 'tick "Yes"'] as const;
    const nonFilled = ['button "Go"', 'text "Hi"', ""] as const;
    const makeTree = (dice: Dice, partCount: number, screens: readonly string[]): Tree => {
      const parts = Array.from({ length: partCount }, (_, k) => {
        const name = `P${k}`;
        if (k > 0 && dice.next() < 0.45) {
          return `${name}: same as P${dice.below(k)}`;
        }
        const spec = dice.next() < 0.65 ? dice.pick(filled) : dice.pick(nonFilled);
        return spec === "" ? name : `${name}: ${spec}`;
      });
      const screenLines = screens.flatMap((screen) => {
        const lines = [
          `${screen}: screen`,
          `  F0: same as P${dice.below(partCount)}`,
          `  F1: same as P${dice.below(partCount)}`,
        ];
        if (dice.next() < 0.85) {
          lines.push('  L0: text "One", for F0');
        }
        if (dice.next() < 0.5) {
          lines.push('  M0: text "Bad", for F0, only in wrong');
        }
        if (dice.next() < 0.5) {
          lines.push('  L1: text "Two", for F1');
        }
        return lines;
      });
      const extra = dice.next() < 0.4 ? ['Top: text "Err", for Home.F0, only in wrong'] : [];
      return readText([...screenLines, ...parts, ...extra].join("\n")).tree;
    };
    const nextChange = (
      dice: Dice,
      partCount: number,
      screens: readonly string[],
    ): readonly [boolean, string | readonly Change[]] => {
      const part = `P${dice.below(partCount)}`;
      const other = `P${dice.below(partCount)}`;
      const screen = dice.pick(screens);
      const asLine = dice.next() < 0.5;
      if (dice.next() >= 0.82) {
        return [
          false,
          asLine
            ? `set ${screen}.L0: not for`
            : [{ do: "set", box: `${screen}.L0`, facts: {}, not: ["for"] }],
        ];
      }
      const options: readonly (readonly [string, readonly Change[]])[] = [
        [
          `set ${part}: button "Go"`,
          [{ do: "set", box: part, facts: { kind: "button", words: "Go" } }],
        ],
        [
          `set ${part}: not field, not choice, not slider, not switch, not tick`,
          [{ do: "set", box: part, facts: {}, not: ["kind"] }],
        ],
        [`set ${part}: same as ${other}`, [{ do: "set", box: part, facts: { same: other } }]],
        [
          `set ${part}: ${dice.pick(filled)}`,
          [
            {
              do: "set",
              box: part,
              facts: { kind: dice.pick(["field", "slider", "toggle", "tick"]) },
            },
          ],
        ],
        [
          `set ${part}: ${dice.next() < 0.5 ? "many" : "not many"}`,
          [{ do: "set", box: part, facts: { many: true } }],
        ],
      ];
      const [line, data] = dice.pick(options);
      return [true, asLine ? line : data];
    };
    const count = { refusedPart: 0, acceptedPart: 0 };
    for (let seed = 1; seed <= 200; seed++) {
      const dice = new Dice(seed);
      const partCount = 4 + dice.below(2);
      const screens = dice.next() < 0.5 ? ["Home"] : ["Home", "Shop"];
      let tree = makeTree(dice, partCount, screens);
      expect(resolve(tree).tree, `${seed}`).toBe(tree);
      for (let step = 0; step < 20; step++) {
        const [isPartChange, asked] = nextChange(dice, partCount, screens);
        const out = change(tree, asked);
        expect(resolve(out.tree).tree, `${seed}:${step}`).toBe(out.tree);
        const again = readText(writeText(out.tree));
        expect(
          again.wrong.filter((w) => !w.isHint),
          `${seed}:${step}`,
        ).toEqual([]);
        expect(isSame(again.tree, out.tree), `${seed}:${step}`).toBe(true);
        const back = [...out.did].reverse().flatMap((one) => one.back);
        const undone = back.reduce((now, one) => act(now, one)?.tree ?? now, out.tree);
        expect(isSame(undone, tree), `${seed}:${step}`).toBe(true);
        if (isPartChange && out.wrong.some((w) => w.what.includes("it doesn't go with"))) {
          count.refusedPart += 1;
        } else if (isPartChange && out.tree !== tree) {
          count.acceptedPart += 1;
        }
        tree = out.tree;
      }
    }
    expect(count.refusedPart, JSON.stringify(count)).toBeGreaterThan(100);
    expect(count.acceptedPart, JSON.stringify(count)).toBeGreaterThan(100);
  });
});
