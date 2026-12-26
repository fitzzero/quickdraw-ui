import { expect, it } from "vitest";
import { MEANS, pageOf } from "#board/fixture";
import { layPage, type Means, numberOf } from "#board/lay";
import { newRuler } from "#board/letters";

/** Every letter is 10 pixels wide, so that a test can count in its head. */
const TENS: Means = { ...MEANS, ruler: newRuler((text) => [...text].length * 10) };
/** The lines in which these words stand, in a text that is so wide. */
function lines(words: string, wide: number): readonly string[] {
  const { tree } = pageOf(`Page: screen, 390 x 844\n  Text: text, ${wide} wide`);
  const [page] = tree.boxes;
  const inside = (page?.inside ?? []).map((box) => ({ ...box, words }));
  const laid = layPage({ boxes: [{ name: "Page", ...page, inside }], arrows: [] }, "Page", TENS);
  const at = numberOf(laid.page, "Page.Text");
  const found = TENS.ruler.linesOf(laid.part, at);
  // As high as its lines, and each of them is as wide as its letters.
  expect(laid.part.h[at]).toBe(found.length * 22);
  return found.map(({ from, to, wide: own }) => {
    expect(own).toBe(words.slice(from, to).length * 10);
    return words.slice(from, to);
  });
}

it("breaks a line where there is no more room, and the space there takes none", () => {
  expect(lines("one two three", 80)).toEqual(["one two", "three"]);
  expect(lines("one two three", 70)).toEqual(["one two", "three"]);
  expect(lines("one two three", 60)).toEqual(["one", "two", "three"]);
  expect(lines("one two three", 130)).toEqual(["one two three"]);
});

it("breaks a line where the words say so, and leaves an empty one", () => {
  expect(lines("one\ntwo", 300)).toEqual(["one", "two"]);
  expect(lines("one\n\ntwo", 300)).toEqual(["one", "", "two"]);
});

it("breaks behind a hyphen, and in Chinese and Japanese behind every sign", () => {
  expect(lines("well-known", 60)).toEqual(["well-", "known"]);
  expect(lines("雨がやんだら猫が戻る", 40)).toEqual(["雨がやん", "だら猫が", "戻る"]);
});

it("breaks a word anywhere when it's longer than a whole line", () => {
  expect(lines("see harbourpicnic now", 50)).toEqual(["see", "harbo", "urpic", "nic", "now"]);
  // At least one letter goes into each line.
  expect(lines("abc", 5)).toEqual(["a", "b", "c"]);
});

it("knows how wide words are in one piece, whatever room they have", () => {
  const { page, part } = pageOf(`Page: screen, 390 x 844\n  Row: row\n    Text: text "one two"`);
  const at = numberOf(page, "Page.Row.Text");
  expect(TENS.ruler.wide(part, at)).toBe(70);
});
