// What code could say about a part, whatever its drawing says: other words, and what is on or can't be used right now. It all
// comes from the drawing itself, so the same address always shows the same.
import type { Asked } from "#lab/address";
import { type Box, isUsed, type Kind, speaks, type Tree } from "#bones/tree";

/** Signs such as ✕ are no words, and nobody has a longer one. */
const isWord = (text: string): boolean => /[\p{L}\p{N}]/u.test(text);
const SAID = {
  /** As a name that is longer than anybody has thought of, or a language that needs more room. */
  long: (words: string): string => `${words} ${words}`,
  short: (words: string): string => words.split(" ").find(isWord) ?? words,
};
const TURNED: ReadonlySet<Kind | undefined> = new Set(["button", "link", "toggle", "tick"]);

/** The same drawing, as code could fill it. */
export function saidIn(tree: Tree, { words, buttons }: Pick<Asked, "words" | "buttons">): Tree {
  if (words === "drawn" && buttons === "drawn") {
    return tree;
  }
  const change = (box: Box): Box => {
    const { kind, moreWords, inside } = box;
    const said = box.words ?? box.name;
    return {
      ...without(box, buttons === "off" ? "on" : undefined),
      ...(words !== "drawn" && speaks(kind) && isWord(said) && { words: SAID[words](said) }),
      ...(words !== "drawn" &&
        moreWords && {
          moreWords: moreWords.map((one) => (isWord(one) ? SAID[words](one) : one)),
        }),
      ...(buttons === "on" && TURNED.has(kind) && { on: true }),
      ...(buttons === "disabled" && isUsed(kind) && { disabled: true }),
      ...(inside && { inside: inside.map(change) }),
    };
  };
  return { ...tree, boxes: tree.boxes.map(change) };
}
function without(box: Box, fact: "on" | undefined): Box {
  if (fact === undefined || box[fact] === undefined) {
    return box;
  }
  const { [fact]: _gone, ...left } = box;
  return left;
}
