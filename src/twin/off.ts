// When nobody can use a box, or something is wrong with it, as a selector: for the style sheets of the twin, and for those of a look.
import { isSearchChoice, looksLikeField } from "#bones/tree";
import { type Cell, hasCheck, isChoice, isHollow, isSlider } from "#engine/page";

/** A field says it in two ways, because one that code has turned off keeps the focus (`WAITING` in src/twin/says.ts). */
const FIELD = ":is(:disabled,[aria-disabled=true])";
/** This goes behind the selector of the box. A field can stand one step inside of its box, and a choice and a slider always do. */
export function offOf(cell: Cell): string {
  const { kind } = cell.box;
  if (hasCheck(cell)) {
    return ":has(>.e:disabled)";
  }
  if (looksLikeField(kind) && !cell.rows) {
    return isSearchChoice(cell.box) && cell.box.several
      ? `:has(.ci${FIELD})`
      : isHollow(cell)
        ? `:has(>${FIELD})`
        : FIELD;
  }
  if (isSlider(cell)) {
    return ":has(>:disabled)";
  }
  return kind === "link" ? "[aria-disabled=true]" : ":disabled";
}
/** Something is wrong with what somebody has typed there, or with how a switch stands. This goes behind the selector of the box as well. */
export const wrongOf = (cell: Cell): string =>
  isSearchChoice(cell.box) && cell.box.several
    ? `:has(.ci${WRONG})`
    : isHollow(cell) || hasCheck(cell)
      ? `:has(>${WRONG})`
      : WRONG;
export const WRONG = "[aria-invalid=true]";
/** The hint in a field or a choice, behind the selector of its box. */
export const hintOf = (field: string, cell: Cell): string =>
  isChoice(cell) && !isSearchChoice(cell.box)
    ? `${field} ${EMPTY}`
    : cell.picks
      ? `${field} ${HINT}`
      : `${field}${isHollow(cell) ? " " : ""}::placeholder`;
/** What lies on a day, a time or a color as long as nothing is chosen (picked.ts). */
export const HINT = "[data-reads~=hint]+.p>span";
/** A choice in which nothing is chosen. For the browser, its hint is one more entry, and that one is. */
export const EMPTY = 'select:has(>[value=""]:checked)';
/**
 * While somebody presses something in a box, only that is held down. A browser also says so of words, and pressing those
 * presses the box. As long as there is nothing else in it that one can press, the box is a button.
 */
export const ITSELF =
  ":is([role=button],:not(:has(:is(button,a,input,textarea,select,[data-press]):active)))";
