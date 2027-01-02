// Everything that one sees over the pages, and what a hand is about to do.
import type { Letters } from "#skin/skin";
import { dotAt, ringRect, seenRect } from "#web/board/aim";
import type { Field } from "#web/board/field";
import { faded } from "#web/board/ink";
import { markArrows, markStep } from "#web/board/mark-arrows";
import { markPages } from "#web/board/mark-pages";
import { markSentences } from "#web/board/mark-sentences";
import { markLogic, markSeveral } from "#web/board/mark-several";
import type { Over } from "#web/board/over";
import type { Surface } from "#web/board/surface";

export { markAside } from "#web/board/mark-aside";

export function mark(
  over: Over,
  surface: Surface,
  field: Pick<Field, "isAt">,
  words: Letters,
): void {
  const { showing, hovered, names } = surface;
  surface.library?.mark(over, words);
  markPages(over, surface, words);
  markSentences(over, surface, field);
  markArrows(over, surface, field, words);
  const { hand } = over.tint;
  for (const { box, page } of showing?.ghosts ?? []) {
    const rect = box?.includes(".") ? ringRect(surface, box, page) : undefined;
    if (rect) {
      over.box(rect, { edge: hand, fill: faded(hand, 0.14), line: 2, round: 7 * over.view.zoom });
    }
  }
  const under = hovered && !names.includes(hovered) ? seenRect(surface, hovered) : undefined;
  if (under) {
    over.ring(under, 2);
  }
  markSeveral(over, surface);
  markStep(over, surface);
  markLogic(over, surface, words);
  const dot = dotAt(surface);
  if (dot) {
    const size = surface.dot / 2;
    const rect = { x: dot[0] - size / 2, y: dot[1] - size / 2, wide: size, high: size };
    over.patch(rect, { fill: hand, round: size });
  }
  showing?.show(over);
}
