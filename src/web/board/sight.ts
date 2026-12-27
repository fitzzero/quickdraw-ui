// Brings into sight what somebody talks about.
import { cornersOf, keepIn } from "#board/keep";
import { area, common, end, holds, type Rect, spanOf } from "#board/rect";
import { clearIn, lookAt, onPane, type Pane, rectOnPane, reveal, type View } from "#board/view";
import { seenRect } from "#web/board/aim";
import { faceOf } from "#web/board/aim-aside";
import type { Surface } from "#web/board/surface";

/**
 * The view nearest to this one that shows all of a box in this part of the window, and at least so wide. From the side,
 * the box is somewhere else in the window.
 */
function viewOn(
  surface: Surface,
  path: string,
  { view, pane, least }: { readonly view: View; readonly pane: Pane; readonly least?: number },
): View | undefined {
  const rect = seenRect(surface, path);
  const flat = rect && reveal(view, pane, rect, least);
  const camera = surface.angle.cameraIn(pane);
  if (!flat || !camera) {
    return flat;
  }
  const levels = [{ height: faceOf(surface, path), up: 0, points: cornersOf(rect) }];
  const from = flat.zoom === view.zoom ? view : flat;
  return keepIn([{ room: clearIn(pane), levels }], from, pane, camera);
}
/**
 * Selects a box and shows it, also one that lies on top of its page and is hidden otherwise. Something can cover the
 * window from `low` down.
 */
export function bringIntoSight(surface: Surface, path: string, low: number): void {
  surface.pick(path);
  const { view, pane } = surface;
  const bottom = Math.max(pane.bottom, pane.high - low);
  const to = viewOn(surface, path, { view, pane: { ...pane, bottom } });
  if (to) {
    surface.goTo(to);
  }
}
/** Selects this box and shows it. */
export const lookAtBox = (surface: Surface, path: string): void =>
  bringIntoSight(surface, path, surface.pane.high);

/** Half of a pin with its ring, and how much of its box has to lie clear of the panel. */
const [PIN, MOST] = [14, 0.9];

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

/** Moves the view only as far as it takes to see this box. */
export function keepInSight(surface: Surface, path = ""): void {
  const { pane, goal, view } = surface;
  const to = viewOn(surface, path, { view: goal ?? view, pane, least: 0 });
  if (to) {
    surface.goTo(to);
  }
}
