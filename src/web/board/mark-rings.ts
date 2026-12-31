// The rings around boxes from the side, and what is lit at their edges. Each stands as high as its box.
import { isOnBoard } from "#board/several";
import type { Letters } from "#skin/skin";
import { faded } from "#web/board/ink";
import { faceOf } from "#web/board/lifted";
import { markBeside, nameAgain } from "#web/board/mark-picked";
import { markAround } from "#web/board/mark-several";
import { markStep } from "#web/board/mark-step";
import type { PenFor } from "#web/board/over";
import { seenRect } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** So much one sees of a ring around something that isn't selected. */
const PALE = 0.4;

export function markRings(penFor: PenFor, surface: Surface, words: Letters): void {
  const { hovered, marked, playing } = surface;
  for (const path of new Set([hovered, ...marked])) {
    const rect = path === undefined ? undefined : seenRect(surface, path);
    if (path !== undefined && rect) {
      const over = penFor(path);
      const edge = faded(over.tint.hand, marked.includes(path) ? 1 : PALE);
      over.box(rect, { edge, line: 2, out: 2, round: 8 * over.view.zoom + 2 });
      nameAgain(penFor, surface, path);
    }
  }
  // Around several boxes, the line is as high as the highest of them. Pages and sentences lie on the board.
  const [highest] = marked
    .filter((name) => !isOnBoard(name))
    .sort((one, two) => faceOf(surface, two) - faceOf(surface, one));
  markAround(penFor(highest), surface);
  if (playing?.marks !== undefined) {
    markStep(penFor(playing.marks), surface);
  }
  markBeside(penFor, surface, words);
}
