// What somebody hears who can't see the page: what a box is called, and which boxes say nothing at all. A drawing has a name
// for each box, and that helps where its words are only a sign, such as ☰. Every player asks here, and whatever watches a page.
import { isPicture } from "#bones/place";
import { isMistake, isUsed, looksLikeField, speaks } from "#bones/tree";
import { handsOf, newPart, type Part, rowsOf, take } from "#engine/given";
import { type Cell, type Cells, isLifted } from "#engine/page";
import { sketchOf } from "#engine/sketch";

/** Whether there's anything to hear in these words. Without a letter or a number, one only hears what a sign looks like. */
export const isSpoken = (words = ""): boolean => /[\p{L}\p{N}]/u.test(words.replaceAll("ℹ", ""));
/** Whether a name only says what a box is, and not what it's for. A board gives such a name to each new box. */
export const isPlainName = (name: string): boolean =>
  name === "" ||
  /^(box|row|column|table|screen|button|link|text|title|picture|image|icon|field|choice|toggle|switch|model)( ?\d+)?$/i.test(
    name,
  );

/** Whether a text is the label of its field: it stands before that, and it isn't there only while something is wrong. */
export const isLabel = ({ at, field = -1, box }: Cell): boolean => at < field && !isMistake(box);
/** The texts for a field that say something right now: its labels, and all others, such as a hint or what is wrong with it. */
export function textsFor(
  { list: { cells }, isThere, words }: Part,
  { texts = [] }: Cell,
): readonly [labels: readonly Cell[], others: readonly Cell[]] {
  const all = texts
    .filter((at) => isThere[at] === true && isSpoken(words[at]))
    .map((at) => cells[at] as Cell);
  return [all.filter(isLabel), all.filter((one) => !isLabel(one))];
}
/** Whether a label says right now what a field, a choice or a switch is for. Then nobody asks that one for words of its own. */
export const hasLabel = (part: Part, cell: Cell): boolean =>
  cell.texts !== undefined && textsFor(part, cell)[0].length > 0;
/** What a box is called: as code says, or by its label, or by its own words, or else as in the drawing. */
export function heardName(part: Part, cell: Cell): string {
  const { at, box, texts } = cell;
  const [own, labels] = [part.words[at] ?? "", texts ? textsFor(part, cell)[0] : []];
  const { called = own } = handsOf(part.given[at]);
  if (labels.length > 0 && called === own) {
    // The words of a field are only an example of what stands there, and those of a choice ask for it.
    const more = !looksLikeField(box.kind) && isSpoken(own) ? [own] : [];
    return [...labels.map((one) => part.words[one.at]), ...more].join(" ");
  }
  return isSpoken(called) ? called : box.name;
}
/** Whether what stands in a box says something. Then nobody has to say it for the box once more. */
export const isToldInside = ({ list, isThere, words }: Part, { at, end }: Cell): boolean =>
  list.cells
    .slice(at + 1, end)
    .some((one) => isThere[one.at] && (one.rows ? hasWords(one.rows) : isSpoken(words[one.at])));

/**
 * Whether nobody hears of a box: of a sign in the drawing that stands there alone, of a picture whose name says nothing or
 * stands right beside it, and of small boxes that only show how much there is of something. What somebody can use is never one
 * of them.
 */
export function isMute(part: Part, cell: Cell): boolean {
  const { at, box, holds, rows } = cell;
  if (rows) {
    return !hasWords(rows) && !isPressed(part, cell);
  }
  if (holds || isUsed(box.kind) || canPress(part.given[at]) || tells(part, cell)) {
    return false;
  }
  const words = part.words[at] ?? "";
  if (isPicture(box.kind)) {
    // One that somebody has drawn can say something, as a green dot does that is called "Online".
    return words.trim() === "" ? isPlainName(box.name) : isBesideName(part, cell, words.trim());
  }
  // One that code gives is what somebody has written, such as a message that is nothing but 👍.
  return (
    words.trim() !== "" && words === box.words && !isSpoken(words) && !isBesideNumber(part, cell)
  );
}
/** Signs that say something about a number: "42 €", "87 %", "3 / 5" and "+ 12". Alone, they say as little as any other. */
const UNIT = /[\p{Sc}%‰°+−±×÷=≈≤≥/]/u;
export const isUnit = ({ words = "" }: Cell["box"]): boolean =>
  UNIT.test(words) && !isSpoken(words);
const isBesideNumber = (part: Part, cell: Cell): boolean =>
  isUnit(cell.box) && wordsBeside(part, cell).some((words) => /\p{N}/u.test(words));
/** What code draws there can have all of it in words as well, such as a table. */
const tells = (part: Part, cell: Cell): boolean => sketchOf(part, cell)?.table !== undefined;
const canPress = (given: unknown): boolean => typeof handsOf(given).onPress === "function";
/** Whether a row can have anything to say. */
const hasWords = ({ cells }: Cells): boolean =>
  cells.some(
    ({ box, rows }) =>
      speaks(box.kind) ||
      box.words !== undefined ||
      isPicture(box.kind) ||
      (rows !== undefined && hasWords(rows)),
  );
/**
 * Whether somebody can press one of the rows, or something in them. Only asked for those without any words, and nothing else
 * gives it away. What a row shows only comes from its item and from what all rows share. So as long as those stay the same,
 * nobody has to ask again.
 */
function isPressed(part: Part, cell: Cell): boolean {
  const { rows } = cell;
  const { items = [], row, shared } = rowsOf(part, cell) ?? {};
  const known = pressed.get(items);
  if (!rows || !row || (known && known.shared === shared)) {
    return known?.is === true;
  }
  const is = items.some((item) => {
    const one = newPart(rows);
    try {
      take(one, row(item as never, shared as never));
    } catch {
      // An item that nobody has expected. The page says so where it makes that row.
      return true;
    }
    return rows.cells.some((kid) => canPress(one.given[kid.at]) || isPressed(one, kid));
  });
  pressed.set(items, { shared, is });
  return is;
}
const pressed = new WeakMap<object, { readonly shared: unknown; readonly is: boolean }>();
/** Whether the box before a picture or behind it says the same: itself, or by a text in it. */
const isBesideName = (part: Part, cell: Cell, says: string): boolean =>
  wordsBeside(part, cell).includes(says);
/** All words in the box before this one, and in the one behind it. */
function wordsBeside({ list: { cells }, isThere, words }: Part, cell: Cell): readonly string[] {
  const all = cells.filter((one) => one.up === cell.up && isThere[one.at] && !isLifted(one));
  const at = all.indexOf(cell);
  return [all[at - 1], all[at + 1]].flatMap((one) =>
    cells
      .slice(one?.at ?? 0, one?.end ?? 0)
      .flatMap((kid) =>
        isThere[kid.at] && !isPicture(kid.box.kind) ? [words[kid.at]?.trim() ?? ""] : [],
      ),
  );
}
