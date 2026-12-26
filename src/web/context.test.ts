import { expect, it } from "vitest";
import { inContext } from "#web/context";

const [LEFT, RIGHT] = ["\u200e", "\u200f"];
const HELLO = "صباح الخير، سأحضر القهوة";

it("leaves a line alone where nothing is read from the right", () => {
  expect(inContext("One line, and another", 0, 9, false)).toBe("One line,");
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
