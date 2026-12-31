// A long line is read in a moment, whatever stands in it: also one that somebody has sent by mistake. Each of these takes some
// milliseconds here. When an expression looks at the same letters again and again, it's many seconds.
import { expect, it, vi } from "vitest";
import { change } from "#bones/lines";
import { readText } from "#bones/text";
import { nearestOf } from "#bones/words";
import { tellBoard } from "#board/lines";

vi.setConfig({ testTimeout: 60_000 });
const MOMENT = 1000;
const TEXT = 'Home: screen, 390 x 844\n  Save: button "Save"\n';
const { tree } = readText(TEXT);
const LIES = { tree, places: new Map(), notes: [], sizeOf: () => ({ wide: 390, high: 844 }) };
const long = (unit: string): string => unit.repeat(30_000 / unit.length);
const takes = (read: () => unknown): number => {
  const start = performance.now();
  read();
  return performance.now() - start;
};

it.each([
  ["quotes that open and never close", `text ${long("“")}`],
  ["low quotes", `text ${long("„")}`],
  ["single quotes", `text ${long("‘a’b")}`],
  ["one long word", long("wi")],
])("reads %s", (_, said) => {
  expect(takes(() => readText(`${TEXT}  Long: ${said}\n`))).toBeLessThan(MOMENT);
  expect(takes(() => change(tree, `add Home.Long: ${said}`))).toBeLessThan(MOMENT);
  expect(takes(() => tellBoard(LIES, `add Home.Long: ${said}`, () => "n"))).toBeLessThan(MOMENT);
});

it.each(["move Save", "swap Save"])("reads a long gap behind `%s`", (said) => {
  for (const gap of [long(" "), long(" \t")]) {
    expect(takes(() => change(tree, `${said}${gap}x`))).toBeLessThan(MOMENT);
    expect(takes(() => tellBoard(LIES, `${said}${gap}x`, () => "n"))).toBeLessThan(MOMENT);
  }
});

it.each([
  ["a long gap", `step 1${long(" \t")}: "x"`],
  ["a long gap behind a word", `step 1: "x", look${long(" ")}Save`],
  ["quotes that open and never close", `step 1: ${long('"')}show Save`],
  ["the same box again and again", `step 1: show ${long("Save, ")}Save`],
  ["arrows without an end", `step 1: show ${long("-> ")}`],
  ["thousands of numbers", `step ${long("7")}: "x"`],
  ["thousands of steps", Array.from({ length: 5000 }, (_, k) => `step ${k + 1}: "x"`).join("\n")],
  ["thousands behind the same one", `step 1: "x"\n${long('add step: "x", after 1\n')}`],
])("reads a step with %s", (_, said) => {
  expect(takes(() => tellBoard(LIES, said, () => "n"))).toBeLessThan(MOMENT);
});

it("looks for no word that is nearly the same when it's a long one", () => {
  expect(nearestOf("Sve", ["Save", "Home"])).toBe("Save");
  expect(takes(() => nearestOf(long("ab"), [long("ba"), `${long("ab").slice(1)}c`]))).toBeLessThan(
    MOMENT,
  );
});

it("still reads a move with more than one space in it, and words in curly quotes", () => {
  const two = change(
    tree,
    "add Mail: screen\nmove Save  \t to Mail\nadd Home.Name: text “Say „hi“”",
  );
  expect(two.wrong).toEqual([]);
  expect(two.tree.boxes.map(({ inside = [] }) => inside)).toEqual([
    [{ name: "Name", kind: "text", words: "Say „hi“" }],
    [{ name: "Save", kind: "button", words: "Save" }],
  ]);
});
