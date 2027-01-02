// Why a box stays blank, why nobody can use it, or why none of its words stands out: because of what code gives to it, or forgets. The
// compiler refuses most of that. But a dev server asks none, and a server can send something else than its type says. Only what watches a
// page loads this.
import type { Needed, Own } from "#bones/needs";
import { type Box, isMistake, isOpenChoice, isSearchChoice, isUsed, type Picks } from "#bones/tree";
import { givenTo, handsOf, isMarked, isObject, isWrong, type Part, placeIn } from "#engine/given";
import { BRINGS, bringsIn, choiceKit, sliderKit, tableKit } from "#engine/kits";
import { isLinked } from "#engine/linked";
import type { OwnWords } from "#engine/marks";
import { canSort, type Cell, isRowList, wordsOf } from "#engine/page";

/** The words `table`, `choice` and `slider` bring along what they need, and a drawing that comes as data or as a text has none. */
function whyLoose({ box }: Cell): string | undefined {
  const word = bringsIn(box);
  const kits = {
    table: tableKit().boxes,
    choice: choiceKit().options,
    slider: sliderKit().numbers,
  };
  if (!word || kits[word]) {
    return undefined;
  }
  const so = word === "table" ? "its rows don't line up" : WITHOUT.onChoose;
  return `${so}, because nobody has brought along what a ${word} needs. Write its drawing with \`writeData\` from \`@fitzzero/quickdraw-ui/code\`, or call \`${BRINGS[word]}()\` from \`@fitzzero/quickdraw-ui/draw/${word}\` first. And an app may only have one copy of this package`;
}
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
  onChoose: "nobody can choose anything there",
  onFiles: "nobody can give it any files",
  to: "it leads nowhere",
  value: "nobody sees what they type",
};

/**
 * Nothing comes back when all is well. That's also so while a page waits for its data: a list has no items then, what belongs to
 * another state isn't there, and any value of the page can be `undefined`. For a row the data has come, so there that's a mistake.
 */
export function whyBlank(part: Part, cell: Cell): string | undefined {
  const { list, given, isThere } = part;
  const { at, up, needed } = cell;
  const loose = whyLoose(cell);
  if (loose !== undefined) {
    return loose;
  }
  // A list without rows isn't there either, so for that the box around it counts.
  if (!needed || !asks(needed) || isThere[isRowList(cell) ? up : at] !== true) {
    return undefined;
  }
  const value = given[at];
  if (value === undefined) {
    return whyNothing(part, cell, !("screen" in list));
  }
  if (isRowList(cell)) {
    return Array.isArray(value) ? BARE : undefined;
  }
  const isLost = handsOf(value).sorted !== undefined && !canSort(cell);
  return (
    whyNoText(cell, needed, value) ??
    whyNoChoice(cell, needed, value) ??
    whatLacks(cell, needed, value) ??
    whyUnsaid(part, cell) ??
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
  const typed: unknown = own.includes("onType") ? handsOf(value).value : undefined;
  return typed === undefined || typeof typed === "string"
    ? whyUnread(cell, value)
    : `nobody can type in it, because its \`value\` is ${kindOf(typed)}. Give it text, such as \`\${count}\``;
}
/** The one way in which a browser reads each of them, and an example. It leaves out all else, and says nothing. */
const READS: Readonly<
  Record<Exclude<Picks, "file">, readonly [what: string, such: string, pattern: RegExp]>
> = {
  date: ["day", "2027-03-12", /^\d{4}-\d\d-\d\d$/],
  time: ["time", "18:30", /^\d\d:\d\d(:\d\d(\.\d+)?)?$/],
  color: ["color", "#2155c4", /^#[\da-f]{6}$/i],
};
/** Why a day, a time or a color stays empty, or somebody can choose others than code says. */
function whyUnread({ picks }: Cell, given: unknown): string | undefined {
  if (!picks || picks === "file") {
    return undefined;
  }
  const { value, least, most } = handsOf(given);
  const [what, such, pattern] = READS[picks];
  const lost = Object.entries({ value, least, most }).find(
    ([, one]) => one !== undefined && one !== "" && !pattern.test(`${String(one)}`),
  );
  return (
    lost &&
    `its \`${lost[0]}\` counts for nothing, because ${JSON.stringify(lost[1])} is no ${what}. Write it such as \`"${such}"\``
  );
}
/** Why somebody can't choose there, or doesn't see what is chosen. */
function whyNoChoice({ box }: Cell, { own }: Needed, value: unknown): string | undefined {
  if (box.kind === "slider") {
    // One that is drawn off has no number from code, and only its name can come from there.
    return own.includes("onChoose") ? (whyNoNumber(value) ?? whyElsewhere(value)) : undefined;
  }
  if (!own.includes("options") || !isObject(value)) {
    return undefined;
  }
  const { options } = value;
  if (Array.isArray(options)) {
    return whyNoOption(options) ?? whyNotChosen(box, value) ?? whyTooMany(box, value);
  }
  if (options !== undefined) {
    return `there is nothing to choose from, because its \`options\` is ${kindOf(options)}. Give it an array`;
  }
  return "options" in value
    ? undefined
    : "without `options`, there is nothing to choose from. As long as nobody knows them, write `options: undefined`";
}
const TOO_MANY_OPEN = 40;
function whyTooMany(box: Box, given: unknown): string | undefined {
  const count = choiceKit().options?.optionsIn(given).length ?? 0;
  return isOpenChoice(box) && count >= TOO_MANY_OPEN
    ? "40 or more options open on the page are too many to take in at once. Without `row` or `column`, a `choice` opens a list on a press"
    : undefined;
}
/** The first one that isn't what it has to be. A server can send anything. */
function whyNoOption(options: readonly unknown[]): string | undefined {
  for (const [k, one] of options.entries()) {
    if (choiceKit().options?.hasOptions({ options: [one] }) !== true) {
      const lack = isObject(one) ? " without an `id`" : "";
      return `nobody can choose \`options[${k}]\`, because that is ${kindOf(one)}${lack}. ${OPTION}`;
    }
    if (isObject(one) && typeof one["says"] !== "string") {
      return `one only sees the \`id\` of \`options[${k}]\`, because its words are ${kindOf(one["says"])}. ${OPTION}`;
    }
    if (isObject(one) && one["called"] !== undefined && typeof one["called"] !== "string") {
      return `nobody hears what \`options[${k}]\` is called, because its \`called\` is ${kindOf(one["called"])}. Give it text, such as \`"3 stars"\``;
    }
  }
  return undefined;
}
/** Without any options, nobody can know whether the chosen one is among them. */
function whyNotChosen(box: Box, given: unknown): string | undefined {
  const { value, onSearch }: { readonly value?: unknown; readonly onSearch?: unknown } =
    handsOf(given);
  if (box.several) {
    return whyNotSeveral(box, value, given);
  }
  const { options } = choiceKit();
  if (value === null) {
    return undefined;
  }
  if (isSearchChoice(box) && onSearch !== undefined) {
    if (typeof value === "string" || typeof value === "number") {
      return undefined;
    }
  } else if (!options?.hasOptions(given) || options.chosenAt(given) >= 0) {
    return undefined;
  }
  if (typeof value === "string" || typeof value === "number") {
    return `it has the value ${JSON.stringify(value)}, and none of its options is called that. ${NONE}`;
  }
  return value === undefined
    ? `without \`value\`, nobody sees what they choose. ${NONE}`
    : `nobody sees what they choose, because its \`value\` is ${kindOf(value)}. Give it the \`id\` of an option. ${NONE}`;
}
function whyNotSeveral(box: Box, value: unknown, given: unknown): string | undefined {
  if (value === undefined) {
    return `without \`value\`, nobody sees what they choose. ${NONE_SEVERAL}`;
  }
  if (!Array.isArray(value)) {
    return `nobody sees what they choose, because its \`value\` is ${kindOf(value)}. Give it an array of option \`id\`s. ${NONE_SEVERAL}`;
  }
  if (isSearchChoice(box) && handsOf(given).onSearch !== undefined) {
    const bad = value.find((one) => typeof one !== "string" && typeof one !== "number");
    return bad === undefined
      ? undefined
      : `nobody sees what they choose, because its \`value\` has ${kindOf(bad)}. Give it option \`id\`s. ${NONE_SEVERAL}`;
  }
  const { options } = choiceKit();
  if (!options?.hasOptions(given)) {
    return undefined;
  }
  const known = new Set<unknown>(options.optionsIn(given).map(({ id }) => id));
  const unknown = value.find((one) => !known.has(one));
  if (unknown === undefined) {
    return undefined;
  }
  return typeof unknown === "string" || typeof unknown === "number"
    ? `its \`value\` has ${JSON.stringify(unknown)}, and none of its options is called that. ${NONE_SEVERAL}`
    : `nobody sees what they choose, because its \`value\` has ${kindOf(unknown)}. Give it option \`id\`s. ${NONE_SEVERAL}`;
}
/** Why nobody can pull the knob of a slider, or why it has none although code gives something for it. */
function whyNoNumber(given: unknown): string | undefined {
  const hands = handsOf(given);
  const { value, onChoose } = hands;
  const range = sliderKit().numbers?.rangeOf(given);
  const lost = NUMBERS.find((name) => hands[name] !== undefined && hands[name] !== range?.[name]);
  if (lost !== undefined) {
    const more = lost === "step" ? " above 0" : "";
    return `its \`${lost}\` counts for nothing, because it's ${numberOr(hands[lost])}. Give it a number${more}`;
  }
  const { least = 0, most = 0 } = range ?? {};
  // Without any seats left, there is nothing to choose either, and then code turns it off.
  if (least > most || (least === most && onChoose !== null)) {
    return `${WITHOUT.onChoose}, because its numbers go from ${least} to ${most}`;
  }
  if (value === undefined) {
    return `without \`value\`, nobody sees what they choose. ${NONE}`;
  }
  return value === null || Number.isFinite(value)
    ? undefined
    : `nobody sees what they choose, because its \`value\` is ${numberOr(value)}. Give it a number. ${NONE}`;
}
const NUMBERS = ["least", "most", "step"] as const;
const numberOr = (value: unknown): string =>
  typeof value === "number" ? `${value}` : kindOf(value);
/**
 * Why the knob of a slider stands elsewhere than code says. None of these sentences has the number itself in it: that of a song that plays is
 * always another one, and somebody would hear of each.
 */
function whyElsewhere(given: unknown): string | undefined {
  const { numbers } = sliderKit();
  const at = numbers?.shareOf(given);
  if (!numbers || at === undefined) {
    return undefined;
  }
  const { least, most, step } = numbers.rangeOf(given);
  const own = (Number(handsOf(given).value) - least) / (most - least);
  if (own < 0 || own > 1) {
    const [side, end] = own < 0 ? ["less than its `least`", least] : ["more than its `most`", most];
    return `its knob stays at the end, because its \`value\` is ${side}, and that's ${end}`;
  }
  return Math.abs(own - at) > SEEN
    ? `one sees another number than its \`value\`, because no step of ${step} leads there from ${least}. Give it a smaller \`step\``
    : undefined;
}
/** One percent of its line. Nobody sees whether a knob is off by less. */
const SEEN = 0.01;
const OPTION = 'Give it a text, a number, or `{ id: "s", says: "Small" }`';
const NONE = "As long as nothing is chosen, write `value: null`";
const NONE_SEVERAL = "As long as nothing is chosen, write `value: []`";
/** Why nobody gets to know what is wrong with a field, although code says it. */
function whyUnsaid(part: Part, cell: Cell): string | undefined {
  const { list, values, isThere } = part;
  const { at, box, texts = [] } = cell;
  // Read raw code values so `.as("wrong")` (`alwaysWrong`) never warns when code gave no `wrong`.
  const raw = givenTo(list, values, at);
  const wrong: unknown = handsOf(raw).wrong;
  if (wrong !== undefined && typeof wrong !== "boolean" && typeof wrong !== "string") {
    return `${UNSAID} its \`wrong\` is ${kindOf(wrong)}. Give it text, or \`true\``;
  }
  if (!isWrong(raw)) {
    return undefined;
  }
  const mistakes = texts.filter((one) => isMistake((list.cells[one] as Cell).box));
  if (mistakes.some((one) => isThere[one] === true)) {
    return undefined;
  }
  if (mistakes.length === 0) {
    return `${UNSAID} no text in the drawing is there for that, such as \`text("…").for("${box.name}").onlyIn("wrong")\``;
  }
  if (wrong === true && mistakes.every((one) => !wordsOf((list.cells[one] as Cell).box).trim())) {
    return `${UNSAID} its mistake text in the drawing has no words. Give \`wrong\` a sentence, or write one in the drawing`;
  }
  return `${UNSAID} its mistake text isn't shown in this state`;
}
const UNSAID = "nobody gets to know what is wrong with it, because";
function kindOf(value: unknown): string {
  if (value === null || value === undefined) {
    return String(value);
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
