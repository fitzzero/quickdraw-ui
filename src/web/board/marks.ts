// Everything that one sees over the pages, and what a hand is about to do.
import type { Letters } from "#skin/skin";
import { seenRect } from "#web/board/aim";
import type { Field } from "#web/board/field";
import { faded } from "#web/board/ink";
import { markPages } from "#web/board/mark-pages";
import { markPicked } from "#web/board/mark-picked";
import { markSentences } from "#web/board/mark-sentences";
import type { Over } from "#web/board/over";
import type { Surface } from "#web/board/surface";

export function mark(over: Over, surface: Surface, field: Field, words: Letters): void {
  const { act, hovered, picked } = surface;
  markPages(over, surface, words);
  markSentences(over, surface, field);
  const { hand } = over.tint;
  for (const { box, page } of act?.ghosts ?? []) {
    const rect = box === undefined ? undefined : seenRect(surface, box);
    if (rect && box !== page) {
      over.box(rect, { edge: hand, fill: faded(hand, 0.14), line: 2, round: 7 * over.view.zoom });
    }
  }
  const under = hovered && hovered !== picked ? seenRect(surface, hovered) : undefined;
  if (under) {
    over.ring(under, 2);
  }
  markPicked(over, surface);
  act?.show(over);
}
