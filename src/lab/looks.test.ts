import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { aloneFor, looksFor } from "#lab/alone";
import { filledFor } from "#lab/filled";
import { looksOf } from "#lab/looks";
import { appOf } from "#lab/pieces";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { bones } from "#skin/bones";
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
