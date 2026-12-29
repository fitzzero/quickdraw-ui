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
it("takes the page for a phone when somebody asks for that, and finds a part by its address as well", () => {
  expect(statesAsText({ chats: CHATS }, "Chats", { on: "phone" })[0]?.text).toContain("390 x 844");
  const [byName, byKey] = ["Side", "chats/Side"].map((name) => textOf({ chats: CHATS }, name));
  expect(byKey).toBe(byName);
  expect(statesAsText({ chats: CHATS }, "Nobody")).toEqual([]);
});
it("writes nothing that a drawing couldn't say, for each look of a whole app", () => {
  const drawings = { app: read(readFileSync("src/board/app.txt", "utf8")) };
  for (const { key } of appOf(drawings).pieces) {
    for (const device of ["desk", "phone"] as const) {
      const looks = statesAsText(drawings, key, { on: device });
      expect(looks.length).toBeGreaterThan(0);
      for (const { says, text } of looks) {
        // Whatever a part of its own is, only the whole drawing knows.
        const wrong = readText(text).wrong.filter(({ what }) => !what.includes("no box is called"));
        expect(wrong, `${key}, ${says}`).toEqual([]);
        expect(text).not.toContain("only in");
      }
      // What two of them have in common, both say. But no two are the same.
      expect(new Set(looks.map(({ text }) => text)).size, key).toBe(looks.length);
    }
  }
});
