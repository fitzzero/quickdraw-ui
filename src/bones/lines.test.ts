import { expect, it } from "vitest";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import { equal } from "#bones/tree";

const { tree: chat } = readText(`Chat: screen, 1280 x 800, row
  Main: rest
    Bar: 64 high, row
      Path: link, rest
      "GitHub": link
    Messages: rest, scrolls
      Hint: text "No messages yet.", middle, only in empty
    Send: button, 64 wide
  Details: 300 wide
    Title: title
    Members: rest, scrolls
      Member: 40 high, row, many
        Name: text, rest
    Dragon: 3D model, in front of Title, behind Members
  Confirm: 444 wide, over Chat, middle
    Question: title
    Buttons: row
      "Cancel": button

Cancel -> Confirm: closes
`);
/** What an answer says to somebody who has sent some lines. */
function answerTo(lines: string): readonly string[] {
  const { did, wrong } = change(chat, lines);
  return [
    ...did.map(({ says }) => says),
    ...wrong.map(({ line, what }) => `line ${line}: ${what}`),
  ];
}

it.each([
  ["add Main.Foot: row, 56 high, first", "new Foot: 56 high, row, in Main, first"],
  ["add Phone: screen, 390 x 844", "new Phone: screen, 390 x 844"],
  ["add Cache: service", "new Cache: service, at the top level"],
  ["set Send: 120 wide, not button", "Send: 120 wide (was 64 wide), no longer button"],
  ['set Hint: "Nothing here"', 'Hint: text "Nothing here" (was text "No messages yet."), middle'],
  ["move Send: before Bar", "Send is now in Main, first"],
  ["move Path: into Members, last", "Path is now in Members, after Member, no longer rest"],
  ["rename Members: People", "Members is now called People"],
  ["remove Details", "Details is gone, with 5 boxes in it"],
  ["add Send -> Hint: hides", "new arrow Send -> Hint: hides"],
  ["remove Cancel -> Confirm", "the arrow Cancel -> Confirm is gone"],
])("does %s", (line, says) => {
  expect(answerTo(line)).toEqual([says.replace(", middle", "")]);
});

// Models wrote all of these by themselves, on a board or in the glance test.
it.each<[what: string, line: string, ...says: readonly string[]]>([
  [
    "a neighbor in place of an address",
    'add Print: button "Print", after Question',
    'new "Print": button, in Confirm, after Question',
  ],
  [
    "a neighbor further in than the address",
    "add Chat.Print: button, before Question",
    "new Print: button, in Confirm, first",
  ],
  [
    "a box further in than the address",
    "add Chat.Tip: text, into Members, first",
    "new Tip: text, in Members, first",
  ],
  [
    "the box behind the neighbor",
    'add Print: button "Print", after Question, into Confirm',
    'new "Print": button, in Confirm, after Question',
  ],
  [
    "a box called box",
    "add Details.People: box, after Title",
    "new People, in Details, after Title",
  ],
  ["a comma in place of the colon", "add Details.Foot, last", "new Foot, in Details, after Dragon"],
  ["quotes in an address", 'set Chat.Main.Bar."GitHub": 90 wide', "GitHub: 90 wide"],
  [
    "a new name in quotes, as in a text",
    'add Bar."New": button, after "GitHub"',
    'new "New": button, in Bar, after GitHub',
  ],
  [
    "the kind without its words",
    "set Hint: row, not text",
    'Hint: row, no longer text "No messages yet."',
  ],
  [
    "a list with numbers",
    "```\n1. rename Bar: Top\n2) `remove Send`\n- set Path: 90 wide\n```",
    "Bar is now called Top",
    "Send is gone",
    "Path: 90 wide, no longer rest",
  ],
  [
    "a word that nobody knows",
    'add Main.Save: button "Save: all, now", red, 40 high',
    'new Save: button "Save: all, now", 40 high, in Main',
    "line 1: I don't know `red`, so it's left out",
  ],
  [
    "a kind that nobody knows",
    "add Details.Pair: group, after Title",
    "new Pair, in Details, after Title",
    "line 1: I don't know `group`, so it's left out",
  ],
  [
    "the remark from the page",
    "rename Send: Sable, everything that points to it follows",
    "Send is now called Sable",
    "line 1: I don't know `everything that points to it follows`, so it's left out",
  ],
  [
    "two states",
    "set Send: only in refused, late",
    "Send: only in refused",
    "line 1: I don't know `late`, so it's left out",
  ],
])("understands %s", (_, line, ...says) => {
  expect(answerTo(line)).toEqual(says);
});

it("changes only what a line names, also among several places beside other boxes", () => {
  expect(answerTo("set Dragon: 40 behind Send")).toEqual([
    "Dragon: in front of Title, 40 behind Send (was in front of Title, behind Members)",
  ]);
  expect(answerTo("set Dragon: not behind Members, left of Send")).toEqual([
    "Dragon: in front of Title, left of Send (was in front of Title, behind Members)",
  ]);
});

it.each<[line: string, ...says: readonly string[]]>([
  ["set Lst: rest", 'line 1: no box is called "Lst"'],
  ["set Memb: 40 high", 'line 1: no box is called "Memb"'],
  ["set Membr: 40 high", 'line 1: no box is called "Membr", did you mean "Member"?'],
  ["set Bar.Send: 9 high", 'line 1: no box is called "Bar.Send", did you mean "Send"?'],
  [
    "add Details.Tip: text, after Sned",
    "new Tip: text, in Details, after Dragon",
    'line 1: `after Sned` is left out: no box in Details is called "Sned"',
  ],
  // Without an address, nobody can say where it should go.
  ["add Tip: text, after Sen", 'line 1: no box is called "Sen", did you mean "Send"?'],
  ["set Send: red", "line 1: I don't know `red`, so it's left out"],
  ["set Send: not text", "line 1: `not text` is left out: Send isn't that"],
  [
    "set Send: 80 wide, after Bar",
    "Send: 80 wide (was 64 wide)",
    "line 1: `after Bar` is left out: it says where a box goes, and that's what move is for",
  ],
  [
    "set Hint: over Sen, 40 high",
    "Hint: 40 high",
    'line 1: `over Sen` is left out: no box is called "Sen", did you mean "Send"?',
  ],
  [
    "add Main.Log: 90 high, rest, scrolls",
    "new Log: 90 high, scrolls, in Main",
    `line 1: \`rest\` is left out: "Log" can't take the rest and be 90 high`,
  ],
  [
    "add Main.Tip: over Details, over Send",
    "new Tip: over Details, in Main",
    "line 1: `over Send` is left out: it contradicts what this line says before",
  ],
  [
    "move Send: into Bar, 40 high",
    "Send is now in Bar, after GitHub",
    "line 1: `40 high` is left out: that's what set is for",
  ],
  [
    "move Send: up",
    "line 1: I don't know `up`, so it's left out",
    "line 1: this says too little. It should look like `move Save: into Toolbar, first`",
  ],
  [
    "move Send: first, after Bar",
    "Send is now in Main, first",
    "line 1: `after Bar` is left out: the line says another place too",
  ],
  [
    "add Details.Print: button, into Confirm",
    "new Print: button, in Details",
    "line 1: `into Confirm` is left out: the address says another place",
  ],
  ["remove Send, Path", "Send is gone", "line 1: `Path` is left out: one line removes one box"],
  ["rename Send", "line 1: this says too little. It should look like `rename Save: Keep`"],
  ["rename Send -> Go", "line 1: this says too little. It should look like `rename Save: Keep`"],
  ["add", "line 1: this says too little. It should look like `add Toolbar.Save: button`"],
  ["add Details.Title: text", 'line 1: "Title" is already there, give one of them another name'],
  [
    'add Bar."Next.js": text',
    "line 1: a name can't hold . : , / quotes or ->, so give these words a name of their own: Next.js",
  ],
  ["add Send -> Nowhere", 'line 1: no box is called "Nowhere"'],
  [
    "set Cancel -> Confirm: ends at Details",
    "line 1: an arrow can only be added or removed. Add it again to change its words. To lead it elsewhere, remove it and add another one",
  ],
  [
    "swap Bar, Send",
    "line 1: I don't know `swap`. A change starts with add, set, move, rename or remove",
  ],
])("answers %s", (line, ...says) => {
  expect(answerTo(line)).toEqual(says);
});

it("only guesses a name when there is one that's nearest", () => {
  const { tree } = readText("Safe\nSave\nCard");
  const whats = change(tree, "remove Sane\nremove Cart").wrong.map(({ what }) => what);
  expect(whats).toEqual([
    'no box is called "Sane"',
    'no box is called "Cart", did you mean "Card"?',
  ]);
});

it("goes on after a line that can't be done, and every mistake has its line", () => {
  const answer = change(
    chat,
    `Here is what I changed:

add Details.People: box, after Title
move Members: into Peple, first
move Members: into People, first
set Details.Members: 90 high`,
  );
  expect(answer.did.map(({ says }) => says)).toEqual([
    "new People, in Details, after Title",
    "Members is now in People, first",
    "Members: 90 high, no longer rest",
  ]);
  expect(answer.wrong).toEqual([
    {
      line: 1,
      what: "I don't know `Here`. A change starts with add, set, move, rename or remove",
    },
    { line: 4, what: 'no box is called "Peple", did you mean "People"?' },
  ]);
});

it("moves a box out to the top level", () => {
  const { tree } = change(chat, "move Confirm: to the top level");
  expect(tree.boxes.map(({ name }) => name)).toEqual(["Chat", "Confirm"]);
  // A neighbor up there says it as well.
  expect(change(chat, "move Confirm: after Chat").tree).toEqual(tree);
  // Unless a box is really called that.
  const named = change(chat, "add top level: screen\nmove Question: into top level");
  expect(named.did[1]?.says).toBe("Question is now in top level, first");
});

it("does the same with a short address as with the whole one", () => {
  const short = change(chat, "set Name: 40 wide\nmove Send: after Name\nadd Cancel -> Name");
  const whole = change(
    chat,
    `set Chat.Details.Members.Member.Name: 40 wide
move Chat.Main.Send: into Chat.Details.Members.Member, after Chat.Details.Members.Member.Name
add Chat.Confirm.Buttons.Cancel -> Chat.Details.Members.Member.Name`,
  );
  expect(short.wrong).toEqual([]);
  expect(equal(short.tree, whole.tree)).toBe(true);
  expect(writeText(short.tree)).toContain("        Send: button, 64 wide\n");
});
