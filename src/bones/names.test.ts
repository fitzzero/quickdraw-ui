// What a box can be called, and how the short text says that. A board is stored and sent as short text. So whatever name a
// stroke may give, the text gives it back, or somebody who comes later finds another drawing.
import { expect, it, vi } from "vitest";
import { nameSaid, saidAs, wrongName } from "#bones/names";
import { resolve } from "#bones/resolve";
import { readText, writeText } from "#bones/text";
import type { Box, Tree } from "#bones/tree";

// It takes a second or two here, and a good deal longer where a machine is slow or busy.
vi.setConfig({ testTimeout: 60_000 });

/** The drawing with this name in every place where a name can stand. */
function everywhere(name: string): Tree {
  const inside: readonly Box[] = [
    { name, high: 40 },
    { name: "Speaks", kind: "button", words: name },
    { name: "Turns", kind: "text", words: "Now", onlyIn: name },
    { name: "Two", onlyIn: [name, "open"], near: [{ side: "below", to: `Home.${name}`, by: 8 }] },
    { name: "Again", same: name },
    { name: "Over", over: `Home.${name}`, inside: [{ name, kind: "link" }] },
    { name: "Said", inside: [{ name, kind: "button", words: name }] },
    { name: "Other", inside: [{ name, kind: "text", words: "Something else" }] },
  ];
  return {
    boxes: [
      { name, inside: [{ name: "In it", kind: "text" }] },
      { name: "Home", kind: "screen", inside },
    ],
    arrows: [
      { from: name, to: `Home.${name}`, does: `goes to ${name}` },
      { from: `Home.Over.${name}`, to: `${name}.In it`, does: "" },
    ],
  };
}

it.each([
  ["Checkout → Paid", 'Checkout "→" Paid'],
  ["“Checkout”", '"“Checkout”"""'],
  ["The „new“ page", 'The "„new“" page'],
  ["a => b –> c", 'a "=> b –>" c'],
  ["→", '"→"""'],
  ["Next →", 'Next "→"'],
  // These mean nothing else in a line.
  ["Ada’s page", "Ada’s page"],
  ["- 50% & more", "- 50% & more"],
])("says %s as %s, and reads it again", (name, said) => {
  expect(saidAs(name)).toBe(said);
  expect(nameSaid(said)).toBe(name);
});

it("gives back whatever name a stroke may give, wherever it stands", () => {
  const signs = [
    ...["→", "⟶", "=>", "–>", "—>", "“", "”", "„", "‘", "’", "'", "`", "\\", "#", "(", "]", ">"],
    ...[
      "-",
      "–",
      "x",
      "1",
      " ",
      "Ada",
      "Home",
      "over",
      "only in",
      "not",
      "$&",
      "日本",
      "🙂",
      "\u00a0",
    ],
  ];
  // The same names each time, and quite another order for each length.
  let turn = 7;
  const pick = (): string => signs[(turn = (turn * 48_271) % 2_147_483_647) % signs.length] ?? "";
  const names = Array.from({ length: 1000 }, (_, k) =>
    Array.from({ length: 1 + (k % 5) }, pick).join(""),
  ).filter((name) => wrongName(name) === undefined && name.toLowerCase() !== "home");
  expect(new Set(names).size).toBeGreaterThan(600);
  for (const name of names) {
    const { tree, wrong } = resolve(everywhere(name));
    // Two of the signs can make a name that stands there already.
    if (wrong.length === 0) {
      const read = readText(writeText(tree));
      expect(read.wrong, name).toEqual([]);
      expect(read.tree, name).toEqual(tree);
    }
  }
});

it("still reads what an older version has written, and what somebody writes by hand", () => {
  // A button says its name when that stands in quotes, whatever is in it.
  const { tree } = readText('Home: screen\n  "Learn more →": button\n  "“Ho”": text\n');
  expect(tree.boxes[0]?.inside).toEqual([
    { name: "Learn more →", kind: "button", words: "Learn more →" },
    { name: "“Ho”", kind: "text", words: "“Ho”" },
  ]);
  expect(writeText(tree)).toContain('  "Learn more →": button\n');
  // Other quotes are still no part of a name.
  expect(readText('Say "hi" now: button').wrong).toEqual([
    { line: 1, what: expect.stringContaining("can't hold") },
  ]);
});
