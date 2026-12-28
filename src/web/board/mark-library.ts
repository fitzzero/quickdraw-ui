// The words above the looks of a part, and a ring around the one that the large one shows.
import { ABOVE } from "#board/shelf";
import { rectOnPane } from "#board/view";
import type { Letters } from "#skin/skin";
import type { Over } from "#web/board/over";
import type { Picture } from "#web/board/picture";
import { cut, stateLetters } from "#web/board/titles";

/** So far above each of them its words begin, in pixels of the window. */
const WORDS = 19;
interface Shelves {
  readonly all: readonly Picture[];
  readonly hovered: Picture | undefined;
}
export function markLibrary(this: Shelves, over: Over, words: Letters): void {
  const { view, pane, tint } = over;
  const letters = { ...stateLetters(words), size: 12, line: 16 };
  // From afar, there is no room for them.
  const hasWords = ABOVE * view.zoom >= WORDS;
  for (const one of this.all) {
    const { rect, look, picture, isShown } = one;
    const at = rect && rectOnPane(view, pane, rect);
    if (!at || picture.much < 1 || at.x > pane.wide || at.y > pane.high) {
      continue;
    }
    const isOver = this.hovered === one;
    if (hasWords) {
      const text = cut(look.says || "as usual", at.wide, (says) => over.wideOf(says, letters));
      over.words(text, letters, [at.x, at.y - WORDS], isShown || isOver ? tint.hand : tint.soft);
    }
    // As long as the part looks as usual, there is nothing to say about that.
    if (isShown && look.says !== "") {
      over.patch(at, {
        edge: tint.hand,
        line: 2,
        out: 3,
        round: 8 * view.zoom * picture.scale + 3,
      });
    } else if (isOver) {
      over.ring(rect, 2);
    }
  }
}
