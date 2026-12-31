// What one sees beside the pages from the side. There, one looks around and selects, and nobody draws.
import type { Letters } from "#skin/skin";
import type { Field } from "#web/board/field";
import { faceOf } from "#web/board/lifted";
import { markArrows } from "#web/board/mark-arrows";
import { markNames } from "#web/board/mark-pages";
import { markRings } from "#web/board/mark-rings";
import { markSentences } from "#web/board/mark-sentences";
import type { Others } from "#web/board/others";
import type { Beside } from "#web/board/painting-aside";
import type { Surface } from "#web/board/surface";

/** What somebody types stands in the field, and what others have selected has their color. */
interface Company {
  readonly field: Pick<Field, "isAt">;
  readonly others: Pick<Others, "mark">;
}
export function markAside(
  { onBoard, between, lettersAt, onTop }: Beside,
  surface: Surface,
  { field, others }: Company,
  words: Letters,
): void {
  const penFor = (path?: string): typeof onBoard =>
    path === undefined ? onBoard : onTop(faceOf(surface, path));
  others.mark(penFor);
  markNames(onBoard, surface, words);
  surface.library?.mark(onBoard, words);
  markSentences(onBoard, surface, field);
  markArrows(between, surface, field, words, lettersAt);
  markRings(penFor, surface, words);
  // A frame that somebody pulls around several lies flat on the board.
  surface.act?.show(onTop(0));
}
