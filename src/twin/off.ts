// When nobody can use a box, or something is wrong with it, as a selector: for the style sheets of the twin, and for those of a look.
import { type Cell, isHollow } from "#engine/page";

/** A field says it in two ways, because one that code has turned off keeps the focus (`WAITING` in src/twin/says.ts). */
const FIELD = ":is(:disabled,[aria-disabled=true])";
/** This goes behind the selector of the box. A field can stand one step inside of its box. */
export function offOf(cell: Cell): string {
  const { kind } = cell.box;
  if (kind === "field") {
    return isHollow(cell) ? `:has(>${FIELD})` : FIELD;
  }
  return kind === "link" ? "[aria-disabled=true]" : ":disabled";
}
/** Something is wrong with what somebody has typed there, or with how a switch stands. This goes behind the selector of the box as well. */
export const wrongOf = (cell: Cell): string => (isHollow(cell) ? `:has(>${WRONG})` : WRONG);
export const WRONG = "[aria-invalid=true]";
/** The hint in a field, behind the selector of its box. */
export const hintOf = (field: string, cell: Cell): string =>
  `${field}${isHollow(cell) ? " " : ""}::placeholder`;
/**
 * While somebody presses something in a box, only that is held down. A browser also says so of words, and pressing those
 * presses the box. As long as there is nothing else in it that one can press, the box is a button.
 */
export const ITSELF =
  ":is([role=button],:not(:has(:is(button,a,input,textarea,[data-press]):active)))";
