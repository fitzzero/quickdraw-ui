// Where in the window one sees something, from wherever one looks.
import { end, holds, type Point, type Rect, spanOf } from "#board/rect";
import { idIn, isWords } from "#board/several";
import { rectOnPane } from "#board/view";
import { STEP } from "#engine/heights";
import { cornersAside, faceOf, heightAt, type High, rectSeen } from "#web/board/lifted";
import { wordsSeen } from "#web/board/arrow-words";
import { linesAbove, where } from "#web/board/look";
import { homeOf, seenRect } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import type { TryPlace } from "#web/try";

export { seenRect };
/** A box by its address, one of its states, a sentence or the words of an arrow by the name that one selects them by. */
export function whereSeen(surface: Surface, at: string): Rect | undefined {
  const own = flatSeen(surface, at);
  // The words of an arrow are as high as the first layer of a page.
  const [rect, height] = own ? [own, heightOf(surface, at)] : [wordsSeen(surface).get(at), STEP];
  return rect && rectSeen(surface, rect, height);
}
/** Where one sees a box: in which part of the window, and all of its corners there, the upper right one second. */
export interface BoxSeen {
  readonly rect: Rect;
  readonly corners: readonly Point[];
}
export function boxSeen(surface: Surface, path: string): BoxSeen | undefined {
  const [flat, height] = [where(surface, path), faceOf(surface, path)];
  return (
    flat && {
      rect: rectSeen(surface, flat, height),
      corners: cornersAside(surface, flat, height),
    }
  );
}
/** Where a box is going to be once nothing is on its way. When it lies on top and is hidden, it's where the page is. */
export function homeSeen(surface: Surface, path: string): Rect | undefined {
  const { view, pane } = surface;
  const sheet = surface.sheetNamed(path.split(".")[0]);
  const flat = sheet && rectOnPane(view, pane, homeOf(sheet, path));
  return flat && rectSeen(surface, flat, faceOf(surface, path));
}
/** Whether the window shows any of a page, or of a box. */
export function isInSight(surface: Surface, at: string): boolean {
  const { wide, high } = surface.pane;
  const rect = whereSeen(surface, at);
  return !!rect && rect.x < wide && rect.y < high && end(rect, 0) > 0 && end(rect, 1) > 0;
}
/** Where a page would be from the front, and what looking from here does to that. So something else can lie right on it. */
export function placeSeen(surface: Surface, page: string): TryPlace | undefined {
  const rect = where(surface, page);
  const { angle, pane, view } = surface;
  const { camera, height: above } = angle.through(pane, view, faceOf(surface, page));
  if (!rect || !camera) {
    return rect;
  }
  const { right, down, up, from } = camera;
  const height = above * camera.rise;
  const matrix = [
    ...[right[0], right[1], 0, right[2]],
    ...[down[0], down[1], 0, down[2]],
    ...[0, 0, 1, 0],
    ...[from[0] + up[0] * height, from[1] + up[1] * height],
    ...[0, 1 + from[2] + up[2] * height],
  ];
  // The camera counts from the middle of the window.
  const [x, y] = [pane.wide / 2, pane.high / 2];
  const turned = `translate(${x}px, ${y}px) matrix3d(${matrix.join()}) translate(${-x}px, ${-y}px)`;
  return { ...rect, turned };
}
/** The upper right corner of a box. Its pins stand there, and the names of others who have selected it. */
export function cornerSeen(surface: Surface, path: string): Point | undefined {
  const rect = seenRect(surface, path);
  return rect && surface.seen([rect.x + rect.wide, rect.y], faceOf(surface, path));
}
/**
 * Where one sees that somebody points at this point of the board. `on` is the box on which they say it is, or "" for the
 * board itself. Without that, it's on whatever lies there.
 */
export const pointSeen = (surface: Surface, at: Point, on?: string): Point =>
  surface.seen(at, levelOf(surface, at, on));
/** So far beside a box are its signs and the words for its states, in pixels of the window. */
const BESIDE = 40;
function levelOf(surface: Surface, at: Point, on: string | undefined): High {
  if (on === "") {
    return 0;
  }
  // Somebody can have deleted that box, or one looks at another state here. Then it's nowhere.
  const [high, rect] = [faceOf(surface, on), on === undefined ? undefined : seenRect(surface, on)];
  // A pointer that is still on its way to a turned box would go far around on the level of that.
  const isThere = rect && (typeof high === "number" || holds(rect, at, BESIDE / surface.view.zoom));
  return isThere ? high : heightAt(surface, at);
}
/** The same as `whereSeen` for whatever is selected. That can also be a sentence, or several at once. */
export function whereSelected(surface: Surface): Rect | undefined {
  const { names, led, isAdding, pane } = surface;
  if (led !== undefined) {
    return whereSeen(surface, led);
  }
  const all = names.flatMap((name) => whereSeen(surface, name) ?? []);
  if (all.length > 0) {
    return spanOf(all);
  }
  // Whoever has begun to select several can end that also while they have none.
  const isEmpty = isAdding && names.length === 0;
  return isEmpty ? { x: pane.wide / 2, y: pane.high - pane.bottom, wide: 0, high: 0 } : undefined;
}
/** Where a box, one of its states or a sentence would be in the window if one looked from the front. */
export function flatSeen(surface: Surface, name: string): Rect | undefined {
  const { view, pane, sentences } = surface;
  if (!isWords(name)) {
    return where(surface, name);
  }
  const words = sentences.from(view.zoom).find(({ id }) => id === idIn(name))?.rect;
  return words && rectOnPane(view, pane, words);
}
/** And for whatever one can press right above that. */
export const linesSeen = (surface: Surface): readonly Rect[] =>
  surface.names
    .filter((name) => !isWords(name))
    .flatMap((name) => linesAbove(surface, name))
    .map(({ on, rect }) => rectSeen(surface, rect, faceOf(surface, on)));
/** The word for a state stands on its box: "Home.List: empty". That of a page lies on the board, and so does a sentence. */
function heightOf(surface: Surface, at: string): High {
  const [, path = at] = surface.has(at) ? [] : (/^(.*): /.exec(at) ?? []);
  return path === at || path.includes(".") ? faceOf(surface, path) : 0;
}
