// What a drawing can say about a field beside its words: `Email label: text "E-mail address", for Email` says what it's for, and
// `takes email` what somebody types there. In here stands which boxes can say that, and what becomes of it. Which field such a text
// means, `field-finder.ts` says.
import { type Changed, withFacts } from "#bones/anew";
import { filesOf, hasOneLine } from "#bones/takes";
import { type Box, isFilled, isMistake, mostOf, packedStates, statesOf, WRONG } from "#bones/tree";

export const ONLY_TEXT = "only a text can be for a field, a choice, a slider or a switch";
export const ONLY_TYPED = "only a field can say what it takes";
/** Whether a box can be for a field, and whether it can say what somebody types there. That goes with its kind. */
export const canBeFor = ({ kind }: Pick<Box, "kind">): boolean => kind === "text";
export const canTake = ({ kind }: Pick<Box, "kind">): boolean => kind === "field";
/** Whether a text can be for this box. */
export const canHaveLabel = ({ kind }: Pick<Box, "kind">): boolean => isFilled(kind);

/** What a box can't say about that, and the facts that have to go. */
export function* wrongFields(box: Box): Generator<readonly [why: string, gone: Changed]> {
  const { name, for: field, takes, lines } = box;
  if (field !== undefined && !canBeFor(box)) {
    yield [ONLY_TEXT, { for: field }];
  }
  if (takes !== undefined && !canTake(box)) {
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
export const forNobody = (box: Box): Box =>
  withFacts(box, { for: undefined, onlyIn: packedStates(statesOf(box)) });

/** A box that is there in every state of the one around it. What is wrong with a field is no state of that one. */
export const withoutState = (box: Box): Box =>
  withFacts(box, { onlyIn: isMistake(box) ? WRONG : undefined });

/**
 * What a field can look like, said as if it held boxes that know states: with a text that says what is wrong with it, it has that
 * state, and the field itself is always there. `texts` are those for it.
 */
export const statesFrom = (texts: readonly Box[]): readonly Box[] =>
  texts.some(isMistake) ? [{ name: "" }, { name: "", onlyIn: WRONG }] : [];
