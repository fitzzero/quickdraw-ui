import { describe, expect, it } from "vitest";
import { Dice } from "#board/robot";
import { entries, equal, KINDS, PLACES, SIDES, type Arrow, type Box, type Tree } from "#bones/tree";
import { change } from "#bones/lines";
import { NEEDS_WORDS, ONLY_FIELD, ONLY_SPOKEN, resolve } from "#bones/resolve";
import { readText, type WrongLine, writeText } from "#bones/text";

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
  ["add Phone: screen, after Chat", "new Phone: screen, at the top level, after Chat"],
  ["add Cache: service", "new Cache: service, at the top level"],
  ["set Send: 120 wide, not button", "Send: 120 wide (was 64 wide), no longer button"],
  ['set Hint: "Nothing here"', 'Hint: text "Nothing here" (was text "No messages yet.")'],
  ["move Send: before Bar", "Send is now in Main, first"],
  ["move Path: into Members, last", "Path is now in Members, after Member, no longer rest"],
  ["rename Members: People", "Members is now called People"],
  ["remove Details", "Details is gone, with 5 boxes in it"],
  ["remove Buttons", "Buttons is gone, with 1 box in it and 1 arrow"],
  ["add Send -> Hint: hides", "new arrow Send -> Hint: hides"],
  ["remove Cancel -> Confirm", "the arrow Cancel -> Confirm is gone"],
])("does %s", (line, says) => {
  expect(answerTo(line)).toEqual([says]);
});

it("makes a plain column of a table, as it does of a row", () => {
  const { tree } = readText("Home: screen\n  Runs: table\n    Run: row\n      Name: text");
  const { tree: next, did, wrong } = change(tree, "set Runs: column\nset Run: column");
  expect(wrong).toEqual([]);
  expect(did.map(({ says }) => says)).toEqual(["Runs: no longer table", "Run: no longer row"]);
  expect(writeText(next)).toBe("Home: screen\n  Runs\n    Run\n      Name: text\n");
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
    "set Send: only in empty, refused, late",
    "Send: only in empty",
    "line 1: `refused` is left out: it looks like another state, and a box is there in one state only",
    "line 1: `late` is left out: it looks like another state, and a box is there in one state only",
  ],
  [
    "a word with a slip in it behind a state",
    "set Send: only in empty, buton, 80 wide, red",
    "Send: 80 wide (was 64 wide), only in empty",
    "line 1: I don't know `buton`, so it's left out. Did you mean `button`?",
    "line 1: I don't know `red`, so it's left out",
  ],
  [
    "a fact without its value",
    "set Dragon: not behind, turned 30 left\nset Dragon: not turned, not in front of\nset Send: not wide, not high",
    "Dragon: in front of Title (was in front of Title, behind Members), turned 30 left",
    "Dragon: no longer in front of Title, turned 30 left",
    "Send: no longer 64 wide",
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

it("lets a box scroll from its end, or from its beginning again, or not at all", () => {
  const says = (line: string, before = "scrolls from the end"): string | undefined => {
    const { did, wrong } = change(readText(`Log: ${before}`).tree, line);
    return did[0]?.says ?? wrong[0]?.what;
  };
  expect(says("set Log: scrolls from the end", "scrolls")).toBe(
    "Log: scrolls from the end (was scrolls)",
  );
  expect(says("set Log: scrolls")).toBe("Log: scrolls (was scrolls from the end)");
  expect(says("set Log: not scrolls from the end")).toBe("Log: scrolls (was scrolls from the end)");
  expect(says("set Log: not scrolls")).toBe("Log: no longer scrolls from the end");
  expect(says("set Log: not scrolls from the end", "scrolls")).toBe(
    "`not scrolls from the end` is left out: Log isn't that",
  );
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
  ['set Hint: not text "Bye"', 'line 1: `not text "Bye"` is left out: Hint isn\'t that'],
  // What isn't there needn't be taken away.
  ["set Send: not many", "Send stays as it is"],
  ["set Dragon: not behind Title", "Dragon stays as it is"],
  // Each piece that can be done is done.
  [
    "set Messages: 90 high, rest, row",
    "Messages: 90 high, row, no longer rest",
    'line 1: `rest` is left out: "Messages" can\'t take the rest and be 90 high',
  ],
  [
    "set GitHub: rest, 30 high\nset Bar: not row, 90 wide",
    "GitHub: 30 high, rest",
    "line 2: it doesn't go with GitHub: \"GitHub\" can't take the rest and be 30 high",
  ],
  [
    "set Send: 80 wide, after Bar",
    "Send: 80 wide (was 64 wide)",
    "line 1: `after Bar` is left out: that's what move is for",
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
  // A side is one slot, as every other fact is. In the next line, the same side is another place.
  [
    "set Send: right of Bar, 40 right of Hint, below Bar, right of Bar\nset Send: 9 right of Hint",
    "Send: right of Bar, below Bar",
    "Send: below Bar, 9 right of Hint (was right of Bar, below Bar)",
    "line 1: `40 right of Hint` is left out: it contradicts what this line says before",
  ],
  // It was meant as a "set". And a second box with this name would get the next line.
  [
    "add Send: not 64 wide, last",
    "line 1: Chat.Main.Send is there already. To change it, write `set Send: not 64 wide`",
  ],
  [
    'add Main."Send": 9 high, not button\n  Icon: picture',
    "line 1: Chat.Main.Send is there already. To change it, write `set Send: 9 high, not button`. So the line below it isn't done either",
  ],
  [
    "add Details.Send: not many, row",
    "new Send: row, in Details",
    "line 1: `not many` is left out: a new box has nothing to take away",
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
    "move Send: into Bar, into Details",
    "Send is now in Bar, after GitHub",
    "line 1: `into Details` is left out: the line says another place too",
  ],
  [
    "add Details.Print: button, into Confirm",
    "new Print: button, in Details",
    "line 1: `into Confirm` is left out: the address says another place",
  ],
  ["remove Send, Path", "Send is gone", "line 1: `Path` is left out: one line removes one box"],
  ["set Send", "line 1: this says too little. It should look like `set Save: 120 wide, not many`"],
  ["remove", "line 1: this says too little. It should look like `remove Save`"],
  [
    "move Send -> Bar",
    "line 1: this says too little. It should look like `move Save: into Toolbar, first`",
  ],
  ["rename Send", "line 1: this says too little. It should look like `rename Save: Keep`"],
  ["rename Send -> Go", "line 1: this says too little. It should look like `rename Save: Keep`"],
  ["add", "line 1: this says too little. It should look like `add Toolbar.Save: button`"],
  ["add Details.Title: text", 'line 1: "Title" is already there, give one of them another name'],
  [
    'add Bar."Next.js": text',
    'line 1: words with . : , / or quotes need a name of their own, like Hint: text "Next.js"',
  ],
  [
    'add Details."Mon–Fri 9:00–18:00": text',
    'line 1: words with . : , / or quotes need a name of their own, like Hint: text "Mon–Fri 9:00–18:00"',
  ],
  [
    '"Mon–Fri 9:00–18:00": text',
    'line 1: words with . : , / or quotes need a name of their own, like add Hint: text "Mon–Fri 9:00–18:00"',
  ],
  [
    '"Mon-Fri 9:00-18:00": text',
    'line 1: words with . : , / or quotes need a name of their own, like add Hint: text "Mon-Fri 9:00-18:00"',
  ],
  [
    'add Details."Mon-Fri 9:00-18:00"',
    'line 1: words with . : , / or quotes need a name of their own, like Hint: text "Mon-Fri 9:00-18:00"',
  ],
  ["Send -> Confirm: opens it", "new arrow Send -> Confirm: opens it"],
  ["Send → Confirm: opens it", "new arrow Send -> Confirm: opens it"],
  ["Send ⟶ Confirm: opens it", "new arrow Send -> Confirm: opens it"],
  ["Send => Confirm: opens it", "new arrow Send -> Confirm: opens it"],
  ["arrow Send -> Confirm: opens it", "new arrow Send -> Confirm: opens it"],
  ["connect Send -> Confirm: opens it", "new arrow Send -> Confirm: opens it"],
  ["connect Send → Confirm: opens it", "new arrow Send -> Confirm: opens it"],
  ["connect Send => Confirm: opens it", "new arrow Send -> Confirm: opens it"],
  ["add arrow Send -> Confirm: opens it", "new arrow Send -> Confirm: opens it"],
  ["remove arrow Cancel -> Confirm", "the arrow Cancel -> Confirm is gone"],
  ["remove arrow: Cancel → Confirm", "the arrow Cancel -> Confirm is gone"],
  ["delete arrow Cancel => Confirm", "the arrow Cancel -> Confirm is gone"],
  ["disconnect Cancel -> Confirm", "the arrow Cancel -> Confirm is gone"],
  ["delete Cancel → Confirm", "the arrow Cancel -> Confirm is gone"],
  ["add Send -> Nowhere", 'line 1: no box is called "Nowhere"'],
  [
    "set Cancel -> Confirm: ends at Details",
    "line 1: an arrow can only be added or removed. Add it again to change its words",
  ],
  ["swap Bar, Send", "Send is now in Main, first", "Bar is now in Main, after Messages"],
  ["swap Path and GitHub", "GitHub is now in Bar, first"],
  [
    "swap Send and Title",
    "line 1: Send and Title aren't in the same box. Use move to put them into each other's place",
  ],
  ["delete Details", "Details is gone, with 5 boxes in it"],
  ["create Main.Foot: row, height 56, first", "new Foot: 56 high, row, in Main, first"],
  ["change Send: width 120, 64 px tall", "Send: 120 wide (was 64 wide), 64 high"],
  ["change Send: not width", "Send: no longer 64 wide"],
  ["change Hint: “Three”", 'Hint: text "Three" (was text "No messages yet.")'],
  ["change Hint: „Three“", 'Hint: text "Three" (was text "No messages yet.")'],
  ["change Hint: ‘Three’", 'Hint: text "Three" (was text "No messages yet.")'],
  [
    "change Hint: ‘Don’t worry, say “hi”’",
    'Hint: text "Don’t worry, say “hi”" (was text "No messages yet.")',
  ],
  ["move Send before Bar", "Send is now in Main, first"],
  ["move Chat.Main.Send before Bar", "Send is now in Main, first"],
  ["move Path into Members, last", "Path is now in Members, after Member, no longer rest"],
  [
    "move Confirm to the top level",
    "Confirm is now at the top level, after Chat. Its old place shows it with: add Chat.Confirm: same as Confirm",
  ],
  [
    "move Send to the top level",
    "Send is now at the top level, after Chat. Its old place shows it with: add Chat.Main.Send: same as Send, after Messages",
  ],
])("answers %s", (line, ...says) => {
  expect(answerTo(line)).toEqual(says);
});

it("puts what is indented below an add inside the new box, as one change", () => {
  const answer = change(
    chat,
    `add Details.Totals: row, 64px high, after Title
  Sum: text "Sum", rest
  Amount: column
    Number: text "$12", at the right
    Tip: over Sum, below Number
  "Pay": button
set Send: 90 wide`,
  );
  expect(answer.wrong).toEqual([]);
  expect(answer.did.map(({ says }) => says)).toEqual([
    "new Totals: 64 high, row, with 5 boxes in it, in Details, after Title",
    "Send: 90 wide (was 64 wide)",
  ]);
  expect(writeText(answer.tree)).toContain(`    Title: title
    Totals: 64 high, row
      "Sum": text, rest
      Amount
        Number: text "$12", right
        Tip: over Sum, below Number
      "Pay": button
`);
  // One way back, for all of it.
  expect(answer.did[0]?.back).toEqual([{ do: "remove", box: "Chat.Details.Totals" }]);
});

it("finds what a block points to in the block first, also further down, and then outside", () => {
  const { tree, wrong } = change(
    chat,
    `add Main.Foot: row
  Tip: over Send, right of Title, below Confirm
  Send: button "Send it"
  Copy: same as Members
  Lost: over Nowhere
  Two
    Hint: below Save
    Save
  Three: red
    Save`,
  );
  const [, foot = ""] = writeText(tree).split("    Foot: row\n");
  expect(foot).toMatch(/^      Tip: over Foot.Send, right of Title, below Confirm\n/);
  expect(foot).toMatch(/\n      Copy: same as Chat.Members\n/);
  const saves = "Chat.Main.Foot.Two.Save, Chat.Main.Foot.Three.Save";
  expect(wrong).toEqual([
    { line: 5, what: '`over Nowhere` is left out: no box is called "Nowhere"' },
    { line: 7, what: `\`below Save\` is left out: "Save" fits 2 boxes: ${saves}` },
    { line: 9, what: "I don't know `red`, so it's left out" },
  ]);
});

it("knows in a block what is a box, an arrow or a change of its own", () => {
  const answer = change(
    chat,
    `- add Details.Foot: row
  - Add item: button "Add item"
  - Remove: button
  - add Undo: button
  - Undo -> Confirm: opens
  - add Remove -> Confirm: opens
  - remove Cancel -> Confirm
  - set Send: 90 wide
  - add Details.Foot.More: row
    - Icon: picture
- remove Hint`,
  );
  expect(answer.wrong).toEqual([]);
  expect(answer.did.map(({ says }) => says)).toEqual([
    "new Foot: row, with 3 boxes in it, in Details",
    "new arrow Undo -> Confirm: opens",
    "new arrow Remove -> Confirm: opens",
    "the arrow Cancel -> Confirm is gone",
    "Send: 90 wide (was 64 wide)",
    "new More: row, with 1 box in it, in Foot",
    "Hint is gone",
  ]);
});

it("only takes lines below an add for what is inside", () => {
  const what = "I don't know `Icon:`. A change starts with add, set, move, rename or remove";
  expect(
    answerTo("set Send: 90 wide\n  Icon: picture\nadd Send -> Hint: hides\n  Icon: text"),
  ).toEqual([
    "Send: 90 wide (was 64 wide)",
    "new arrow Send -> Hint: hides",
    `line 2: ${what}`,
    `line 4: ${what}`,
  ]);
});

it("names every line of a block that isn't there", () => {
  const { did, wrong } = change(
    chat,
    `add Details.Foot: row
  Save: button, red
  save: text
    Icon: picture
  Next.js: rest
add Detials.Foot: row
  Save: button
  Undo: button
add Main.Send: row
  Icon: picture`,
  );
  expect(did.map(({ says }) => says)).toEqual(["new Foot: row, with 1 box in it, in Details"]);
  expect(wrong.map(({ line, what }) => `line ${line}: ${what}`)).toEqual([
    "line 2: I don't know `red`, so it's left out",
    'line 3: "Save" is already there, give one of them another name. So the box in it can\'t stay either',
    "line 5: a name can't hold . : , / quotes or ->: Next.js",
    'line 6: no box is called "Detials", did you mean "Details"? So the 2 lines below it aren\'t done either',
    'line 9: "Send" is already there, give one of them another name. So the line below it isn\'t done either',
  ]);
});

it.each([
  ['add "Chat.Details.Tip": text "Hi"', 'new Tip: text "Hi", in Details'],
  ['set "Chat.Main.Send": 90px wide', "Send: 90 wide (was 64 wide)"],
  ["add Chat > Details > Tip: text, after Title", "new Tip: text, in Details, after Title"],
  ["move Main > Send: into Details, first", "Send is now in Details, first"],
  ["add Chat > Send -> Confirm: opens", "new arrow Send -> Confirm: opens"],
  ["set Send: at bottom, 40 px high", "Send: 40 high, bottom"],
  ["add Details . Foot: row", "new Foot: row, in Details"],
  // Words and names can have such marks in them.
  ['add Details."Home > Shop": link', 'new "Home > Shop": link, in Details'],
])("takes %s for what it is", (line, says) => {
  expect(answerTo(line)).toEqual([says]);
});

it("doesn't take a sentence for a change", () => {
  expect(answerTo("Add a button to the page\nSet > Up: now")).toEqual([
    "line 1: I don't know `Add`. A change starts with add, set, move, rename or remove",
    "line 2: I don't know `Set`. A change starts with add, set, move, rename or remove",
  ]);
  expect(answerTo("add Shop > Tip: text")).toEqual(['line 1: no box is called "Shop"']);
});

it("reads a word that every object of JavaScript knows as any other one", () => {
  const { tree } = readText('Home: screen, 390 x 844\n  Save: button "Save"\n');
  const lines = [
    (word: string) => `${word} Save: button`,
    (word: string) => word,
    (word: string) => `set ${word}: 100 wide`,
    (word: string) => `set Save: ${word}`,
    (word: string) => `set Save: not ${word}`,
    (word: string) => `set Save: ${word} 100`,
    (word: string) => `add Home.New: text "New", only in ${word}`,
    (word: string) => `move Save: after ${word}`,
    (word: string) => `add Home.New: same as ${word}`,
    (word: string) => `add ${word} -> Save: opens`,
  ];
  const says = (line: string): string => {
    const { did, wrong, tree: after } = change(tree, line);
    return JSON.stringify([did.map((one) => one.says), wrong, writeText(after)]);
  };
  for (const word of Object.getOwnPropertyNames(Object.prototype)) {
    // Nobody knows this one, and it's as long.
    const other = word.replaceAll(/[a-z]/gi, "q");
    for (const line of lines) {
      expect(says(line(word)).replaceAll(word, other), line(word)).toBe(says(line(other)));
    }
    expect(change(tree, `add Home.${word}: button`).wrong[0]?.what).toContain("JavaScript");
  }
});

it("only guesses a name when there is one that's nearest", () => {
  const { tree } = readText("Safe\nSave\nCard\n  Icon\nPage\n  Icon");
  const { wrong } = change(tree, "remove Sane\nremove Cart\nremove Icom");
  expect(wrong.map(({ what }) => what)).toEqual([
    'no box is called "Sane"',
    'no box is called "Cart", did you mean "Card"?',
    'no box is called "Icom"',
  ]);
});

it("looks for a neighbor beside the box first, then further in, and then anywhere", () => {
  const { tree } = readText(`Home
  Head
    Row
    Save
  List
    Row
    Part
      Icon
  Icon
Page
  Icon
`);
  const { did, wrong } = change(
    tree,
    `move Save: before Row
add List.Tip, after Icon
move Head: after Part
move Head: after Icon`,
  );
  expect(did.map(({ says }) => says)).toEqual([
    "Save is now in Head, first",
    "new Tip, in Part, after Icon",
    "Head is now in List, after Part",
  ]);
  const icons = "Home.List.Part.Icon, Home.Icon, Page.Icon";
  expect(wrong).toEqual([{ line: 4, what: `"Icon" fits 3 boxes: ${icons}` }]);
  // A whole address says it exactly, also when there are the same names further in.
  const twice = readText("Row\n  Row\n    Save\n  Save\n  Hint");
  const [moved] = change(twice.tree, "move Hint: into Row, before Row.Save").did;
  expect(moved?.done).toEqual({
    ...{ do: "move", box: "Row.Hint", into: "Row" },
    place: { after: "Row.Row" },
  });
});

it("takes a whole address for exactly that box, and never for the box itself", () => {
  const { tree } = readText("Save\nHome\n  Save\n");
  const { tree: next } = change(
    tree,
    "add Home.Foot\n  Copy: same as Save\nremove Home.Foot\nremove Save\nadd Save: same as Save",
  );
  expect(writeText(change(tree, "add Home.Foot\n  Copy: same as Save").tree)).toContain(
    "    Copy: same as Save\n",
  );
  expect(writeText(next)).toBe("Home\n  Save\nSave: same as Home.Save\n");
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
  for (const place of ["top level", "at the top level", "into top level, last"]) {
    expect(change(chat, `move Confirm: ${place}`).tree).toEqual(tree);
  }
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

describe("words that are only an example", () => {
  const { tree } = readText(`Hoard: screen, 390 x 844
  Dragon: row, many
    Who: text "Ada"
    Role: text "Warden", example
    Age: text
    Face: picture`);
  it.each<[line: string, says: string]>([
    ["set Who: example", "Who: example"],
    // The words of an example can change, and it's still one.
    ['set Role: text "Smith"', 'Role: text "Smith" (was text "Warden")'],
    ['set Who: example "Ben"', 'Who: text "Ben" (was text "Ada"), example'],
    ["set Role: not example", "Role: no longer example"],
    ["set Role: button", 'Role: button "Warden" (was text "Warden")'],
    // It goes with the words, and with whatever shows them. Nobody has to say so.
    ["set Role: picture", 'Role: picture "Warden" (was text "Warden"), no longer example'],
    ["set Role: same as Face", 'Role: same as Hoard.Face, no longer text "Warden", example'],
    ["set Who: not example", "Who stays as it is"],
    [
      'add Dragon.Lair: text "Under the hill", example',
      'new Lair: text "Under the hill", example, in Dragon',
    ],
    ["set Age: example", `\`example\` is left out: ${NEEDS_WORDS}`],
    ["set Face: example", `\`example\` is left out: ${NEEDS_WORDS}`],
    [
      'set Face: "Me", example',
      `Face: picture "Me" (was picture) / \`example\` is left out: ${ONLY_SPOKEN}`,
    ],
  ])("%s", (line, says) => {
    const { did, wrong } = change(tree, line);
    expect([...did.map((one) => one.says), ...wrong.map(({ what }) => what)].join(" / ")).toBe(
      says,
    );
  });
});

describe("what somebody can use", () => {
  const { tree } = readText(`Hoard: screen, 390 x 844
  Bar: row
    "Hoard": button, on
    "Magic": button
  "Wifi": switch, on
  "Go now": button, disabled
  "Name": field`);
  const after = (line: string): readonly [text: string, wrong: readonly string[]] => {
    const { tree: next, wrong } = change(tree, line);
    const before = writeText(tree).split("\n");
    const news = writeText(next)
      .split("\n")
      .filter((one) => !before.includes(one));
    return [news.map((one) => one.trim()).join(" / "), wrong.map(({ what }) => what)];
  };
  it.each<[line: string, news: string, wrong?: string]>([
    ["set Magic: on", '"Magic": button, on'],
    ["set Hoard.Bar.Hoard: off", '"Hoard": button'],
    ["set Hoard.Bar.Hoard: not on, disabled", '"Hoard": button, disabled'],
    ["set Wifi: off", '"Wifi": switch'],
    ["set Go now: enabled", '"Go now": button'],
    ["set Go now: not disabled, on", '"Go now": button, on'],
    ["set Name: disabled", '"Name": field, disabled'],
    // Both go with the kind, and nobody has to say so.
    ["set Go now: text", '"Go now": text'],
    ["set Wifi: field", '"Wifi": field'],
    ["set Go now: link", '"Go now": link, disabled'],
    ["set Name: 6 lines", '"Name": field, 6 lines'],
    ["set Name: up to 5 lines", '"Name": field, up to 5 lines'],
    ["set Magic: 6 lines", '"Magic": button, up to 6 lines'],
    ["set Magic: up to 1 line", '"Magic": button, 1 line'],
    ["set Wifi: 6 lines", "", `\`6 lines\` is left out: ${ONLY_FIELD}`],
    [
      "set Magic: off",
      "",
      "`off` is left out: it isn't on. What is there but can't be used is `disabled`",
    ],
  ])("%s", (line, news, wrong) => {
    expect(after(line)).toEqual([news, wrong ? [wrong] : []]);
  });
});

it("puts an indented block inside a create, and swaps neighbors into each other's exact slots", () => {
  const created = change(
    chat,
    `create Details.Totals: row, height 64, after Title
  Sum: text ‘Sum’, rest
  “Pay”: button`,
  );
  expect(created.wrong).toEqual([]);
  expect(created.did.map(({ says }) => says)).toEqual([
    "new Totals: 64 high, row, with 2 boxes in it, in Details, after Title",
  ]);
  const swapped = change(chat, "swap Bar and Send");
  expect(swapped.wrong).toEqual([]);
  const main = swapped.tree.boxes[0]?.inside?.find(({ name }) => name === "Main");
  expect(main?.inside?.map(({ name }) => name)).toEqual(["Send", "Messages", "Bar"]);
});

const RANDOM_NAMES = [
  "Home",
  "Shop",
  "Head",
  "Body",
  "Foot",
  "Side",
  "Save",
  "Send",
  "Hint",
  "Row",
  "Card",
  "Item",
  "Title",
  "Ask",
  "Ada’s",
  "x>y",
  "a=b",
] as const;
const RANDOM_WORDS = [
  "Save",
  "Three",
  "You don't have any chats yet.",
  "Don’t worry",
  'Say "hi"',
  "Say “hi” to Ada’s cat",
  "Say ‘hi’ there",
  "Mon-Fri 9:00-18:00",
  "x -> y",
  "one, two",
  "ü 日本 🙂",
] as const;
const RANDOM_STATES = ["empty", "filled", "loading", "ready"] as const;
const RANDOM_DOES = ["", "opens", "closes", "goes there", "writes to"] as const;

const RANDOM_FLAGS = ["row", "rest", "many", "scrolls", "on", "disabled", "placed"] as const;
const NON_SCREENS = KINDS.filter((kind) => kind !== "screen");

function randomBoxFacts(dice: Dice, name: string, depth: number): Omit<Box, "name"> {
  const out: Record<string, unknown> = {};
  const kind =
    depth === 0 && dice.next() < 0.6
      ? "screen"
      : dice.next() < 0.6
        ? dice.pick(NON_SCREENS)
        : undefined;
  if (kind) {
    out["kind"] = kind;
    if (dice.next() < 0.6) {
      out["words"] = dice.next() < 0.25 ? name : dice.pick(RANDOM_WORDS);
      if (dice.next() < 0.25) {
        out["example"] = true;
      }
    }
  }
  randomBoxSizesAndFlags(dice, out, depth);
  return out as Omit<Box, "name">;
}

function randomBoxSizesAndFlags(dice: Dice, out: Record<string, unknown>, depth: number): void {
  for (const [fact, min, span] of [
    ["wide", 40, 800],
    ["high", 24, 800],
    ["thick", 4, 24],
  ] as const) {
    if (dice.next() < 0.25) {
      out[fact] = min + dice.below(span);
    }
  }
  if (out["kind"] === "field" && dice.next() < 0.6) {
    out["lines"] = dice.next() < 0.5 ? 1 + dice.below(9) : { upTo: 1 + dice.below(9) };
  }
  for (const flag of RANDOM_FLAGS) {
    if (dice.next() < 0.15) {
      out[flag] = true;
    }
  }
  if (dice.next() < 0.15) {
    out["at"] = dice.pick(PLACES);
  }
  if (dice.next() < 0.1) {
    out["turned"] = (1 + dice.below(90)) * (dice.next() < 0.5 ? 1 : -1);
  }
  if (depth > 0 && dice.next() < 0.2) {
    out["onlyIn"] = dice.pick(RANDOM_STATES);
  }
}

function randomDrawing(dice: Dice): Tree {
  const makeBoxes = (depth: number, count: number): Box[] =>
    Array.from({ length: count }, (): Box => {
      const name = `${dice.pick(RANDOM_NAMES)} ${dice.below(99)}`;
      const inside = depth < 3 && dice.next() < 0.45 ? makeBoxes(depth + 1, 1 + dice.below(3)) : [];
      return {
        name,
        ...randomBoxFacts(dice, name, depth),
        ...(inside.length > 0 && { inside }),
      };
    });

  while (true) {
    const rawBoxes = makeBoxes(0, 1 + dice.below(3));
    const paths = entries({ boxes: rawBoxes, arrows: [] }).map(({ path }) => path);
    const point = (list: readonly Box[], prefix: string): Box[] =>
      list.map((box) => {
        const path = prefix + box.name;
        const others = paths.filter((one) => one !== path && !one.startsWith(`${path}.`));
        const more = randomPointers(dice, box, others);
        return {
          ...box,
          ...more,
          ...(box.inside && { inside: point(box.inside, `${path}.`) }),
        };
      });
    const arrows: readonly Arrow[] = Array.from({ length: dice.below(5) }, () => ({
      from: dice.pick(paths),
      to: dice.pick(paths),
      does: dice.pick(RANDOM_DOES),
    }));
    const { tree } = resolve(resolve({ boxes: point(rawBoxes, ""), arrows }).tree);
    if (tree.boxes.length > 0) {
      return tree;
    }
  }
}

function randomPointers(dice: Dice, box: Box, others: readonly string[]): Partial<Box> {
  if (others.length === 0) {
    return {};
  }
  const by = dice.next() < 0.5 ? 1 + dice.below(120) : undefined;
  return {
    ...(dice.next() < 0.1 && { over: dice.pick(others) }),
    ...(dice.next() < 0.1 && {
      near: [{ side: dice.pick(SIDES), to: dice.pick(others), ...(by !== undefined && { by }) }],
    }),
    ...(!box.kind &&
      !box.inside &&
      dice.next() < 0.2 && {
        same: dice.pick(others),
        ...(dice.next() < 0.5 && { as: dice.pick([...RANDOM_STATES, ["empty", "ready"]]) }),
      }),
  };
}
/** What is lost. That nobody has drawn the state in which somebody wants to see a part is only a hint. */
const lostIn = (wrong: readonly WrongLine[]): readonly WrongLine[] =>
  wrong.filter(({ isHint }) => !isHint);

function rewriteWithChatWords(text: string, dice: Dice): string {
  return text
    .split("\n")
    .map((line) => {
      if (line.trim() === "") {
        return line;
      }
      // Rewrite arrow symbols outside quotes.
      const masked = line.replaceAll(/"(?:[^"\\]|\\.)*"/g, (q) => "x".repeat(q.length));
      const arrowAt = masked.indexOf(" -> ");
      let out =
        arrowAt === -1
          ? line
          : `${line.slice(0, arrowAt)} ${dice.pick(["->", "→", "⟶", "=>"])} ${line.slice(arrowAt + 4)}`;
      // Rewrite size facts outside quotes.
      const quoteHolders: string[] = [];
      out = out.replaceAll(/"(?:[^"\\]|\\.)*"/g, (q) => {
        quoteHolders.push(q);
        return `@@QUOTE_${quoteHolders.length - 1}@@`;
      });
      out = out
        .replace(/\b(\d+) x (\d+)\b/, (_, w: string, h: string) =>
          dice.pick([
            `${w} x ${h}`,
            `width ${w}, height ${h}`,
            `${w}px wide, ${h} px tall`,
            `width: ${w}px, height: ${h} px`,
          ]),
        )
        .replace(/\b(\d+) wide\b/, (_, w: string) =>
          dice.pick([`${w} wide`, `${w}px wide`, `width ${w}`, `width: ${w} px`]),
        )
        .replace(/\b(\d+) high\b/, (_, h: string) =>
          dice.pick([`${h} high`, `${h} px tall`, `${h}px tall`, `height ${h}`, `height: ${h}`]),
        );
      // Rewrite outer quotes into curly quotes where unambiguous.
      out = out.replaceAll(/@@QUOTE_(\d+)@@/g, (_, idx: string) => {
        const q = quoteHolders[Number(idx)] ?? '""';
        const inner = q.slice(1, -1);
        const choices = [q];
        if (!/[“”]/.test(inner)) {
          choices.push(`“${inner}”`);
        }
        if (!/[„“”]/.test(inner)) {
          choices.push(`„${inner}“`);
        }
        if (!/[‘]/.test(inner) && !/’(?![\p{L}\p{N}])/u.test(inner)) {
          choices.push(`‘${inner}’`);
        }
        return dice.pick(choices);
      });
      return out;
    })
    .join("\n");
}

it("reads 1,000 random drawings back the same, both as the board writes them and with chat words", () => {
  for (let seed = 1; seed <= 1000; seed++) {
    const dice = new Dice(seed);
    const tree = randomDrawing(dice);
    const own = writeText(tree);
    const readOwn = readText(own);
    expect(lostIn(readOwn.wrong), `own seed ${seed}`).toEqual([]);
    expect(readOwn.tree.boxes, `own boxes seed ${seed}`).toEqual(tree.boxes);
    expect(equal(readOwn.tree, tree), `own equal seed ${seed}`).toBe(true);

    const chatText = rewriteWithChatWords(own, dice);
    const readChat = readText(chatText);
    expect(lostIn(readChat.wrong), `chat seed ${seed}:\n${chatText}`).toEqual([]);
    expect(readChat.tree.boxes, `chat boxes seed ${seed}:\n${chatText}`).toEqual(tree.boxes);
    expect(equal(readChat.tree, tree), `chat equal seed ${seed}:\n${chatText}`).toBe(true);
  }
});
