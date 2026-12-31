// What there is to choose from, as code gives it. That can come from a server, so it can be anything.
import { expect, it } from "vitest";
import {
  boardOptionsOf,
  chosenAt,
  chosenIdsIn,
  hasOptions,
  openRowsOf,
  optionsIn,
  toggledIds,
} from "#engine/options";

const given = (value: unknown, ...options: readonly unknown[]): object => ({ value, options });
const sizes = given("m", "s", { id: "m", says: "Medium" }, 40);

it("reads a text, a number, and one with an id and words", () => {
  expect(optionsIn(sizes)).toEqual([
    { id: "s", says: "s" },
    { id: "m", says: "Medium" },
    { id: 40, says: "40" },
  ]);
  expect(chosenAt(sizes)).toBe(1);
  expect(chosenAt({ ...sizes, value: 40 })).toBe(2);
});

it("knows that nothing is chosen, also when code calls no option so", () => {
  // A text isn't the number that looks the same, and no app means a whole option by its value.
  for (const value of ["40", "xl", "Medium", "", null, undefined, { id: "m" }, Number.NaN]) {
    expect(chosenAt({ ...sizes, value }), String(value)).toBe(-1);
  }
});

it("leaves out whatever is no option, and calls one without words by its id", () => {
  const odd = given("xs", null, ["s"], {}, { id: null }, { id: "l", says: 3 }, true, { id: "xs" });
  expect(optionsIn(odd)).toEqual([
    { id: "l", says: "l" },
    { id: "xs", says: "xs" },
  ]);
  // It's counted among those that one sees.
  expect(chosenAt(odd)).toBe(1);
  expect(chosenAt({ ...odd, value: undefined })).toBe(-1);
  expect(chosenAt({ ...odd, value: null })).toBe(-1);
});

it("shows words in one line, as a browser does", () => {
  const long = given(
    "a",
    { id: "a", says: "  North\n\tRhine\u00A0 " },
    { id: "b", says: " \n " },
    { id: "c  c", says: "" },
    { id: "d", says: "One  two" },
  );
  // A blank that keeps two words together stays.
  const words = ["North Rhine\u00A0", "b", "c c", "One two"];
  expect(optionsIn(long).map(({ says }) => says)).toEqual(words);
  expect(optionsIn(long)[2]?.id).toBe("c  c");
});

it("knows whether there is anything to choose from, whatever stands there instead", () => {
  const nothing = [undefined, null, "s", () => undefined, {}, { options: { s: "Small" } }];
  for (const one of [...nothing, given("s"), given("s", null, {}, { says: "Small" })]) {
    expect([hasOptions(one), optionsIn(one), chosenAt(one)]).toEqual([false, [], -1]);
  }
  expect(hasOptions(sizes)).toBe(true);
  expect(hasOptions(given(null, null, 0))).toBe(true);
});

it("keeps chosen ids in option order for multi-choice and caches open-choice rows", () => {
  const multi = { value: [40, "s", "missing"], options: ["s", { id: "m", says: "Medium" }, 40] };
  expect(chosenIdsIn(multi)).toEqual(["s", 40]);
  expect(toggledIds(multi, "m")).toEqual(["s", "m", 40]);
  expect(toggledIds(multi, "s")).toEqual([40]);
  expect(boardOptionsOf({ words: "S", moreWords: ["M"] })).toEqual([
    { id: 0, says: "S" },
    { id: 1, says: "M" },
  ]);
  expect(boardOptionsOf({}).map(({ says }) => says)).toEqual(["First", "Second", "Third"]);
  const box = { name: "Extras", kind: "choice" as const, several: true as const };
  expect(openRowsOf(box, multi)).toBe(openRowsOf(box, multi));
});
