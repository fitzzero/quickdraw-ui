import { expect, it } from "vitest";
import { inContext } from "#web/context";

const [LEFT, RIGHT] = ["\u200e", "\u200f"];
const HELLO = "صباح الخير، سأحضر القهوة";

it("leaves a line alone where nothing is read from the right", () => {
  expect(inContext("One line, and another", 0, 9, false)).toBe("One line,");
});

it("asks nobody but those in the same paragraph", () => {
  const line = `${HELLO}،`;
  const words = `${HELLO}\n${line}\n${HELLO}\n\nAda`;
  const from = HELLO.length + 1;
  // At the end of a line that ends there, a comma goes where the whole text goes.
  expect(inContext(words, from, from + line.length, false)).toBe(line);
  expect(inContext(words, 0, HELLO.length, false)).toBe(HELLO);
  expect(inContext(words, words.length - 3, words.length, false)).toBe("Ada");
  // A line that has gone on in the next one is still in the middle of something.
  const comma = from + HELLO.indexOf("،") + 1;
  expect(inContext(words, from, comma, false)).toBe(HELLO.slice(0, comma - from) + RIGHT);
});

it("reads a number with the letters before it", () => {
  const words = "الخير، 123";
  expect(inContext(words, 0, 6, false)).toBe(`${words.slice(0, 6)}${RIGHT}`);
  // Behind English letters, nothing is unusual.
  expect(inContext(`${words} one, 123`, 0, 15, false)).toBe(`${words} one,`);
});

it("keeps a comma with the two words that it stands between", () => {
  const comma = HELLO.indexOf("،") + 1;
  expect(inContext(HELLO, 0, comma, false)).toBe(HELLO.slice(0, comma) + RIGHT);
  expect(inContext(HELLO, comma + 1, HELLO.length, false)).toBe(RIGHT + HELLO.slice(comma + 1));
  // Where the whole text is read from the right, it's there already.
  expect(inContext(HELLO, 0, comma, true)).toBe(HELLO.slice(0, comma));
  // Then it's the English part that needs it.
  const both = `${HELLO} one, two`;
  expect(inContext(both, HELLO.length + 1, HELLO.length + 5, true)).toBe(`one,${LEFT}`);
});
