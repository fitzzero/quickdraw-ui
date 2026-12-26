// A line of words on its own can look different than in its text: a comma between two Arabic words
// belongs to them, but alone at the end of a line it goes to the other side. An invisible mark
// tells the canvas what the text around the line would.

const RIGHT_TO_LEFT = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
const LETTER = /\p{L}/u;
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
/** What belongs to neither side goes where the letters around it go, when those agree. */
function markAt(words: string, at: number, isRtl: boolean): string {
  const before = sideOf([...words.slice(0, at)].reverse());
  const after = sideOf(words.slice(at));
  const isUsual = before === (isRtl ? "right" : "left");
  return before && before === after && !isUsual ? MARKS[before] : "";
}

/** The line from one letter to another, so that it looks as it does in its text. */
export function inContext(words: string, from: number, to: number, isRtl: boolean): string {
  const line = words.slice(from, to);
  return RIGHT_TO_LEFT.test(words)
    ? `${markAt(words, from, isRtl)}${line}${markAt(words, to, isRtl)}`
    : line;
}
