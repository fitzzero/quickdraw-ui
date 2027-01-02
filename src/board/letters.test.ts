import { expect, it } from "vitest";
import { MEANS, pageOf } from "#board/fixture";
import { layPage, type Means, numberOf } from "#board/lay";
import { linesOf, newRuler, type Widths } from "#board/letters";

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

it("breaks words that stand in no box", () => {
  const says = "A sentence on the board";
  const found = linesOf(says, (text) => text.length * 10, 120);
  expect(found.map(({ from, to, wide }) => [says.slice(from, to), wide])).toEqual([
    ["A sentence", 100],
    ["on the board", 120],
  ]);
});

it("breaks a line where the words say so, and leaves an empty one", () => {
  expect(lines("one\ntwo", 300)).toEqual(["one", "two"]);
  expect(lines("one\n\ntwo", 300)).toEqual(["one", "", "two"]);
});

it("breaks behind a hyphen, and behind the question mark of a web address", () => {
  expect(lines("well-known", 60)).toEqual(["well-", "known"]);
  expect(lines("-5 to -1", 50)).toEqual(["-5 to", "-1"]);
  expect(lines("a.example/map?view=3", 150)).toEqual(["a.example/map?", "view=3"]);
  expect(lines("no way?!", 70)).toEqual(["no", "way?!"]);
});

it("breaks behind every sign of Chinese and Japanese, but for some marks", () => {
  expect(lines("雨がやんだら猫が戻る", 40)).toEqual(["雨がやん", "だら猫が", "戻る"]);
  // No line begins with 、or 」or 。and none ends with 「.
  expect(lines("雨がやんだら、猫が「戻る」。", 50)).toEqual([
    "雨がやんだ",
    "ら、猫が",
    "「戻る」。",
  ]);
  expect(lines("。「", 100)).toEqual(["。「"]);
});

it("breaks a word anywhere when it's longer than a whole line", () => {
  expect(lines("see harbourpicnic now", 50)).toEqual(["see", "harbo", "urpic", "nic", "now"]);
  // At least one letter goes into each line.
  expect(lines("abc", 5)).toEqual(["a", "b", "c"]);
});

/** One text in a box that is made for it, so it has just the room that its words need. */
function inRow(says: string, widths: Widths): { wide: number; lines: number } {
  const { tree } = pageOf(`Page: screen\n  Bar: row, middle\n    Text: text "${says}", rest`);
  const ruler = newRuler(widths);
  const { page, part } = layPage(tree, "Page", { ...MEANS, ruler });
  const at = numberOf(page, "Page.Bar.Text");
  return { wide: ruler.wide(part, at), lines: ruler.linesOf(part, at).length };
}

it("knows how wide words are in one piece, whatever room they have", () => {
  expect(inRow("one two", (text) => text.length * 10)).toEqual({ wide: 70, lines: 1 });
  // What takes the rest gets it in 64ths of a pixel, and that's a bit less than these need.
  const wide = expect.closeTo(70.091) as number;
  expect(inRow("one two", (text) => text.length * 10.013)).toEqual({ wide, lines: 1 });
});

it("measures a word together with the one before it, because that can pull it closer", () => {
  const pulled: Widths = (text) => text.length * 10 - (text.match(/\S \S/g)?.length ?? 0);
  expect(inRow("one two three", pulled)).toEqual({ wide: 128, lines: 1 });
});

it("clamps lines to 1 or up to N, ends overflowing lines with ellipsis, and keeps intrinsic height", () => {
  const tens = (text: string): number => [...text].length * 10;
  // 1 line overflows horizontally and trims to leave room for "…".
  const one = linesOf("Weekend trip to the lighthouse", tens, 120, 1);
  expect(one).toEqual([{ from: 0, to: 11, wide: 120, hasEllipsis: true }]);
  expect("Weekend trip to the lighthouse".slice(one[0]?.from, one[0]?.to)).toBe("Weekend tri");
  // 1 line with explicit newline caps at the first line and appends "…".
  const nl = linesOf("First\nSecond", tens, 300, 1);
  expect(nl).toEqual([{ from: 0, to: 5, wide: 60, hasEllipsis: true }]);
  // 1 line that fits stays plain with no ellipsis.
  expect(linesOf("Short", tens, 100, 1)).toEqual([{ from: 0, to: 5, wide: 50 }]);
  // Up to 3 lines keeps intrinsic height (1 line for "Hi").
  expect(linesOf("Hi", tens, 100, 3)).toEqual([{ from: 0, to: 2, wide: 20 }]);
  // Up to 2 lines overflowing 3 lines caps at 2 and ellipsizes the second.
  const two = linesOf("one two three four five", tens, 80, 2);
  expect(two).toHaveLength(2);
  expect(two[1]?.hasEllipsis).toBe(true);
  // Grapheme boundaries: never splits a surrogate-pair emoji.
  const emoji = "a 🏠 b c";
  const cut = linesOf(emoji, (t) => [...new Intl.Segmenter().segment(t)].length * 10, 40, 1);
  expect(cut[0]?.hasEllipsis).toBe(true);
  const kept = emoji.slice(cut[0]?.from, cut[0]?.to);
  expect(kept).toBe("a 🏠");
  expect(/[\uD800-\uDFFF]/.test(kept.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ""))).toBe(false);
});
