// What one sees beside the pages from the side. There, one looks around and selects, and nobody draws.
import type { Letters } from "#skin/skin";
import { seenRect } from "#web/board/aim";
import { faceOf } from "#web/board/aim-aside";
import type { Field } from "#web/board/field";
import { faded } from "#web/board/ink";
import { markArrows, markStep } from "#web/board/mark-arrows";
import { markNames } from "#web/board/mark-pages";
import { markSentences } from "#web/board/mark-sentences";
import type { Beside } from "#web/board/painting-aside";
import type { Surface } from "#web/board/surface";

export function markAside(
  { onBoard, between, letters, onTop }: Beside,
  surface: Surface,
  field: Field,
  words: Letters,
): void {
  markNames(onBoard, surface, words);
  surface.library?.mark(onBoard, words);
  markSentences(onBoard, surface, field);
  markArrows(between, surface, field, words, letters);
  const { hovered, marked, act } = surface;
  for (const path of new Set([hovered, ...marked])) {
    const rect = path === undefined ? undefined : seenRect(surface, path);
    if (path !== undefined && rect) {
      const over = onTop(faceOf(surface, path));
      const edge = faded(over.tint.hand, marked.includes(path) ? 1 : 0.4);
      over.box(rect, { edge, line: 2, out: 2, round: 8 * over.view.zoom + 2 });
    }
  }
  const { marks } = surface.playing ?? {};
  if (marks !== undefined) {
    markStep(onTop(faceOf(surface, marks)), surface);
  }
  // A frame that somebody pulls around several lies flat on the board.
  act?.show(onTop(0));
}
