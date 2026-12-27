// Pins, links and first words in what somebody says.
import { expect, it } from "vitest";
import { firstWords, lineOf, partsOf } from "#board/says";
import type { Pin } from "#board/wire";

const PINS: readonly Pin[] = [{ n: 1, on: "Hoard.Dragon" }, { n: 2 }, { n: 12, on: "Magic" }];

it("finds the pins that the thread has, and only those", () => {
  expect(partsOf("Make [1] like [12], not [3] or [ 1] or [2].", PINS)).toEqual([
    { text: "Make " },
    { pin: PINS[0] },
    { text: " like " },
    { pin: PINS[2] },
    { text: ", not [3] or [ 1] or " },
    { pin: PINS[1] },
    { text: "." },
  ]);
  expect(partsOf("[1][1]", PINS)).toEqual([{ pin: PINS[0] }, { pin: PINS[0] }]);
  expect(partsOf("", PINS)).toEqual([]);
});
it("makes a link only of what begins with https://, up to the end of the sentence", () => {
  const says = "See https://a.example/b?c=[1]&d#e. (Or https://b.example/x), http://c.example";
  expect(partsOf(says, PINS)).toEqual([
    { text: "See " },
    { link: "https://a.example/b?c=[1]&d#e" },
    { text: ". (Or " },
    { link: "https://b.example/x" },
    { text: "), http://c.example" },
  ]);
  for (const evil of ["javascript:alert(1)", "https://", "data:text/html,x", "HTTPS://a.example"]) {
    expect(partsOf(evil, PINS)).toEqual([{ text: evil }]);
  }
  expect(partsOf(`https://a.example/"onclick="x`, PINS)[0]).toEqual({ link: "https://a.example/" });
});
it("says it in one line, with the names of the boxes", () => {
  expect(lineOf("  Make [1]\n\n like   [2] and [3] ", PINS)).toBe("Make Dragon like [2] and [3]");
});
it("calls a thread by its first words", () => {
  expect(firstWords("\n Make these alike \nand then some more")).toBe("Make these alike");
  const long = firstWords(
    "One two three four five six seven eight nine ten eleven twelve thirteen",
  );
  expect(long).toBe("One two three four five six seven eight nine ten eleven…");
  // Without any room between words, or with letters that take two places each.
  expect([...firstWords("猫".repeat(80))]).toHaveLength(61);
  expect(firstWords("🧦".repeat(80))).toBe(`${"🧦".repeat(60)}…`);
});
