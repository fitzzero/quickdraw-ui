// What a field says beside its words, and the changes for that: what somebody types there, and the texts that are for it, such as its
// label. Each of those goes where one looks for it, and is for the field already.
import type { Change } from "#bones/act";
import { entryAt, join, whole } from "#bones/address";
import { besideAt } from "#bones/beside-field";
import { canHaveLabel, canTake } from "#bones/fields";
import { hasOneLine, type Takes } from "#bones/takes";
import { type Box, isMistake, mostOf, WRONG } from "#bones/tree";
import { Draft } from "#board/draft";
import { freeName } from "#board/fit";
import { cellAt, type Laid, numberOf } from "#board/lay";
import { isPlainName } from "#engine/heard";

/** A text for a field: its label, or what is wrong with it. */
export type TextFor = "label" | "mistake";
/** What somebody can want about a field: that one types this into it, or anything, and one more text for it. */
export type WantForField =
  | { readonly do: "takes"; readonly to: Takes | undefined }
  | { readonly do: "text"; readonly as: TextFor };
/** What the editor shows of a field, and of a switch as far as that has it. */
export interface AboutField {
  /** Whether somebody types into it, and what. Without a word, it can be anything. */
  readonly canTake: boolean;
  readonly takes: Takes | undefined;
  /** Those that nobody has drawn yet. */
  readonly lacks: readonly TextFor[];
}
/** Nothing comes back for a box that no text can be for. */
export function aboutField({ tree, page }: Laid, path: string): AboutField | undefined {
  const [at, entry] = [numberOf(page, path), entryAt(tree, path)];
  const box = entry && whole(tree, entry.box);
  if (!box || at < 0 || !canHaveLabel(box)) {
    return undefined;
  }
  const { texts = [] } = cellAt(page, at);
  const hasLabel = texts.some((one) => one < at && !isMistake(cellAt(page, one).box));
  const hasMistake = texts.some((one) => isMistake(cellAt(page, one).box));
  return {
    // What a part says about itself, nobody can say where it's used again.
    canTake: canTake(entry.box),
    takes: box.takes,
    lacks: [...(hasLabel ? [] : ["label" as const]), ...(hasMistake ? [] : ["mistake" as const])],
  };
}

export const forField = (laid: Laid, path: string, want: WantForField): readonly Change[] =>
  want.do === "takes" ? taking(laid, path, want.to) : textFor(laid, path, want.as);
/** Somebody types this into it from now on, or anything. A password or a day has one line, whatever stood there before. */
function taking({ tree }: Laid, path: string, takes: Takes | undefined): readonly Change[] {
  const box = entryAt(tree, path)?.box;
  const draft = new Draft();
  if (box && canTake(box) && box.takes !== takes) {
    const isLong = hasOneLine(takes) && box.lines !== undefined && mostOf(box.lines) > 1;
    const gone = [...(takes ? [] : ["takes" as const]), ...(isLong ? ["lines" as const] : [])];
    draft.set(path, takes ? { takes } : {}, gone);
  }
  return draft.changes;
}

const WORDS: Readonly<Record<TextFor, (box: Box) => string>> = {
  // A name such as "Field 2" says nothing.
  label: ({ name, takes, words = name }) =>
    isPlainName(name) ? (takes === undefined ? words : capital(takes)) : name,
  mistake: () => "That's not right",
};
const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);
/** The new text for this field, and where it goes: a label above it, and what is wrong with it below. */
function textFor({ tree }: Laid, path: string, as: TextFor): readonly Change[] {
  const box = entryAt(tree, path)?.box;
  if (!box) {
    return [];
  }
  const { spot, others } = besideAt(tree, path, as === "mistake");
  const text: Box = {
    ...{ name: freeName(`${box.name} ${as}`, others), kind: "text" },
    ...{ words: WORDS[as](whole(tree, box)), for: path },
    ...(as === "mistake" && { onlyIn: WRONG }),
  };
  const draft = new Draft();
  draft.add(spot.into, text, spot.place);
  return draft.changes;
}
/** Where that text is after such a change. */
export const addedBy = (changes: readonly Change[]): string | undefined =>
  changes.flatMap((one) => (one.do === "add" ? [join(one.into ?? "", one.box.name)] : []))[0];
