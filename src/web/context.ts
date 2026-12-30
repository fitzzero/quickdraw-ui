// A line of words on its own can look different than in its text: a comma between two Arabic words
// belongs to them, but alone at the end of a line it goes to the other side. An invisible mark
// tells the canvas what the text around the line would.

export const RIGHT_TO_LEFT = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
const LETTER = /\p{L}/u;
/** A number comes next, before any letter. */
const NUMBER = /^[^\p{L}\p{N}]*\p{N}/u;
const MARKS = { left: "\u200e", right: "\u200f" };

/** From which side the first letter there is read. A comma or a number has no side of its own. */
function sideOf(letters: Iterable<string>): "left" | "right" | undefined {
  for (const letter of letters) {
    if (LETTER.test(letter)) {
      return RIGHT_TO_LEFT.test(letter) ? "right" : "left";
    }
  }
  return undefined;
}
/** The letters before a place, the nearest one first. A line can have a thousand pieces, and nobody copies all of it for each of them. */
function* backFrom(words: string, at: number): Generator<string> {
  for (let [from, to] = [at, at]; to > 0; to = from) {
    from = to - ((words.codePointAt(to - 2) ?? 0) > 0xffff ? 2 : 1);
    yield words.slice(from, to);
  }
}
/** What belongs to neither side goes where the letters around it go, when those agree. */
function markAt(words: string, at: number, isRtl: boolean): string {
  const before = sideOf(backFrom(words, at));
  // A number is read with the letters before it.
  const behind = words.slice(at);
  const after = NUMBER.test(behind) ? before : sideOf(behind);
  const isUsual = before === (isRtl ? "right" : "left");
  return before && before === after && !isUsual ? MARKS[before] : "";
}

/**
 * The line from one letter to another, so that it looks as it does in its text. What stands above or below in lines of
 * their own has no say in that.
 */
export function inContext(words: string, from: number, to: number, isRtl: boolean): string {
  const line = words.slice(from, to);
  const start = from === 0 ? 0 : words.lastIndexOf("\n", from - 1) + 1;
  const end = words.indexOf("\n", to);
  const own = words.slice(start, end < 0 ? words.length : end);
  return RIGHT_TO_LEFT.test(own)
    ? `${markAt(own, from - start, isRtl)}${line}${markAt(own, to - start, isRtl)}`
    : line;
}
