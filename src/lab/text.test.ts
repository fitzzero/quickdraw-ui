import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { statesAsText } from "#lab/index";
import { appOf } from "#lab/pieces";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";

function read(text: string): Tree {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
}
const CHATS = read(`Chats: screen, 1280 x 800, row
  Side: same as Side
  List: rest, scrolls
    Chat: row, many, only in filled
      Name: text "Weekend", example
      More: button
    None: text "No chats yet", only in empty
  Menu: over Chats, below Chats.List.Chat.More, right
    Leave: button "Leave this chat"
Chats phone: screen, 390 x 844
  List: same as Chats.List
Settings: screen
  Side: same as Side
Side: 280 wide
  Home: link
  Me: button "Ben", example, only in signed in
  "Sign in": link, only in signed out
`);
const textOf = (...of: Parameters<typeof statesAsText>): string =>
  statesAsText(...of)
    .map(({ says, text }) => `# ${says}\n${text}`)
    .join("");
it("writes each look of a part as a drawing with only what is there", () => {
  expect(textOf({ chats: CHATS }, "Side")).toBe(`# as usual
Side: 280 wide
  Home: link
  Me: button "Ben", example
# signed out
Side: 280 wide
  Home: link
  "Sign in": link
`);
});
it("writes what lies on top only where it's open, and leaves a part of its own to itself", () => {
  expect(textOf({ chats: CHATS }, "Chats")).toBe(`# as usual
Chats: screen, 1280 x 800, row
  Side: same as Side
  List: rest, scrolls
    Chat: row, many
      Name: text "Weekend", example
      More: button
# empty
Chats: screen, 1280 x 800, row
  Side: same as Side
  List: rest, scrolls
    None: text "No chats yet"
# Menu
Chats: screen, 1280 x 800, row
  Side: same as Side
  List: rest, scrolls
    Chat: row, many
      Name: text "Weekend", example
      More: button
  Menu: over Chats, right, below More
    Leave: button "Leave this chat"
`);
});
it("writes what is wrong with a field only where that is to be seen, and it's still for that field", () => {
  const tree = read(`Join: screen
  Email label: text "E-mail address", for Email
  Email: field "you@example.com", takes email
  Email mistake: text "That's no address", for Email, only in wrong
`);
  expect(textOf({ join: tree }, "Join")).toBe(`# asks for
E-mail address: email, can be wrong
# as usual
Join: screen
  Email label: text "E-mail address", for Email
  Email: field "you@example.com", takes email
# wrong
Join: screen
  Email label: text "E-mail address", for Email
  Email: field "you@example.com", takes email
  Email mistake: text "That's no address", for Email
`);
});
it("takes the page for a phone when somebody asks for that, and finds a part by its address as well", () => {
  expect(statesAsText({ chats: CHATS }, "Chats", { on: "phone" })[0]?.text).toContain("390 x 844");
  const [byName, byKey] = ["Side", "chats/Side"].map((name) => textOf({ chats: CHATS }, name));
  expect(byKey).toBe(byName);
  expect(statesAsText({ chats: CHATS }, "Nobody")).toEqual([]);
});
it("takes the part of the page for a phone when somebody asks for that, or names that one", () => {
  const app = read(`Frame: screen
  Bar: row
    Back: link "Back"
Frame phone: screen
  Bar: row
    Open: button "Open"
Home: screen
  Bar: same as Frame.Bar
Home phone: screen
  Bar: same as Frame phone.Bar
`);
  const [desk, phone] = [{ on: "desk" }, { on: "phone" }] as const;
  const [wide, narrow] = [desk, phone].map((how) => textOf({ app }, "Bar", how));
  expect([wide, narrow].map((one) => one?.includes("Back"))).toEqual([true, false]);
  expect(narrow).toContain('"Open": button');
  for (const name of ["Frame phone.Bar", "app/Frame phone.Bar"]) {
    expect(textOf({ app }, name)).toBe(narrow);
  }
  expect(textOf({ app }, "Frame.Bar", phone)).toBe(narrow);
  expect(textOf({ app }, "Home phone", desk)).toBe(textOf({ app }, "Home", phone));
});
it("writes nothing that a drawing couldn't say, for each look of a whole app", () => {
  const drawings = { app: read(readFileSync("src/board/app.txt", "utf8")) };
  for (const { key } of appOf(drawings).pieces) {
    for (const device of ["desk", "phone"] as const) {
      const looks = statesAsText(drawings, key, { on: device });
      expect(looks.length).toBeGreaterThan(0);
      const states = looks.filter(({ says }) => says !== "asks for");
      for (const { says, text } of states) {
        // Whatever a part of its own is, only the whole drawing knows.
        const wrong = readText(text).wrong.filter(({ what }) => !what.includes("no box is called"));
        expect(wrong, `${key}, ${says}`).toEqual([]);
        expect(text).not.toContain("only in");
      }
      // What two of them have in common, both say. But no two are the same.
      expect(new Set(states.map(({ text }) => text)).size, key).toBe(states.length);
    }
  }
});
it("writes valid drawings for a back end without a screen even when a box repeats a part of the same name", () => {
  const back = read(`Api: service
  Login: same as Login
  Email label: text "E-mail", for Email
  Email: field
  Email mistake: text "No post gets there", for Email, only in wrong
  More: button "More"
  Menu: over Api, below More
    Leave: button "Leave"
Login
  In: text "Signed in", only in signed in
  Out: text "Signed out", only in signed out
`);
  const looks = statesAsText({ back }, "back");
  expect(looks.map(({ says }) => says)).toEqual([
    "asks for",
    "as usual",
    "signed out",
    "wrong",
    "Menu",
  ]);
  expect(looks[0]?.text).toBe("E-mail: words, can be wrong\n");
  expect(looks.find(({ says }) => says === "wrong")?.text).toContain("for Email");
  expect(looks.find(({ says }) => says === "Menu")?.text).toContain("over Api, below More");
  for (const { says, text } of looks.filter((one) => one.says !== "asks for")) {
    expect(readText(text).wrong, says).toEqual([]);
  }
});
