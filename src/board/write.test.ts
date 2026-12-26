import { expect, it } from "vitest";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import { nameFor, write } from "#board/write";

it("makes a name of whatever somebody types", () => {
  const names = {
    ...{ "Your trips": "Your trips", "  Your   trips ": "Your trips", "Trips, 2027": "Trips 2027" },
    ...{ "7": "Box 7", to: "To", toString: "ToString", "a -> b": "a b", 'say "hi"': "say hi" },
    ...{
      "One\nTwo": "One Two",
      Row: "A row",
      "Column 2": "A column 2",
      "…": "…",
      "Ünter/über": "Ünter über",
    },
  };
  for (const [words, name] of Object.entries(names)) {
    expect(nameFor(words)).toBe(name);
  }
  expect([nameFor(""), nameFor(" .,: ")]).toEqual([undefined, undefined]);
  expect(nameFor("long ".repeat(50))?.length).toBeLessThanOrEqual(60);
});

it("gives a plain box a name, and words to whatever speaks", () => {
  const { tree } = readText(`Home: screen
  Box
  Save: button "Save"
`);
  const after = (box: string, words: string): string =>
    writeText(change(tree, write(tree, box, words)).tree);
  expect(after("Home.Box", "Top")).toBe('Home: screen\n  Top\n  "Save": button\n');
  expect(after("Home", "Trips")).toContain("Trips: screen\n");
  expect(after("Home.Save", "Keep it")).toContain('  Save: button "Keep it"\n');
  expect(after("Home.Save", "")).toContain("  Save: button\n");
  // Where nothing is different, there is nothing to take back.
  expect(write(tree, "Home.Box", " Box ")).toEqual([]);
  expect(write(tree, "Home.Box", "")).toEqual([]);
  expect(write(tree, "Home.Save", "Save")).toEqual([]);
  expect(write(tree, "Home.Gone", "Save")).toEqual([]);
});
