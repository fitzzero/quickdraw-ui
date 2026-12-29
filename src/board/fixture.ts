// For tests only: a board without a browser. Its letters are as wide as those of Arial.
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";
import { type Laid, layPage, type Means } from "#board/lay";
import { newRuler, type Widths } from "#board/letters";
import type { Step } from "#board/walk";
import type { Note } from "#board/wire";
import { bones } from "#skin/bones";

/** From the space to ~, in thousandths of the size of the font. */
const table = (widths: string): readonly number[] => widths.split(" ").map(Number);
const PLAIN = table(
  "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584",
);
const BOLD = table(
  "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584",
);
export const widths: Widths = (text, { size, weight }) => {
  const letters = weight >= 600 ? BOLD : PLAIN;
  return (
    [...text].reduce((sum, one) => sum + (letters[one.charCodeAt(0) - 32] ?? 1000), 0) *
    (size / 1000)
  );
};
export const MEANS: Means = { skin: bones, ruler: newRuler(widths) };

/** A page from its short text. */
export function pageOf(text: string): Laid {
  const { tree, wrong } = readText(text);
  if (wrong.length > 0) {
    throw new Error(wrong.map(({ line, what }) => `line ${line}: ${what}`).join(", "));
  }
  return layFirst(tree);
}
export const layFirst = (tree: Tree): Laid => layPage(tree, tree.boxes[0]?.name ?? "", MEANS);
/** These steps as a board keeps them. */
export const asNotes = (steps: readonly Step[]): readonly Note[] =>
  steps.map(({ id, says, ...step }) => ({ id, says, step }));
