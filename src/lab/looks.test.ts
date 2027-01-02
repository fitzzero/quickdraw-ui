import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { aloneFor, looksFor } from "#lab/alone";
import { filledFor } from "#lab/filled";
import { looksOf } from "#lab/looks";
import { appOf } from "#lab/pieces";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { Dice } from "#board/robot";
import { statesAsText } from "#lab/index";
import { bones } from "#skin/bones";
import { withoutNames } from "#skin/skin";
import { write } from "#twin/write";

function read(text: string): Tree {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
}
const APP = read(readFileSync("src/board/app.txt", "utf8"));
/** What each look is called, and which states it takes: "signed out (User: signed out)". */
const says = (...of: Parameters<typeof looksOf>): readonly string[] =>
  looksOf(...of).map(({ says: words, open, states }) => {
    const all = [...states].map(([path, { is }]) => `${path.split(".").at(-1)}: ${is}`);
    return [words || "as usual", ...open.map((path) => `on ${path}`), ...all].join(", ");
  });

const SIDEBAR = `Sidebar: 280 wide
  Places: rest, scrolls
    Latest
      Chat: link "Weekend", example, many, only in filled
      Gray line: 20 high, many, only in loading
      Sorry: text "Couldn't load your chats", only in failed
  User
    Me: button "Ben", example, only in signed in
    "Sign In": link, only in signed out
`;
it("has the usual look, and one more for each other state, but not for all of them together", () => {
  expect(says(read(SIDEBAR), "Sidebar")).toEqual([
    "as usual",
    "loading, Latest: loading",
    "failed, Latest: failed",
    "signed out, User: signed out",
  ]);
});
const SLOW = `Rooms
  Room: text "Garden", many, only in filled
  Gray line: 20 high, many, only in loading
  Late: text "The server is slow", only in loading, only in slow
  None: text "No rooms yet", only in empty
`;
/** The words of each look in there, as the lab shows it and as an agent reads it. */
const wordsIn = (tree: Tree, name: string): readonly (readonly [says: string, words: string])[] =>
  looksOf(tree, name).map((look) => {
    const { body } = write(
      filledFor({ tree, name }, look, { fields: "empty" }),
      withoutNames(bones),
    );
    const seen = body.replaceAll(/<(\w+)[^>]* hidden[^>]*>[^<]*(<\/\1>)?/g, "");
    return [look.says, [...new Set(seen.match(/(?<=>)[^<>]+/g))].join(", ")];
  });
it("shows a state together with the one that something in there needs as well", () => {
  const tree = read(SLOW);
  expect(says(tree, "Rooms")).toEqual([
    ...["as usual", "loading, Rooms: loading"],
    // "slow" alone would be an empty box.
    ...["loading, slow, Rooms: slow", "empty, Rooms: empty"],
  ]);
  const words = ["Garden", "", "The server is slow", "No rooms yet"];
  expect(wordsIn(tree, "Rooms").map(([, seen]) => seen)).toEqual(words);
  const texts = statesAsText({ app: tree }, "Rooms");
  expect(texts.map(({ says: name, text }) => [name, text.includes("The server is slow")])).toEqual([
    ...[
      ["as usual", false],
      ["loading", false],
      ["loading, slow", true],
      ["empty", false],
    ],
  ]);
});
it("shows what needs two states also where others need only one of them", () => {
  const tree = read(`Bell
  New: text "New", only in unread
  Quiet: text "Muted", only in muted
  Both: text "New, but muted", only in unread, only in muted
  Rest: text "Nothing", only in read
`);
  expect(wordsIn(tree, "Bell")).toEqual([
    ["", "New"],
    ["muted", "Muted"],
    ["unread, muted", "New, Muted, New, but muted"],
    ["read", "Nothing"],
  ]);
});
it("shows every box of any drawing in one of its looks", () => {
  let count = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const dice = new Dice(seed);
    const kids = Array.from({ length: 1 + dice.below(5) }, (_, k) => {
      const states = dice.shuffle(["a", "b", "c", "d"]).slice(0, dice.below(4));
      return `  Kid ${k}: text "Says ${k}."${states.map((one) => `, only in ${one}`).join("")}\n`;
    });
    const tree = read(`Card\n${kids.join("")}`);
    const looks = wordsIn(tree, "Card");
    expect(new Set(looks.map(([name]) => name)).size, `${seed}`).toBe(looks.length);
    for (const k of kids.keys()) {
      expect(
        looks.some(([, seen]) => seen.includes(`Says ${k}.`)),
        `${seed}: ${k}`,
      ).toBe(true);
      count += 1;
    }
  }
  expect(count).toBeGreaterThan(700);
});
it("shows all that can be wrong with the fields together, and only there", () => {
  const tree = read(`Join: screen
  Email label: text "E-mail address", for Email
  Email: field "you@example.com", takes email
  Email mistake: text "That's no address", for Email, only in wrong
  News: switch
  News mistake: text "You need an address for that", for News, only in wrong
  Friends
    Friend: many, only in filled
      Name: field "Name"
      Mistake: text "Say who that is", for Name, only in wrong
    None: text "Nobody yet", only in empty
`);
  const wrong = "wrong, Email: wrong, News: wrong, Name: wrong";
  expect(says(tree, "Join")).toEqual(["as usual", wrong, "empty, Friends: empty"]);
  const seen = wordsIn(tree, "Join").map(([, words]) => words);
  const mistakes = ["That's no address", "You need an address for that", "Say who that is"];
  expect(seen.map((words) => mistakes.filter((one) => words.includes(one)))).toEqual([
    [],
    mistakes,
    [],
  ]);
});
it("opens what lies on top, and shows its states there", () => {
  const tree = read(`Home: screen
  Name: button
  Ask: over Home, middle
    Title: field
    Taken: text "That name is taken", only in taken
  Menu: over Home, below Name, only in signed in
    Out: button
  Bye: text, only in signed out
`);
  expect(says(tree, "Home")).toEqual([
    // Something on top can belong to a state as well. Then that opens it.
    ...["as usual", "signed in, Home: signed in", "signed out, Home: signed out"],
    ...["Ask, on Home.Ask", "taken, on Home.Ask, Ask: taken"],
  ]);
});
it("shows a state of something that is only there in another state", () => {
  const tree = read(`Home: screen
  Main
    Talk: only in open
      Messages: text "Hi", only in filled
      None: text "Say something", only in empty
    Closed: only in closed
      Gone: text "It's gone", only in deleted
      Private: text "It isn't yours", only in private
`);
  expect(says(tree, "Home")).toEqual([
    "as usual",
    "closed, Main: closed",
    "empty, Talk: empty",
    "private, Main: closed, Closed: private",
  ]);
});
it("lets two boxes be in the same state together, and says which one it is where they can't", () => {
  const list = (name: string): string => `${name}
    Row: text "Ada", many, only in filled
    Gray: box, 20 high, many, only in loading
`;
  const tree = read(`Home: screen
  ${list("People")}  ${list("Rooms")}  Talk
    Theirs: only in theirs
      Face: picture, only in first
      Said: text
    Mine: only in mine
      Face: picture, only in first
      Said: text
`);
  expect(says(tree, "Home")).toEqual([
    "as usual",
    "loading, People: loading, Rooms: loading",
    "mine, Talk: mine",
    "Theirs: first, Theirs: first",
    "Mine: first, Talk: mine, Mine: first",
  ]);
});
it("leaves out what has its looks at its own place, and what each row of a list shows anyway", () => {
  const tree = read(`Home: screen
  Side: same as Sidebar
  List
    Row: many
      Unread: text "3", only in unread
      Below
        Said: text "Hi", only in quiet
        Writes: text "Ben is typing", only in typing
${SIDEBAR}`);
  expect(says(tree, "Home", (path) => path === "Sidebar")).toEqual([
    "as usual",
    "typing, Below: typing",
  ]);
  expect(says(tree, "Home")).toHaveLength(5);
});
it("lets such a part go along where the page is in the same state, but shows nothing of it for that alone", () => {
  const tree = read(`Home: screen, row
  Side: same as Side
  Main
    Hello: text, only in signed in
    Empty: text, only in empty
    Bye: text "Sign in to see this", only in signed out
Side: 200 wide
  Me
    Name: button "Ada", only in signed in
    "Sign in": link, only in signed out
    Slow: text "One moment", only in slow
  Chats: only in open
    Chat: link, many, only in filled
    None: text, only in empty
`);
  expect(says(tree, "Home", (path) => path === "Side")).toEqual([
    "as usual",
    // Nobody sees the chats at the side as usual. So they don't come for the sake of an empty page.
    "empty, Main: empty",
    "signed out, Me: signed out, Main: signed out",
  ]);
});
it("shows something else in each look of a whole app", () => {
  const app = appOf({ app: APP });
  let count = 0;
  for (const piece of app.pieces) {
    const alone = aloneFor(piece, "desk");
    const looks = looksFor(app, piece, alone);
    expect(new Set(looks.map((one) => one.says)).size, piece.name).toBe(looks.length);
    const seen = new Map<string, string>();
    for (const look of looks) {
      const { body } = write(filledFor(alone, look, { fields: "empty" }), bones);
      expect(seen.get(body), `${piece.name}: ${look.says} is the same as`).toBeUndefined();
      seen.set(body, look.says);
      count += 1;
    }
  }
  expect(count).toBeGreaterThan(80);
});

it("shows searchable choices open, empty, on their way, with several chips, and wrong", () => {
  const tree = read(`Invite: screen, 390 x 844
  Heading: title "Invite"
  Who label: text "Who comes along?", for Who
  Who: choice "A name", takes search
  Who mistake: text "Pick somebody on the list.", for Who, only in wrong
  Guests label: text "Guests", for Guests
  Guests: choice "Names", takes search, several
  Locked: choice "Locked", takes search, disabled
`);
  expect(looksOf(tree, "Invite").map((one) => one.says)).toEqual([
    "",
    "Who: open",
    "Who: empty",
    "Who: on its way",
    "wrong",
    "Guests: open",
    "Guests: empty",
    "Guests: on its way",
  ]);
  const seen = Object.fromEntries(wordsIn(tree, "Invite"));
  expect(seen["Who: open"]).toContain("First");
  expect(seen["Who: empty"]).toContain("Nothing fits");
  expect(seen["Who: on its way"]).toContain("One moment…");
  expect(seen.wrong).toContain("Pick somebody on the list.");

  const usual = looksOf(tree, "Invite")[0];
  if (!usual) {
    throw new Error("missing usual look");
  }
  const { body: filled } = write(
    filledFor({ tree, name: "Invite" }, usual, { fields: "filled" }),
    bones,
  );
  expect(filled).toContain('aria-label="Remove First"');
  expect(filled).toContain('aria-label="Remove Second"');

  const texts = statesAsText({ invite: tree }, "Invite");
  expect(texts[0]).toEqual({
    says: "asks for",
    text: "Who comes along?: one out of a list, with search, can be wrong · Guests: several out of a list, with search\n",
  });
  const states = texts.filter((one) => one.says !== "asks for");
  expect(new Set(states.map(({ text }) => text)).size).toBe(states.length);
  for (const { says: label, text } of states) {
    expect(readText(text).wrong, label).toEqual([]);
  }
});
