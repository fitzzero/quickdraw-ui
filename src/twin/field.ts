// What a field says to a browser beside its words, and what the texts say that are for it. A browser does a lot with that by itself:
// it shows the right keys on a phone, fills in what it knows, and is in the field as soon as somebody presses its label.
import { aboutTaking, isSecret } from "#bones/takes";
import { isOpenChoice } from "#bones/tree";
import { handsOf, isWrong, type Part, typedIn } from "#engine/given";
import { isLabel, isSpoken, textsFor } from "#engine/heard";
import { type Cell, type Cells, isRolling } from "#engine/page";
import { colorIn, isPressed, NO_COLOR, readsAt } from "#twin/picked";
import type { Attributes } from "#twin/says";

export { isPressed, readHtml } from "#twin/picked";

/** By this, one element can name another one. In the rows of a list, each row has its own. */
export const idIn = ({ key }: Pick<Part, "key">, id: number): string =>
  key === "" ? `qd-${id}` : `qd-${id}-${key}`;

const EXACTLY: Attributes = { autocapitalize: "none", autocorrect: "off", spellcheck: "false" };
/** What somebody types into a field. That never changes while a page runs. */
export function typingOf({ cells }: Cells, cell: Cell): Attributes {
  const { takes } = cell.box;
  if (!takes) {
    return isRolling(cell) ? {} : { autocomplete: "off" };
  }
  const { fills, inLines = fills, keys, spells, files } = aboutTaking(takes);
  // Whoever signs in with their address has a password for that, and a browser wants to know which of the two is which.
  const next = cells.find(({ at, box }) => at > cell.at && box.kind === "field");
  const isLogin = takes === "email" && next?.box.takes === "password";
  return {
    autocomplete: isLogin ? "username" : isRolling(cell) ? inLines : fills,
    inputmode: keys,
    // A phone offers its camera for that. In its window, a browser shows nothing else, but whatever somebody drops still gets through.
    accept: files === "any" ? undefined : files,
    ...(spells === "capitals" && { autocapitalize: "words" }),
    ...(spells === "exactly" && EXACTLY),
  };
}
/**
 * What stands in a field at the beginning. From then on, a browser takes that from somewhere else. A password never stands in the HTML. And
 * only a build says of a day or a time that it's one. Whoever runs the page does that when there is time for it (src/web/picked.ts).
 */
export function valueOf({ given }: Part, cell: Cell, isAhead = false): Attributes {
  const { box, picks } = cell;
  const value = typedIn(cell, given[cell.at]);
  if (!picks) {
    return { value: isSecret(box.takes) ? undefined : value || undefined };
  }
  const isColor = picks === "color";
  return {
    type: isAhead || isPressed(picks) ? picks : undefined,
    value: (isColor ? (colorIn(value) ?? NO_COLOR) : value) || undefined,
    "data-reads": readsAt(cell, value),
  };
}
/** Otherwise Chrome lets somebody type a year with six digits, and no calendar knows that one. */
const LAST_DAY = "9999-12-31";
/** With an empty one, somebody could type any year again. */
const limitOf = (limit: string | number | undefined): string | undefined =>
  limit === undefined || limit === "" ? undefined : `${limit}`;
/** What can change about a field while a page runs, beside its words and whether somebody can type. */
export function fieldNow({ given }: Part, { at, box: { takes }, picks }: Cell): Attributes {
  const { onEnter, shown, least, most, several } = handsOf(given[at]);
  const enter = takes && aboutTaking(takes).enter;
  return {
    ...(isSecret(takes) && { type: shown === true ? "text" : "password" }),
    ...{ min: limitOf(least), max: limitOf(most) ?? (picks === "date" ? LAST_DAY : undefined) },
    ...(picks === "file" && { multiple: several === true ? "" : undefined }),
    // On a phone, some keyboards would only go on to the next field.
    enterkeyhint: enter ?? (onEnter && "go"),
    ...wrongIn(given[at]),
  };
}
/** Whether something is wrong with it, for whoever can't see that. */
export const wrongIn = (given: unknown): Attributes => ({
  "aria-invalid": isWrong(given) ? "true" : undefined,
});

/** Which texts say what a field, a choice, a slider or a switch is for, and what else there is to say about it. */
export function toldBy(part: Part, cell: Cell): Attributes {
  const { id, at, box, texts } = cell;
  if (!texts) {
    return {};
  }
  const [labels, others] = textsFor(part, cell);
  const idsOf = (all: readonly Cell[]): string | undefined =>
    all.map((one) => idIn(part, one.id)).join(" ") || undefined;
  const own = isSpoken(part.words[at]) ? [cell] : [];
  return {
    id: idIn(part, id),
    // A field has the name of its label by itself. But a switch is a button, and an open choice is a group.
    "aria-labelledby":
      labels.length > 0
        ? isOpenChoice(box)
          ? idsOf(labels)
          : box.kind === "toggle"
            ? idsOf([...labels, ...own])
            : undefined
        : undefined,
    "aria-describedby": idsOf(others),
  };
}
/** What such a text says itself. A label that isn't there names nobody, or one would hear it all the same. */
export function meantFor(part: Part, cell: Cell): Attributes {
  const { id, at, field } = cell;
  if (field === undefined) {
    return {};
  }
  const own = part.list.cells[field] as Cell;
  const isNow = part.isThere[at] === true && isLabel(cell) && !isOpenChoice(own.box);
  return { id: idIn(part, id), for: isNow ? idIn(part, own.id) : undefined };
}
