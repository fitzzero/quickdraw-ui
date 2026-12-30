// Why a box stays blank, why nobody can use it, or why none of its words stands out: because of what code gives to it, or forgets. The
// compiler refuses most of that. But a dev server asks none, and a server can send something else than its type says. Only what watches a
// page loads this.
import type { Needed, Own } from "#bones/needs";
import { isMistake, isUsed } from "#bones/tree";
import { handsOf, isMarked, isObject, type Part, placeIn } from "#engine/given";
import { isLinked } from "#engine/linked";
import type { OwnWords } from "#engine/marks";
import { canSort, type Cell } from "#engine/page";
import { tableKit } from "#engine/table-kit";

/** The word `table` brings that along, and a drawing that comes as a text has none. */
const LOOSE =
  "its rows don't line up, because nobody has brought along what a table needs. Take its drawing from `drawing({ … })`, or show it with `tryPage`. And an app may only have one copy of this package";
const UNSORTED =
  "nobody sees that the rows are sorted by it, because only a box in the head of a table can say that";
const BARE =
  "one sees no rows, because code gives a bare array. Write `each(items, (item) => ({ … }))`";
const ALONE =
  'nobody can press it, because a link with an address goes among other words: `words("See ", link("the plan", "/plans/7"))`. Alone, it\'s a `link` in the drawing';
/** What nobody can do without these. */
const WITHOUT: Readonly<Partial<Record<Own, string>>> = {
  onPress: "nobody can press it",
  onToggle: "nobody can turn it",
  onType: "nobody can type in it",
  to: "it leads nowhere",
  value: "nobody sees what they type",
};

/**
 * Nothing comes back when all is well. That's also so while a page waits for its data: a list has no items then, what belongs to
 * another state isn't there, and any value of the page can be `undefined`. For a row the data has come, so there that's a mistake.
 */
export function whyBlank(part: Part, cell: Cell): string | undefined {
  const { list, given, isThere } = part;
  const { at, up, rows, needed, box } = cell;
  if (box.table && !tableKit().boxes) {
    return LOOSE;
  }
  // A list without rows isn't there either, so for that the box around it counts.
  if (!needed || !asks(needed) || isThere[rows ? up : at] !== true) {
    return undefined;
  }
  const value = given[at];
  if (value === undefined) {
    return whyNothing(part, cell, !("screen" in list));
  }
  if (rows) {
    return Array.isArray(value) ? BARE : undefined;
  }
  const isLost = handsOf(value).sorted !== undefined && !canSort(cell);
  return (
    whyNoText(cell, needed, value) ??
    whatLacks(cell, needed, value) ??
    whyUnsaid(part, cell, value) ??
    (isLost ? UNSORTED : undefined)
  );
}
const asks = ({ isOptional, group, own, states, inside }: Needed): boolean =>
  !isOptional && (group === "rows" || own.length + states.length + inside.length > 0);

function whyNothing({ list, values }: Part, { at, box }: Cell, isRow: boolean): string | undefined {
  const so = isUsed(box.kind) ? "nobody can use it" : "it stays blank";
  const why = `${so}, because code gives nothing for it.`;
  if (at === 0) {
    return `${why} ${isRow ? "The function that `each` gets has to give something back" : "`fill` needs an object with its values"}`;
  }
  const [object, name] = placeIn(list, values, at);
  // Without the object around it, that one is the mistake. And on a page, `undefined` says that a value is on its way.
  const isMeant = !isObject(object) || (name in object && !isRow);
  return isMeant ? undefined : `${why} ${isRow ? "Each row" : "`fill`"} needs \`${name}\``;
}
/** Why none of these words stands out, or why a link in them is none. */
function whyPlain({ box, isInUsed }: Cell, { hasLinks }: OwnWords): string | undefined {
  if (isUsed(box.kind)) {
    return `none of its words stands out, because a ${box.kind} is one thing. Only words that one reads can do that`;
  }
  return isInUsed && hasLinks
    ? "nobody can press a link in its words, because it stands in a button or a link, and that's one thing"
    : undefined;
}
function whyNoText(cell: Cell, { own }: Needed, value: unknown): string | undefined {
  const { box } = cell;
  const says = isObject(value) ? value["says"] : own[0] === "says" ? value : undefined;
  if (!isUsed(box.kind) && (isLinked(value) || isLinked(says))) {
    return ALONE;
  }
  const words = isMarked(value) ? value : says;
  if (isMarked(words)) {
    return whyPlain(cell, words);
  }
  if (says !== undefined && typeof says !== "string") {
    return `it stays blank, because its words are ${kindOf(says)}. Give it text, such as \`\${count}\``;
  }
  const typed: unknown = own.includes("value") ? handsOf(value).value : undefined;
  return typed === undefined || typeof typed === "string"
    ? undefined
    : `nobody can type in it, because its \`value\` is ${kindOf(typed)}. Give it text, such as \`\${count}\``;
}
/** Why nobody gets to know what is wrong with a field, although code says it. */
function whyUnsaid({ list }: Part, { box, texts = [] }: Cell, value: unknown): string | undefined {
  const wrong: unknown = handsOf(value).wrong ?? false;
  if (typeof wrong !== "string") {
    return typeof wrong === "boolean"
      ? undefined
      : `${UNSAID} its \`wrong\` is ${kindOf(wrong)}. Give it text, or \`true\``;
  }
  const hasText = texts.some((at) => isMistake((list.cells[at] as Cell).box));
  return hasText || wrong.trim() === ""
    ? undefined
    : `${UNSAID} no text in the drawing is there for that, such as \`text("…").for("${box.name}").onlyIn("wrong")\``;
}
const UNSAID = "nobody gets to know what is wrong with it, because";
function kindOf(value: unknown): string {
  if (value === null) {
    return "null";
  }
  const kind = Array.isArray(value) ? "array" : typeof value;
  return `${/^[aeiou]/.test(kind) ? "an" : "a"} ${kind}`;
}
function whatLacks({ box }: Cell, { own, states }: Needed, value: unknown): string | undefined {
  const hands = handsOf(value) as Readonly<Partial<Record<Own | "is", unknown>>>;
  const lost = own.find((name) => WITHOUT[name] !== undefined && hands[name] === undefined);
  if (lost !== undefined) {
    const isMeant = lost.startsWith("on") ? `. If that's meant so, write \`${lost}: null\`` : "";
    return `without \`${lost}\`, ${WITHOUT[lost]}${isMeant}`;
  }
  // What somebody can use needs words in any case, or a label, and `whyNameless` says so.
  if (isObject(value) && own.includes("says") && !isUsed(box.kind) && hands.says === undefined) {
    return "without `says`, it stays blank";
  }
  return isObject(value) && states.length > 0 && !("is" in value)
    ? "without `is`, one sees nothing that is only there in a state. For none of them, write `is: null`"
    : undefined;
}
