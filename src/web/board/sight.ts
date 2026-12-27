// Brings into sight what somebody talks about.
import { area, common, end, holds, type Rect, spanOf } from "#board/rect";
import { clearIn, lookAt, onPane, type Pane, rectOnPane, reveal, type View } from "#board/view";
import { seenRect } from "#web/board/aim";
import type { Surface } from "#web/board/surface";

/** Half of a pin with its ring and some room to the corners, and how much of its box has to lie clear. */
const [PIN, MOST] = [18, 0.9];

const roomIn = (pane: Pane): Pane => ({
  ...pane,
  top: pane.top + PIN,
  bottom: pane.bottom + PIN,
  side: pane.side + PIN,
});

/** Selects this box, shows its state if needed, and brings it and its pin clear of the corners and the panel. */
export function lookAtBox(surface: Surface, path: string): void {
  surface.see([path]);
  if (surface.canDraw) {
    surface.pick(path);
  }
  const rect = seenRect(surface, path);
  if (rect) {
    surface.goTo(reveal(surface.view, roomIn(surface.pane), rect));
  }
}

/** Whoever opens a thread sees all its pins, or the newest ones when the rest lie too far away. */
export function lookAtAny(surface: Surface, paths: readonly string[]): void {
  const { view, pane } = surface;
  const rects = paths.flatMap((path) => seenRect(surface, path) ?? []);
  const room = roomIn(pane);
  const [bare, clear] = [clearIn(pane), clearIn(room)];
  const isSeen = (rect: Rect): boolean => {
    const box = rectOnPane(view, pane, rect);
    const hasBox = common(box, bare) > MOST * Math.min(area(box), area(bare));
    return hasBox && holds(clear, [end(box, 0), box.y], 1);
  };
  if (rects.every(isSeen)) {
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

/** Moves the view only as far as it takes to see this box and its pin. */
export function keepInSight(surface: Surface, path: string | undefined): void {
  const rect = path === undefined ? undefined : seenRect(surface, path);
  if (rect) {
    surface.goTo(reveal(surface.goal ?? surface.view, roomIn(surface.pane), rect, 0));
  }
}
