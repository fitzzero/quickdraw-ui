// The ring around the one box that a step of a walk is about.
import { seenRect } from "#web/board/aim";
import { faded } from "#web/board/ink";
import type { Over } from "#web/board/over";
import type { Surface } from "#web/board/surface";

/** So far from its box it stands, so thick it is, and so much further away it begins, in pixels of the window. */
const [OUT, LINE, FROM] = [5, 2.5, 18];

/** It closes around its box while the view arrives, so one sees which of all the others is meant. */
export function markStep(over: Over, surface: Surface): void {
  const { playing, leading } = surface;
  const rect = playing?.marks === undefined ? undefined : seenRect(surface, playing.marks);
  const share = leading.ring;
  if (rect && share > 0) {
    const out = OUT + FROM * (1 - share);
    const round = 8 * over.view.zoom + out;
    over.box(rect, { edge: faded(over.tint.hand, share), line: LINE, out, round });
  }
}
/** So far from this box an arrow begins or ends, in pixels of the board. Or its head would lie below the ring. */
export const ringAt = ({ playing, leading, view }: Surface, path: string): number =>
  path === playing?.marks ? ((OUT + LINE / 2) * leading.ring) / view.zoom : 0;
