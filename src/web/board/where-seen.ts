// Where in the window one sees something, from wherever one looks.
import type { Point, Rect } from "#board/rect";
import { rectOnPane } from "#board/view";
import { STEP } from "#engine/heights";
import { faceOf, spanAside } from "#web/board/aim-aside";
import { wordsSeen } from "#web/board/arrow-words";
import { linesAbove, where } from "#web/board/look";
import { seenRect } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import type { Place } from "#web/try";

/** A box by its address, one of its states, or the words of an arrow by its name. */
export function whereSeen(surface: Surface, at: string): Rect | undefined {
  const box = where(surface, at);
  // The words of an arrow are as high as the first layer of a page.
  return from(surface, box ?? wordsSeen(surface).get(at), box ? heightOf(surface, at) : STEP);
}
/** Where a page would be from the front, and what looking from here does to that. So something else can lie right on it. */
export function placeSeen(surface: Surface, page: string): Place | undefined {
  const rect = where(surface, page);
  const { camera, pane, view } = surface;
  if (!rect || !camera) {
    return rect;
  }
  const { right, down, up } = camera;
  const height = faceOf(surface, page) * view.zoom * camera.rise;
  const matrix = [
    ...[right[0], right[1], 0, right[2]],
    ...[down[0], down[1], 0, down[2]],
    ...[0, 0, 1, 0],
    ...[up[0] * height, up[1] * height, 0, 1 + up[2] * height],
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
/** The same as `whereSeen` for whatever is selected, and that can also be a sentence. */
export function whereSelected(surface: Surface): Rect | undefined {
  const { picked, noted, led, view, pane, sentences } = surface;
  const name = picked ?? led;
  if (name !== undefined) {
    return whereSeen(surface, name);
  }
  const words = noted && sentences.from(view.zoom).find(({ id }) => id === noted)?.rect;
  return from(surface, words ? rectOnPane(view, pane, words) : undefined, 0);
}
/** And for whatever one can press right above that. */
export function linesSeen(surface: Surface): readonly Rect[] {
  const { picked } = surface;
  return picked === undefined
    ? []
    : linesAbove(surface, picked).flatMap(
        ({ on, rect }) => from(surface, rect, faceOf(surface, on)) ?? [],
      );
}
/** The word for a state stands on its box: "Home.List: empty". For a page it's beside the name, and that lies on the board. */
function heightOf(surface: Surface, at: string): number {
  const [, path = at] = surface.has(at) ? [] : (/^(.*): /.exec(at) ?? []);
  return path === at || path.includes(".") ? faceOf(surface, path) : 0;
}
/** `rect` is where it would be from the front, and `height` is how high above the board it lies. */
const from = (surface: Surface, rect: Rect | undefined, height: number): Rect | undefined =>
  rect && surface.camera ? spanAside(surface, rect, height) : rect;
