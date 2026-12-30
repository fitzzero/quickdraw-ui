// Where the lines of all words on a page end, once as the browser has them and once as a board does. A board has no HTML that
// it could ask, so it has rules of its own for that.
import { canWrap } from "#board/labels";
import { type BoardRuler, type Line, newRuler } from "#board/letters";
import type { Part } from "#engine/given";
import type { WebRuler } from "#web/ruler";
import type { Twin } from "#web/twin";
import { newReader } from "#web/typed";
import { newWidths } from "#web/widths";

/** Words in a box, as the page has them and as a board has them. */
export interface Text {
  readonly words: string;
  /** Whether every line ends at the same letter. */
  readonly isSame: boolean;
  /** How far apart the two are about how wide the words are in one piece. */
  readonly by: number;
}
/** All that a board knows about words. */
export const newBoard = (): BoardRuler => newRuler(newWidths());
/** In less room than this, hardly a word fits, and every browser does something else then. */
const LEAST = 60;

/**
 * All words that are there and stand in lines. Those in a field for one line and what somebody has typed don't, and those of
 * a picture are only heard, because one sees no more than their first letter.
 */
export function* textsOf(
  twin: Twin,
  [page, board]: readonly [WebRuler, BoardRuler],
  part: Part,
): Generator<Text> {
  for (const cell of part.list.cells) {
    const { at, box, holds, look } = cell;
    const words = part.words[at] ?? "";
    const room = (part.w[at] ?? 0) - look.padX * 2 - look.lead;
    for (const row of part.isThere[at] ? twin.rowsAt(part, at) : []) {
      yield* textsOf(twin, [page, board], row);
    }
    // On a board, no words stand out.
    const hasLines = !holds && box.kind !== "picture" && canWrap(cell) && !part.marks[at];
    if (!part.isThere[at] || words === "" || !hasLines || room < LEAST) {
      continue;
    }
    if (box.kind !== "field") {
      const isSame = endsOf(page.linesOf(part, at).lines) === endsOf(board.linesOf(part, at));
      yield { words, isSame, by: Math.abs(page.wide(part, at) - board.wide(part, at)) };
    } else if (twin.fields.elementAt(part, at).value === "") {
      // The page only knows those that one sees.
      const { lines } = newReader(twin, page.bar)(part, cell);
      const some = board.linesOf(part, at).slice(0, lines.length);
      yield { words, isSame: endsOf(lines) === endsOf(some), by: 0 };
    }
  }
}
const endsOf = (lines: readonly Pick<Line, "from" | "to">[]): string =>
  lines.map(({ from, to }) => `${from}-${to}`).join();
