// The fields on a board: what the editor says about them and changes, when one sees what is wrong with them, and what becomes of
// their texts when somebody copies, deletes, pastes or renames.
import { describe, expect, it } from "vitest";
import type { Change } from "#bones/act";
import { entryAt, find } from "#bones/address";
import { change } from "#bones/change";
import { TAKES } from "#bones/takes";
import { readText, writeText } from "#bones/text";
import { isMistake, type Tree } from "#bones/tree";
import { aboutBox } from "#board/about";
import { inOrder } from "#board/adjust-how";
import { changesFor, type Want } from "#board/adjust";
import { aboutField, addedBy } from "#board/adjust-field";
import { away } from "#board/away";
import { wrongSent } from "#board/check";
import { clipHere, clipOf } from "#board/clip";
import { Copy } from "#board/copy";
import { copiesOf } from "#board/copy-of";
import { MEANS } from "#board/fixture";
import { type Laid, layPage, numberOf, statesAt } from "#board/lay";
import { pasted } from "#board/paste";
import { Room } from "#board/room";
import { choose, hiddenBy, NO_STATES, seeing, type States, statesNow } from "#board/states";
import { isWrong } from "#engine/given";

const FORM = `Join: screen, 390 x 844
  Email label: text "E-mail address", for Email
  Email: field "you@example.com", takes email
  Email hint: text "Nobody else sees it", for Email
  Email mistake: text "That's no address", for Email, only in wrong
  Row: row
    Name: field "Your name", rest
    "Look": button
  Notes: field, 4 lines
  Rules: switch
  Field 2: field, takes postcode
  Guest: row, many
    Phone: field
  "Send": button
`;
function read(text: string): Tree {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
}
const TREE = read(FORM);
const laid = (tree: Tree, states: States = NO_STATES, page = "Join"): Laid =>
  layPage(tree, page, { ...MEANS, states });
/** The drawing after these changes. It can be read again, and one step back it's what it was before. */
function after(tree: Tree, changes: readonly Change[]): Tree {
  const { tree: next, wrong, did } = change(tree, changes);
  expect(wrong, JSON.stringify(changes)).toEqual([]);
  expect(read(writeText(next))).toEqual(next);
  const back = [...did].reverse().flatMap((one) => one.back);
  expect(writeText(change(next, back).tree)).toBe(writeText(tree));
  return next;
}
/** The lines that are new or gone, without the room before them. */
function news(before: Tree, now: Tree): readonly string[] {
  const linesOf = (tree: Tree): readonly string[] =>
    writeText(tree)
      .split("\n")
      .map((line) => line.trim());
  const [old, next] = [linesOf(before), linesOf(now)];
  return [
    ...old.filter((line) => !next.includes(line)).map((line) => `- ${line}`),
    ...next.filter((line) => !old.includes(line)).map((line) => `+ ${line}`),
  ];
}
const wanted = (path: string, want: Want, tree = TREE): Tree =>
  after(tree, changesFor(laid(tree), path, want));
/** The lines around a box, by its name. */
function around(tree: Tree, name: string): readonly string[] {
  const lines = writeText(tree).split("\n");
  const at = lines.findIndex((line) => line.trim().startsWith(`${name}:`));
  return lines.slice(at - 1, at + 2);
}

describe("the editor", () => {
  const field = (path: string, tree = TREE): ReturnType<typeof aboutField> =>
    aboutField(laid(tree), path);

  it("knows what somebody types there, and which texts nobody has drawn yet", () => {
    expect(field("Join.Email")).toEqual({ canTake: true, takes: "email", lacks: [] });
    expect(field("Join.Notes")).toEqual({
      ...{ canTake: true, takes: undefined, lacks: ["label", "mistake"] },
    });
    // A switch takes nothing, but it can have both texts.
    expect(field("Join.Rules")).toEqual({
      ...{ canTake: false, takes: undefined, lacks: ["label", "mistake"] },
    });
    for (const path of ["Join.Email label", "Join.Send", "Join.Row", "Join", "Join.Gone"]) {
      expect(field(path), path).toBeUndefined();
    }
  });
  it("says of a text which field it's for", () => {
    expect(aboutBox(laid(TREE), "Join.Email label")?.others).toEqual(["for Email"]);
  });
  it("drops takes search when turning a choice into a row or column, and keeps several on a search list", () => {
    const invite = read(
      `Invite: screen\n  Guests: choice "Names", takes search, several\n  Open: choice "One", row, several\n`,
    );
    const asRow = after(invite, inOrder(laid(invite, NO_STATES, "Invite"), "Invite.Guests", "row"));
    expect(find(asRow, "Invite.Guests").box).toEqual({
      name: "Guests",
      kind: "choice",
      words: "Names",
      row: true,
      several: true,
    });
    expect(inOrder(laid(invite, NO_STATES, "Invite"), "Invite.Guests", "list")).toEqual([]);
    const asList = after(invite, inOrder(laid(invite, NO_STATES, "Invite"), "Invite.Open", "list"));
    expect(find(asList, "Invite.Open").box).toEqual({
      name: "Open",
      kind: "choice",
      words: "One",
    });
  });
  it("leaves a part used again to itself, because that says what one types there", () => {
    const tree = read(`Join: screen
  Mail: same as Our mail
Our mail: field, takes email
`);
    expect(field("Join.Mail", tree)).toMatchObject({ canTake: false, takes: "email" });
    expect(changesFor(laid(tree), "Join.Mail", { do: "takes", to: "phone" })).toEqual([]);
    // But each place has a label of its own.
    expect(news(tree, wanted("Join.Mail", { do: "text", as: "label" }, tree))).toEqual([
      '+ Mail label: text "Mail", for Mail',
    ]);
  });

  it("changes what somebody types there, and takes it back", () => {
    expect(news(TREE, wanted("Join.Email", { do: "takes", to: "phone" }))).toEqual([
      '- Email: field "you@example.com", takes email',
      '+ Email: field "you@example.com", takes phone',
    ]);
    expect(news(TREE, wanted("Join.Email", { do: "takes", to: undefined }))).toEqual([
      '- Email: field "you@example.com", takes email',
      '+ Email: field "you@example.com"',
    ]);
    // Nothing changes when it's that already, and nobody can say it of a switch.
    for (const [path, to] of [
      ["Join.Email", "email"],
      ["Join.Notes", undefined],
      ["Join.Rules", "email"],
    ] as const) {
      expect(changesFor(laid(TREE), path, { do: "takes", to })).toEqual([]);
    }
    for (const to of TAKES) {
      expect(find(wanted("Join.Notes", { do: "takes", to }), "Notes").box.takes).toBe(to);
    }
  });
  it("gives a password one line, whatever stood there before", () => {
    expect(news(TREE, wanted("Join.Notes", { do: "takes", to: "password" }))).toEqual([
      "- Notes: field, 4 lines",
      "+ Notes: field, takes password",
    ]);
  });

  it("adds a label above a field, and what is wrong below it, each for that field already", () => {
    const label = changesFor(laid(TREE), "Join.Notes", { do: "text", as: "label" });
    expect(addedBy(label)).toBe("Join.Notes label");
    expect(around(after(TREE, label), "Notes label")).toEqual([
      ...[
        '    "Look": button',
        '  Notes label: text "Notes", for Notes',
        "  Notes: field, 4 lines",
      ],
    ]);
    const mistake = changesFor(laid(TREE), "Join.Rules", { do: "text", as: "mistake" });
    expect(addedBy(mistake)).toBe("Join.Rules mistake");
    expect(around(after(TREE, mistake), "Rules mistake")).toEqual([
      "  Rules: switch",
      '  Rules mistake: text "That\'s not right", for Rules, only in wrong',
      "  Field 2: field, takes postcode",
    ]);
  });
  it("puts them above and below a row, but never out of a list", () => {
    const both = (path: string): Tree =>
      wanted(path, { do: "text", as: "mistake" }, wanted(path, { do: "text", as: "label" }));
    expect(writeText(both("Join.Row.Name"))).toContain(`
  Name label: text "Name", for Name
  Row: row
    Name: field "Your name", rest
    "Look": button
  Name mistake: text "That's not right", for Name, only in wrong
`);
    expect(writeText(both("Join.Guest.Phone"))).toContain(`
  Guest: row, many
    Phone label: text "Phone", for Phone
    Phone: field
    Phone mistake: text "That's not right", for Phone, only in wrong
`);
  });
  it("calls a field by what it takes, when its name says nothing", () => {
    expect(news(TREE, wanted("Join.Field 2", { do: "text", as: "label" }))).toEqual([
      '+ Field 2 label: text "Postcode", for Field 2',
    ]);
  });
});

describe("what is wrong with a field", () => {
  const MORE = read(`Join: screen, 390 x 844
  Email: field, takes email
  Email mistake: text "No address", for Email, only in wrong
  Phone: field
  Phone mistake: text "No number", for Phone, only in wrong
  Rules: switch
  Rules mistake: text "You have to", for Rules, only in wrong
`);
  const seen = ({ page, part }: Laid): readonly string[] =>
    page.cells.filter(({ at }) => part.isThere[at]).map(({ box }) => box.name);
  const wrongIn = ({ page, part }: Laid): readonly string[] =>
    page.cells.filter(({ at }) => isWrong(part.given[at])).map(({ box }) => box.name);

  it("is a state of that field, which one looks at like any other", () => {
    const usual = laid(MORE);
    expect(seen(usual)).toEqual(["Join", "Email", "Phone", "Rules"]);
    expect(statesAt(usual.part, numberOf(usual.page, "Join.Email"))).toMatchObject({
      ...{ is: undefined, states: ["wrong"], canBeNone: true },
    });
    expect(statesAt(usual.part, numberOf(usual.page, "Join"))).toBeUndefined();
    let states = choose(MORE, NO_STATES, "Join.Phone", "wrong");
    expect(seen(laid(MORE, states))).toEqual(["Join", "Email", "Phone", "Phone mistake", "Rules"]);
    expect(wrongIn(laid(MORE, states))).toEqual(["Phone"]);
    // The others are wrong or not by themselves.
    states = choose(MORE, states, "Join.Rules", "wrong");
    expect(wrongIn(laid(MORE, states))).toEqual(["Phone", "Rules"]);
    states = choose(MORE, states, "Join.Phone", undefined);
    expect(wrongIn(laid(MORE, states))).toEqual(["Rules"]);
    expect(seen(laid(MORE, states))).toEqual(["Join", "Email", "Phone", "Rules", "Rules mistake"]);
  });
  it("comes into sight for whoever selects its text", () => {
    const states = seeing(MORE, NO_STATES, "Join.Email mistake");
    expect([...states]).toEqual([["Join.Email", { is: "wrong" }]]);
    expect(statesNow(MORE, states, "Join.Email")).toEqual(["wrong"]);
    expect(seen(laid(MORE, states))).toContain("Email mistake");
    // Whoever sees it already goes on looking at the same.
    expect(seeing(MORE, states, "Join.Email mistake")).toBe(states);
    expect(hiddenBy(MORE, NO_STATES, "Join.Email mistake")).toEqual({
      ...{ path: "Join.Email", to: "wrong" },
    });
  });
  it("also waits for the state of the box around it, when it says one", () => {
    const tree = read(`Join: screen, 390 x 844
  Name: field
  Always: text "Hello"
  Name mistake: text "No", for Name, only in tried, only in wrong
`);
    const wrong = choose(tree, NO_STATES, "Join.Name", "wrong");
    expect(seen(laid(tree, wrong))).not.toContain("Name mistake");
    const states = seeing(tree, NO_STATES, "Join.Name mistake");
    expect(new Map(states)).toEqual(
      new Map([
        ["Join.Name", { is: "wrong" }],
        ["Join", { is: "tried" }],
      ]),
    );
    expect(seen(laid(tree, states))).toContain("Name mistake");
  });
  it("is said beside each place where a part is used again, and not in the part", () => {
    const tree = read(`Join: screen, 390 x 844
  Mail: same as Our mail
  Mail mistake: text "No", for Mail, only in wrong
  Other: same as Our mail
Our mail: field, takes email
`);
    const states = choose(tree, NO_STATES, "Join.Mail", "wrong");
    expect(wrongIn(laid(tree, states))).toEqual(["Mail"]);
    expect(seen(laid(tree, states))).toContain("Mail mistake");
  });
});

describe("the texts of a field", () => {
  const goneOf = (path: string, tree = TREE): readonly string[] =>
    news(tree, after(tree, away(tree, path).changes));

  it("are plain texts once their field is deleted, but nothing is wrong any more", () => {
    expect(goneOf("Join.Email")).toEqual([
      '- Email label: text "E-mail address", for Email',
      '- Email: field "you@example.com", takes email',
      '- Email hint: text "Nobody else sees it", for Email',
      `- Email mistake: text "That's no address", for Email, only in wrong`,
      '+ Email label: text "E-mail address"',
      '+ Email hint: text "Nobody else sees it"',
    ]);
    // A field needs none of them.
    expect(goneOf("Join.Email label")).toEqual(['- Email label: text "E-mail address", for Email']);
  });
  it("stay at their field on a page that has borrowed all of it, once the first page is gone", () => {
    const form = (from: string): string =>
      ["Mail label", "Mail", "Mail mistake"]
        .map((name) => `  ${name}: same as ${from}.${name}\n`)
        .join("");
    const desk = `Desk: screen
  Bar: row
    Mail label: text "Mail", for Mail
    Mail: field, takes email
    Mail mistake: text "No", for Mail, only in wrong
`;
    const tree = read(`${desk}Phone: screen\n${form("Desk.Bar")}Watch: screen\n${form("Phone")}`);
    // The clipboard does only that, too.
    const next = after(tree, away(tree, "Desk").changes);
    expect(writeText(next)).toBe(`Phone: screen
  Mail label: text "Mail", for Mail
  Mail: field, takes email
  Mail mistake: text "No", for Mail, only in wrong

Watch: screen
${form("Phone")}`);
  });
  it("are for the copy when both are copied, and for nobody when only the text is", () => {
    const copied = (...paths: readonly string[]): readonly string[] =>
      news(TREE, after(TREE, copiesOf(TREE, paths).changes));
    expect(copied("Join.Email label", "Join.Email", "Join.Email mistake")).toEqual([
      '+ Email label 2: text "E-mail address", for Email 2',
      '+ Email 2: field "you@example.com", takes email',
      `+ Email mistake 2: text "That's no address", for Email 2, only in wrong`,
    ]);
    // Or one would hear the name of that field twice.
    expect(copied("Join.Email label")).toEqual(['+ Email label 2: text "E-mail address"']);
    expect(copied("Join.Email mistake")).toEqual([`+ Email mistake 2: text "That's no address"`]);
    expect(copied("Join.Email")).toEqual(['+ Email 2: field "you@example.com", takes email']);
  });
  it("follow a field that is renamed or goes elsewhere", () => {
    const tree = after(TREE, [
      { do: "rename", box: "Join.Email", name: "Address" },
      { do: "move", box: "Join.Address", into: "Join.Row", place: "last" },
    ]);
    for (const name of ["Email label", "Email hint", "Email mistake"]) {
      expect(find(tree, name).box.for, name).toBe("Join.Row.Address");
    }
    expect(isMistake(find(tree, "Email mistake").box)).toBe(true);
  });
});

describe("the clipboard", () => {
  const paste = (text: string, tree: Tree, into?: string): Tree => {
    const target = { at: [-9000, -9000] as const, ...(into && { picked: into }) };
    const sizeOf = () => ({ wide: 390, high: 844 });
    const lies = { tree, places: new Map(), notes: [], sizeOf };
    let count = 0;
    const { changes = [], says } = pasted(
      lies,
      text,
      { ...target, ...(into && { into }) } as Parameters<typeof pasted>[2],
      () => `note ${(count += 1)}`,
    ) as { changes?: readonly Change[]; says?: string };
    expect(says).toBeUndefined();
    return after(tree, changes);
  };
  it("takes a whole form elsewhere, and each text finds its field there", () => {
    const text = clipOf(TREE, "Join");
    const next = paste(text, read("Home: screen, 390 x 844\n"));
    expect(entryAt(next, "Join.Email label")?.box.for).toBe("Join.Email");
    expect(entryAt(next, "Join.Email mistake")?.box).toMatchObject({
      ...{ for: "Join.Email", onlyIn: "wrong" },
    });
  });
  it("lets a page that is pasted twice speak of its own field", () => {
    const next = paste(clipHere(TREE, "Join"), TREE);
    expect(entryAt(next, "Join 2.Email label")?.box.for).toBe("Join 2.Email");
    expect(entryAt(next, "Join.Email label")?.box.for).toBe("Join.Email");
  });
  it("lets a text that comes alone be about a field that is on the board", () => {
    // In the text itself, there is no such field. And until it has one, nobody knows whether anything can be wrong with that.
    const next = paste('Too long: text "Too long", for Notes, only in wrong\n', TREE, "Join");
    expect(entryAt(next, "Join.Too long")?.box).toMatchObject({
      ...{ for: "Join.Notes", onlyIn: "wrong" },
    });
  });
});

describe("a server", () => {
  const sent = (facts: object): unknown => ({
    ...{ id: "a1", page: "a", at: 0 },
    changes: [{ do: "set", box: "Join.Email", facts }],
  });
  it("takes each of our words for what a field takes, and no other one", () => {
    for (const takes of TAKES) {
      expect(wrongSent(sent({ takes })), takes).toBeUndefined();
    }
    for (const takes of ["fax", "tel", "", 5, null, true, ["email"], "toString"]) {
      expect(wrongSent(sent({ takes })), JSON.stringify(takes)).toBeDefined();
    }
  });
  it("takes an address for the field of a text, and nothing else", () => {
    expect(wrongSent(sent({ for: "Join.Email" }))).toBeUndefined();
    for (const field of ["", "Join..Email", 5, null, {}, ["Join.Email"], "a\nb"]) {
      expect(wrongSent(sent({ for: field })), JSON.stringify(field)).toBeDefined();
    }
  });
  it("counts the address of a field among the letters of a board", () => {
    const room = new Room({ n: 0, text: "Home: screen\n", beside: {} }, () => 0);
    const send = (id: string, changes: readonly Change[]) =>
      room.take({ id, page: "a", at: room.n, changes }, { id: "ada", name: "Ada" });
    const names = Array.from({ length: 10 }, (_, k) => `${k}${"n".repeat(119)}`);
    const deep = names.reduceRight<{ name: string }>((kid, name) => ({ name, inside: [kid] }), {
      name: "Email",
      kind: "field",
    } as { name: string });
    expect(send("a1", [{ do: "add", into: "Home", box: deep }]).wrong).toEqual([]);
    const field = ["Home", ...names, "Email"].join(".");
    const label = (_: unknown, k: number) =>
      ({ name: `L ${k}`, kind: "text", for: field }) as const;
    // Each of these has more than a thousand letters in it, and a board has room for 500,000.
    const all = Array.from({ length: 450 }, label);
    const add = (some: typeof all, name: string): Change => ({
      ...{ do: "add", into: "Home", box: { name, inside: some } },
    });
    const { wrong } = send("a2", [add(all, "Many")]);
    expect(wrong).toEqual([expect.stringContaining("500,000 letters")]);
    expect(send("a3", [add(all.slice(0, 300), "Some")]).wrong).toEqual([]);
  });
});

describe("two people at once", () => {
  const begin = { n: 0, text: FORM, beside: {} };
  /** Both send what they have before they hear of each other. What stands there after that is the same for both. */
  function meet(
    mine: readonly Change[],
    theirs: readonly Change[],
    first: "mine" | "theirs",
  ): Tree {
    const room = new Room(begin, () => 0);
    const [one, other] = [new Copy("one", room.start()), new Copy("other", room.start())];
    one.make(mine);
    other.make(theirs);
    const all = (first === "mine" ? [one, other] : [other, one]).map(
      (page) => [page, page.next()] as const,
    );
    for (const [page, stroke] of all) {
      const done = stroke && room.take(stroke, { id: "x", name: "X" });
      if (done?.stroke) {
        [one, other].forEach((copy) => copy.hear(done.stroke as never));
      } else if (stroke && done) {
        page.ack(stroke.id, { wrong: done.wrong });
      }
    }
    const texts = [room.tree, one.shown, other.shown].map(writeText);
    expect(new Set(texts).size).toBe(1);
    expect(readText(texts[0] ?? "").wrong).toEqual([]);
    return room.tree;
  }
  it("let a label follow a field that somebody else renames in the same moment", () => {
    const label = changesFor(laid(TREE), "Join.Notes", { do: "text", as: "label" });
    for (const first of ["mine", "theirs"] as const) {
      const tree = meet(label, [{ do: "rename", box: "Join.Notes", name: "Remarks" }], first);
      expect(find(tree, "Notes label").box.for, first).toBe("Join.Remarks");
    }
  });
  it("never leave a mistake behind without the field that somebody else deletes in the same moment", () => {
    const mistake = changesFor(laid(TREE), "Join.Notes", { do: "text", as: "mistake" });
    const gone = away(TREE, "Join.Notes").changes;
    // Whoever comes second hears that it can't be done, as with a menu at a button.
    for (const [first, isThere] of [
      ["mine", true],
      ["theirs", false],
    ] as const) {
      const tree = meet(mistake, gone, first);
      const all = ["Join.Notes", "Join.Notes mistake"].map((path) => entryAt(tree, path));
      expect(
        all.map((one) => one !== undefined),
        first,
      ).toEqual([isThere, isThere]);
    }
  });
});
