// What somebody pastes on a board: lines with which an agent changes it, a drawing, or any other text. That one stands
// on the board as a sentence.
import { byBoxes, byOwn, layOf, pastedAll } from "#board/paste-all";
import { byLines } from "#board/paste-lines";
import { withoutProse } from "#board/paste-verbs";
import type { Point } from "#board/rect";
import { laySpots, type Lies, wordsSize } from "#board/rows";
import { unquote } from "#board/split-lines";
import type { States } from "#board/states";
import { freeNear, WORDS_GAP } from "#board/view";
import type { Beside } from "#board/wire";
import type { Change } from "#bones/act";

/** Where something goes that somebody pastes. */
export interface Target {
  /** The point of the board below the mouse. Pages go near it, and everything else into the page that is there. */
  readonly at: Point;
  /** The address of the box that is selected. Whatever is no page goes in there instead. */
  readonly into?: string | undefined;
  /** Several boxes are selected, and this is the last one of them. Then it goes behind that one. */
  readonly behind?: string | undefined;
  /** Which states somebody looks at. Whatever goes into a box is meant for the one that it shows. */
  readonly states?: States;
}
/** What it does. All of it is one step. */
export interface Drawn {
  readonly changes: readonly Change[];
  readonly beside: Beside;
  /** What somebody wants to see of it: the address of a box, or the number of a sentence. */
  readonly picks?: string;
  /** All that has come, when that's boxes, pages and sentences, by the names that one selects them by. */
  readonly takes?: readonly string[];
}
/** Nothing can be done with it, and this says why. */
export interface Says {
  readonly says: string;
}

/** So many letters somebody still reads as one sentence. */
const MOST = 300;

/**
 * What a pasted text does here. `says` is for the person when nothing can be done. `own` is the same as `clipHere` has
 * written it, if somebody has copied it on a board.
 */
export function pasted(
  lies: Lies,
  text: string,
  target: Target,
  newId: () => string,
  own?: string,
): Drawn | Says {
  const again = own === undefined ? undefined : pastedOwn(lies, own, text, target, newId);
  if (again) {
    return again;
  }
  const said = text.replaceAll(/\r\n?/g, "\n");
  const blocks = blocksIn(said);
  const isMarked = blocks.length > 0;
  const written = isMarked ? blocks.join("\n\n") : withoutProse(said);
  const lay = layOf(lies, typed(said), target.at, newId);
  let why: Says | undefined;
  // A chat can have put other quotes into it. But a name can have such quotes as well.
  for (const one of new Set([typed(written), written])) {
    const made = byLines(lies, one, isMarked, newId) ?? byBoxes(lies, one, isMarked, target, lay);
    if (made && "changes" in made) {
      return made;
    }
    why ??= made;
  }
  return why ?? asSentence(lies, said, target.at, newId);
}

function pastedOwn(
  lies: Lies,
  own: string,
  text: string,
  target: Target,
  newId: () => string,
): Drawn | undefined {
  const says = own.startsWith("write ") ? unquote(own.slice(6)) : undefined;
  if (says !== undefined) {
    return sentence(lies, says, target.at, newId);
  }
  const [drawing = ""] = blocksIn(text.replaceAll(/\r\n?/g, "\n"));
  return pastedAll(lies, own, drawing, target, newId) ?? byOwn(lies, own, target);
}

/** What stands between ``` marks, block by block, each from the left on. Without the last mark, it's all that follows. */
function blocksIn(text: string): readonly string[] {
  const blocks: string[][] = [];
  let open: string | undefined;
  for (const line of text.split("\n")) {
    const [, mark = "", about = ""] = /^\s*(`{3,})([^`]*)$/.exec(line) ?? [];
    const isEnd = open !== undefined && mark.length >= open.length && about.trim() === "";
    if (mark !== "" && open === undefined) {
      open = mark;
      blocks.push([]);
    } else if (isEnd) {
      open = undefined;
    } else if (open !== undefined) {
      blocks.at(-1)?.push(line);
    }
  }
  return blocks.filter((lines) => lines.some((line) => line.trim() !== "")).map(fromTheLeft);
}
/** In a list, a whole block stands further in. */
function fromTheLeft(lines: readonly string[]): string {
  const least = lines
    .filter((line) => line.trim() !== "")
    .reduce((so, line) => Math.min(so, line.length - line.trimStart().length), Infinity);
  return lines.map((line) => line.slice(least)).join("\n");
}

/** Something in quotes stays as it is. Behind the others: what a chat makes of quotes, of an arrow and of a space. */
const SET = /"(?:[^"\\\n]|\\.)*"|[“„]([^“”„\n]*)[”“]|(→|[–—]>)|[\u00a0\u2007\u202f]/g;
/** The same as somebody types it who has only the usual keys. */
const typed = (text: string): string =>
  text.replaceAll(SET, (all, words: string | undefined, arrow: string | undefined) => {
    if (words !== undefined) {
      return `"${words.replaceAll('"', String.raw`\"`)}"`;
    }
    return arrow ? "->" : all.length > 1 ? all : " ";
  });

function asSentence(lies: Lies, text: string, at: Point, newId: () => string): Drawn | Says {
  // Nothing else of what one can't see goes along.
  const says = text
    .replaceAll(/[^\P{Cc}\n\t]/gu, "")
    .replaceAll("\t", "  ")
    .trim();
  if (says === "") {
    return { says: "There are no words in it that one could paste." };
  }
  return [...says].length > MOST
    ? { says: "That's no drawing, and too long for a sentence." }
    : sentence(lies, says, at, newId);
}
/** Words at this point, or at the nearest one where they lie on no page. */
function sentence(lies: Lies, says: string, [x, y]: Point, newId: () => string): Drawn {
  const { wide, high } = wordsSize(says);
  const pages = laySpots(lies).filter(({ note }) => !note);
  const taken = pages.map((page) => ({ ...page, gap: WORDS_GAP }));
  const at = freeNear({ x, y: y - high / 2, wide, high }, taken);
  const id = newId();
  return { changes: [], beside: { notes: [{ id, says, at }] }, picks: id };
}
