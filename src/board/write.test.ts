import { expect, it } from "vitest";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import { Copy } from "#board/copy";
import { call, nameFor, write } from "#board/write";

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
  expect(after("Home.Save", "Keep it")).toContain('  "Keep it": button\n');
  expect(after("Home.Save", "")).toContain("  Save: button\n");
  // Where nothing is different, there is nothing to take back.
  expect(write(tree, "Home.Box", " Box ")).toEqual([]);
  expect(write(tree, "Home.Box", "")).toEqual([]);
  expect(write(tree, "Home.Save", "Save")).toEqual([]);
  expect(write(tree, "Home.Gone", "Save")).toEqual([]);
});

it("lets the name follow the words, until somebody chooses one", () => {
  const { tree } = readText('Home: screen\n  Button: button\n  Save: button "Save"\n  Box 4\n');
  const copy = new Copy("a", tree);
  let box = "Home.Button";
  /** What the line of the box says after that. */
  const line = (changes: ReturnType<typeof write>): string | undefined => {
    const { moved, wrong } = copy.make(changes);
    expect(wrong).toEqual([]);
    box = moved.get(box) ?? box;
    const name = box.slice("Home.".length);
    return writeText(copy.shown)
      .split("\n")
      .map((one) => one.trim())
      .find((one) => one.startsWith(name) || one.startsWith(`"${name}"`));
  };
  const says = (words: string): string | undefined => line(write(copy.shown, box, words));
  const before = writeText(copy.shown);
  expect(says("Send")).toBe('"Send": button');
  // Both are one stroke.
  copy.undo();
  expect(writeText(copy.shown)).toBe(before);
  copy.undo(true);
  expect(says("Send: now")).toBe('Send now: button "Send: now"');
  // One that is taken gets a number, and still follows.
  expect(says("Save")).toBe('Save 2: button "Save"');
  expect(says("Step 2")).toBe('"Step 2": button');
  expect(says("...")).toBe('Button: button "..."');
  expect(says("7")).toBe('Box 7: button "7"');
  expect(says("Keep")).toBe('"Keep": button');
  // Now somebody chooses one.
  expect(line(call(copy.shown, box, "Done"))).toBe('Done: button "Keep"');
  expect(says("Finish")).toBe('Done: button "Finish"');
  // Whatever doesn't speak has only a name.
  box = "Home.Box 4";
  expect(says("Photo")).toBe("Photo");
  expect(line(call(copy.shown, box, "Plant"))).toBe("Plant");
  expect([call(tree, "Home.Save", " Save "), call(tree, "Home.Save", "")]).toEqual([[], []]);
});
