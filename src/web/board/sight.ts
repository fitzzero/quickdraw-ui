// Brings into sight what somebody talks about.
import { end, holds, type Rect, spanOf } from "#board/rect";
import { clearIn, lookAt, onPane, type Pane, reveal, type View } from "#board/view";
import { seenRect } from "#web/board/aim";
import { bringIntoSight } from "#web/board/commands";
import type { Surface } from "#web/board/surface";

/** Selects this box and shows it. */
export const lookAtBox = (surface: Surface, path: string): void =>
  bringIntoSight(surface, path, surface.pane.high);

/** Half of a pin with its ring, so none of it hides under the panel or the edge. */
const PIN = 14;

/** Whoever opens a thread sees all its pins, or the newest ones when the rest lie too far away. */
export function lookAtAny(surface: Surface, paths: readonly string[]): void {
  const { view, pane } = surface;
  const rects = paths.flatMap((path) => seenRect(surface, path) ?? []);
  const room: Pane = {
    ...pane,
    top: pane.top + PIN,
    bottom: pane.bottom + PIN,
    side: pane.side + PIN,
  };
  const clear = clearIn(room);
  if (rects.every((rect) => holds(clear, onPane(view, pane, [end(rect, 0), rect.y]), 1))) {
    return;
  }
  for (let k = 0; k < rects.length; k++) {
    const next = fitIn(view, room, spanOf(rects.slice(k)));
    if (next.zoom >= view.zoom / 2 || k === rects.length - 1) {
      surface.goTo(next);
      return;
    }
  }
}

function fitIn(view: View, pane: Pane, all: Rect): View {
  const clear = clearIn(pane);
  const { zoom } = view;
  const [wide, high] = [all.wide * zoom, all.high * zoom];
  if (wide > clear.wide + 1 || high > clear.high + 1) {
    return lookAt(pane, all, zoom);
  }
  const [x, y] = onPane(view, pane, [all.x, all.y]);
  const across = x - Math.max(clear.x, Math.min(x, end(clear, 0) - wide));
  const down = y - Math.max(clear.y, Math.min(y, end(clear, 1) - high));
  return { zoom, x: view.x + across / zoom, y: view.y + down / zoom };
}

/** Moves the view only as far as it takes to see this box. */
export function keepInSight(surface: Surface, path: string | undefined): void {
  const rect = path === undefined ? undefined : seenRect(surface, path);
  if (rect) {
    surface.goTo(reveal(surface.goal ?? surface.view, surface.pane, rect, 0));
  }
}
