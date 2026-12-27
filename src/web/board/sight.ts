// Brings into sight what somebody talks about.
import { cornersOf, keepIn } from "#board/keep";
import { area, common, end, holds, type Rect, spanOf } from "#board/rect";
import { clearIn, lookAt, onPane, type Pane, rectOnPane, reveal, type View } from "#board/view";
import { seenRect } from "#web/board/aim";
import { cornersAside, faceOf } from "#web/board/aim-aside";
import type { Surface } from "#web/board/surface";
import { cornerSeen, whereSeen } from "#web/board/where-seen";

/** Half of a pin with its ring and some room to the corners, and how much of its box has to lie clear. */
const [PIN, MOST] = [18, 0.9];
/** What is brought clear of the die gets no smaller than this for that. */
const SMALLER = 0.8;

const roomIn = (pane: Pane): Pane => ({
  ...pane,
  top: pane.top + PIN,
  bottom: pane.bottom + PIN,
  side: pane.side + PIN,
});

/**
 * `flat` shows these boxes in this part of the window. From the side, they are somewhere else in it, and then this is the
 * view that is nearest to the one before and shows them there.
 */
function fromHere(
  surface: Surface,
  paths: readonly string[],
  { flat, view, pane }: { readonly flat: View; readonly view: View; readonly pane: Pane },
): View {
  const camera = surface.angle.cameraIn(pane);
  if (!camera) {
    return flat;
  }
  const levels = paths.flatMap((path) => {
    const rect = seenRect(surface, path);
    return rect ? [{ height: faceOf(surface, path), up: 0, points: cornersOf(rect) }] : [];
  });
  const from = flat.zoom === view.zoom ? view : flat;
  return keepIn([{ room: clearIn(pane), levels }], from, pane, camera);
}
/** Whether the die would lie over a box or its pin with this view. A small part of the box doesn't count. */
function isBelowDie(surface: Surface, path: string, view: View): boolean {
  const { angle, pane } = surface;
  const [die, rect] = [surface.die(), seenRect(surface, path)];
  if (!die || !rect) {
    return false;
  }
  const flat = rectOnPane(view, pane, rect);
  const corners = cornersAside({ angle, pane, view }, flat, faceOf(surface, path));
  const box = spanOf(corners.map(([x, y]) => ({ x, y, wide: 0, high: 0 })));
  const pin = corners[1] ?? [box.x, box.y];
  return holds(die, pin, PIN - 1) || common(box, die) > (1 - MOST) * area(box);
}
/**
 * `to` finds the view that shows these boxes in a part of the window. What would lie below the die goes beside it or above
 * it: to where it stays larger, or else to where it's nearer.
 */
function clearOfDie(
  surface: Surface,
  paths: readonly string[],
  pane: Pane,
  to: (pane: Pane) => View,
): View {
  const [next, die] = [to(pane), surface.die()];
  const isClear = (view: View): boolean => !paths.some((path) => isBelowDie(surface, path, view));
  if (!die || isClear(next)) {
    return next;
  }
  const { wide, high, side } = pane;
  const others = [
    to({ ...pane, right: wide - side - die.x + PIN }),
    to({ ...pane, bottom: high - die.y + PIN }),
  ].filter((view) => view.zoom > next.zoom * SMALLER && isClear(view));
  const far = ({ x, y }: View): number => Math.hypot(x - next.x, y - next.y);
  const [beside, above] = others;
  if (!beside || !above) {
    return beside ?? next;
  }
  const isAsLarge = Math.abs(beside.zoom / above.zoom - 1) < 0.001;
  const isBeside = isAsLarge ? far(beside) <= far(above) : beside.zoom > above.zoom;
  return isBeside ? beside : above;
}
/** The view nearest to this one that shows all of these boxes in this part of the window, and at least so wide. */
function viewOn(
  surface: Surface,
  paths: readonly string[],
  { view, pane, least }: { readonly view: View; readonly pane: Pane; readonly least?: number },
): View | undefined {
  const [first, ...others] = paths.flatMap((path) => seenRect(surface, path) ?? []);
  const rect = first && (others.length > 0 ? spanOf([first, ...others]) : first);
  return (
    rect &&
    clearOfDie(surface, paths, pane, (part) =>
      fromHere(surface, paths, { flat: reveal(view, part, rect, least), view, pane: part }),
    )
  );
}
/**
 * Selects a box and shows it, also one that lies on top of its page and is hidden otherwise. Something can cover the
 * window from `low` down.
 */
export function bringIntoSight(surface: Surface, path: string, low: number): void {
  const { pane } = surface;
  select(surface, path, { ...pane, bottom: Math.max(pane.bottom, pane.high - low) });
}
/** Selects this box, shows its state if needed, and brings it and its pin clear of the corners and the panel. */
export const lookAtBox = (surface: Surface, path: string): void =>
  select(surface, path, roomIn(surface.pane));

function select(surface: Surface, path: string, pane: Pane): void {
  surface.pick(path);
  const to = viewOn(surface, [path], { view: surface.view, pane });
  if (to) {
    surface.goTo(to);
  }
}

/** Whoever opens a thread sees all its pins, or the newest ones when the rest lie too far away. */
export function lookAtAny(surface: Surface, paths: readonly string[]): void {
  const { view, pane } = surface;
  const there = paths.filter((path) => seenRect(surface, path) !== undefined);
  const room = roomIn(pane);
  const [bare, clear] = [clearIn(pane), clearIn(room)];
  const isSeen = (path: string): boolean => {
    const [box, corner] = [whereSeen(surface, path), cornerSeen(surface, path)];
    if (!box || !corner) {
      return false;
    }
    const hasBox = common(box, bare) > MOST * Math.min(area(box), area(bare));
    return hasBox && holds(clear, corner, 1) && !isBelowDie(surface, path, view);
  };
  if (there.every(isSeen)) {
    return;
  }
  for (let k = 0; k < there.length; k++) {
    const newest = there.slice(k);
    const all = spanOf(newest.flatMap((path) => seenRect(surface, path) ?? []));
    const next = clearOfDie(surface, newest, room, (part) =>
      fromHere(surface, newest, { flat: fitIn(view, part, all), view, pane: part }),
    );
    if (next.zoom >= view.zoom / 2 || k === there.length - 1) {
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

/** Moves the view only as far as it takes to see these boxes and their pins. */
export function keepInSight(surface: Surface, ...paths: readonly (string | undefined)[]): void {
  const { pane, goal, view } = surface;
  const all = paths.flatMap((path) => path ?? []);
  const to = viewOn(surface, all, { view: goal ?? view, pane: roomIn(pane), least: 0 });
  if (to) {
    surface.goTo(to);
  }
}
/** In pixels. Nobody sees less than this. */
const NOTHING = 0.01;
/**
 * The same for all of a page, which has no pin. Mostly one sees all of it already, and then nothing moves. So whoever has
 * looked from the side still gets back to where they began.
 */
export function showPage(surface: Surface, page: string): void {
  const { pane, goal, view } = surface;
  const from = goal ?? view;
  const to = viewOn(surface, [page], { view: from, pane, least: 0 });
  if (!to) {
    return;
  }
  const by = Math.hypot(to.x - from.x, to.y - from.y) * from.zoom;
  const larger = Math.abs(to.zoom / from.zoom - 1) * pane.wide;
  if (Math.max(by, larger) > NOTHING) {
    surface.goTo(to);
  }
}
