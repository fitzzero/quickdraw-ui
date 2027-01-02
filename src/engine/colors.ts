// Which colors a box has right now, and whether one sees more of it than its words. The HTML of a page asks that as well, and
// nothing in here draws. So it doesn't stand with what does (`src/engine/part.ts`), because that only comes behind the page.
import { isOff, isOn, isWrong, type Part } from "#engine/given";
import { type Cell, hasCheck, isEntry, isSlider } from "#engine/page";
import type { Paint } from "#engine/shape";

/** When nobody can use it, or when it's on, it has other colors. And when something is wrong with it, a thicker edge as well. */
export function colorsOf(
  part: Part,
  cell: Cell,
): Pick<Cell["look"], "fill" | "edge" | "ink" | "line"> {
  const { given } = part;
  const { at, look } = cell;
  if (isOff(cell, given[at])) {
    return { ...look.off, line: look.line };
  }
  const isTurned = isOn(cell, given[at], part);
  if ((isEntry(cell) || (hasCheck(cell) && !cell.sign)) && isWrong(given[at])) {
    return isTurned ? { ...look.on, edge: look.wrong.edge, line: look.wrong.line } : look.wrong;
  }
  return isTurned ? { ...look.on, line: look.line } : look;
}
/** The last byte of a color says how much of it one sees. */
export const canSee = ({ fill, edge = 0, line = 0 }: Paint): boolean =>
  fill % 256 > 0 || (line > 0 && edge % 256 > 0);
/** Whether one sees more of a box right now than what stands in it. */
export const hasBox = (part: Part, cell: Cell): boolean =>
  canSee({ ...colorsOf(part, cell), place: 0 });
/**
 * Whether it keeps a hand from what lies behind the page. A word that code has placed belongs to what is drawn there, also when it has
 * a fill. And one pulls a slider in all of its box, although one only sees a line.
 */
export const isInTheWay = (part: Part, cell: Cell): boolean =>
  isSlider(cell) || (hasBox(part, cell) && !(cell.box.placed && cell.box.kind === "text"));
