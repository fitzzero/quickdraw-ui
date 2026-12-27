// Brings into sight what somebody talks about.
import { area, common } from "#board/rect";
import { clearIn, reveal } from "#board/view";
import { watch } from "#board/whereabouts";
import { seenRect } from "#web/board/aim";
import { bringIntoSight, where } from "#web/board/commands";
import type { Surface } from "#web/board/surface";

/** Selects this box and shows it. */
export const lookAtBox = (surface: Surface, path: string): void =>
  bringIntoSight(surface, path, surface.pane.high);

/** Whoever sees so much of a box sees it. A panel can cover the rest. */
const MOST = 0.9;
/** When one sees none of these boxes, the view goes to where one sees all of them. */
export function lookAtAny(surface: Surface, paths: readonly string[]): void {
  const { view, pane } = surface;
  const clear = clearIn(pane);
  const isAnyThere = paths.some((path) => {
    const rect = where(surface, path);
    return rect !== undefined && common(rect, clear) > MOST * Math.min(area(rect), area(clear));
  });
  const rects = paths.flatMap((path) => seenRect(surface, path) ?? []);
  if (!isAnyThere && rects.length > 0) {
    surface.goTo(watch(view, pane, rects));
  }
}
/** Moves the view only as far as it takes to see this box. */
export function keepInSight(surface: Surface, path: string | undefined): void {
  const rect = path === undefined ? undefined : seenRect(surface, path);
  if (rect) {
    surface.goTo(reveal(surface.goal ?? surface.view, surface.pane, rect, 0));
  }
}
