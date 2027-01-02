// What a drawing can say about a field beside its words: `Email label: text "E-mail address", for Email` says what it's for, and
// `takes email` what somebody types there. In here stands which boxes can say that, and what becomes of it. Which field such a text
// means, `field-finder.ts` says.
import { isIn } from "#bones/address";
import { type Changed, withFacts } from "#bones/anew";
import { filesOf, hasOneLine } from "#bones/takes";
import {
  type Box,
  type Entry,
  isFilled,
  isMistake,
  mostOf,
  packedStates,
  statesOf,
  WRONG,
} from "#bones/tree";

export const ONLY_TEXT = "only a text can be for a field, a choice, a slider or a switch";
export const ONLY_TYPED = "only a field can say what it takes";
export const ONLY_SEARCH_CHOICE = 'a choice only takes search, like choice "A name", takes search';
/** Whether a box can be for a field, and whether it can say what somebody types there. That goes with its kind. */
export const canBeFor = ({ kind }: Pick<Box, "kind">): boolean => kind === "text";
export const canTake = ({ kind }: Pick<Box, "kind">): boolean => kind === "field";
/** Whether a text can be for this box. */
export const canHaveLabel = ({ kind }: Pick<Box, "kind">): boolean => isFilled(kind);

/** What a box can't say about that, and the facts that have to go. */
export function* wrongFields(box: Box): Generator<readonly [why: string, gone: Changed]> {
  const { name, kind, for: field, takes, lines, inside } = box;
  if (field !== undefined && !canBeFor(box)) {
    yield [ONLY_TEXT, { for: field }];
  }
  if (takes !== undefined && kind === "choice") {
    if (!inside?.[0] && takes !== "search") {
      yield [ONLY_SEARCH_CHOICE, { takes }];
    }
  } else if (takes !== undefined && !canTake(box)) {
    yield [ONLY_TYPED, { takes }];
  } else if (hasOneLine(takes) && lines !== undefined && mostOf(lines) > 1) {
    const what = filesOf(takes) === "any" ? takes : `a ${takes}`;
    yield [`"${name}" takes ${what}, and that always has one line`, { lines }];
  }
}

/**
 * A text that is for no field any more. Whatever was wrong was so with that one, and nobody has asked for such a state of the box
 * around it.
 */
export const forNobody = (box: Box, wasFor = box.for !== undefined): Box =>
  withFacts(box, {
    for: undefined,
    onlyIn: packedStates(statesOf(wasFor ? { ...box, for: "" } : box)),
  });

/** A box that is there in every state of the one around it. What is wrong with a field is no state of that one. */
export const withoutState = (box: Box): Box =>
  withFacts(box, { onlyIn: isMistake(box) ? WRONG : undefined });

/**
 * What a field can look like, said as if it held boxes that know states: with a text that says what is wrong with it, it has that
 * state, and the field itself is always there. `texts` are those for it.
 */
export const statesFrom = (texts: readonly Box[]): readonly Box[] =>
  texts.some(isMistake) ? [{ name: "" }, { name: "", onlyIn: WRONG }] : [];

/**
 * The texts whose field repeats `to` (or a box inside `to`), directly or through a chain of parts.
 */
export function textsForRepeated(
  to: string,
  direct: readonly Entry[],
  findPointers: (isIt: (box: Box) => boolean) => readonly Entry[],
): readonly Entry[] {
  const seen = new Set(
    direct.flatMap(({ box, path }) => (box.same !== undefined && isIn(box.same, to) ? [path] : [])),
  );
  if (seen.size === 0) {
    return [];
  }
  const texts = findPointers((box) => box.for !== undefined);
  if (texts.length === 0) {
    return [];
  }
  const users = new Map<string, string[]>();
  for (const { box, path } of findPointers((one) => one.same !== undefined)) {
    const part = box.same ?? "";
    const list = users.get(part);
    if (list) {
      list.push(path);
    } else {
      users.set(part, [path]);
    }
  }
  for (const path of seen) {
    users.get(path)?.forEach((user) => seen.add(user));
  }
  return texts.filter(({ box }) => seen.has(box.for ?? ""));
}

export const SHOWS_NO_WORDS =
  'a slider shows no words and holds nothing. A text says what it\'s for, like text "Loudness", for Loud';

export const isPlainSlider = ({ kind, inside }: Box): boolean => kind === "slider" && !inside?.[0];

function* wrongChoiceKind({
  words,
  moreWords,
  takes,
  row,
  wraps,
  column,
}: Box): Generator<readonly [why: string, gone: Changed]> {
  if (takes === "search" && (row || column)) {
    yield [
      "a choice that takes search opens its list on a press, so it can't be a row or a column",
      { row, wraps, column },
    ];
  } else if (row && column) {
    yield ["a box is a row or a column, not both", { column }];
  }
  if (moreWords !== undefined && (words === undefined || moreWords.length === 0)) {
    yield ['an option needs words, like choice "Small", "Medium", row', { moreWords }];
  }
}
function* wrongSlider({
  row,
  wraps,
  column,
  words,
  example,
}: Box): Generator<readonly [why: string, gone: Changed]> {
  if (row || wraps || column || words !== undefined) {
    yield [SHOWS_NO_WORDS, { row, wraps, column, words, example }];
  }
}
export function* wrongChoice(box: Box): Generator<readonly [why: string, gone: Changed]> {
  const { name, kind, words, moreWords, takes, example, disabled, column, several, inside } = box;
  if ((kind === "choice" || kind === "slider") && inside?.[0] !== undefined) {
    yield [
      `"${name}" is a ${kind}, so nothing can stand in it`,
      { kind, words, moreWords, takes, column, several, example, disabled },
    ];
    return;
  }
  if (kind === "choice") {
    yield* wrongChoiceKind(box);
    return;
  }
  if (kind === "slider") {
    yield* wrongSlider(box);
  } else if (column) {
    yield ["only a choice can say column", { column }];
  }
  if (several) {
    yield ["only a choice can say several", { several }];
  }
  if (moreWords !== undefined) {
    yield ["only a choice can list several options", { moreWords }];
  }
}
