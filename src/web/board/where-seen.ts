// Where in the window one sees something, from wherever one looks.
import { type Point, type Rect, spanOf } from "#board/rect";
import { idIn, isWords } from "#board/several";
import { rectOnPane } from "#board/view";
import { STEP } from "#engine/heights";
import { faceOf, spanAside } from "#web/board/aim-aside";
import { wordsSeen } from "#web/board/arrow-words";
import { linesAbove, where } from "#web/board/look";
import { seenRect } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** A box by its address, one of its states, or the words of an arrow by its name. */
export function whereSeen(surface: Surface, at: string): Rect | undefined {
  const box = where(surface, at);
  // The words of an arrow are as high as the first layer of a page.
  return from(surface, box ?? wordsSeen(surface).get(at), box ? heightOf(surface, at) : STEP);
}
/** The upper right corner of a box. Its pins stand there, and the names of others who have selected it. */
export function cornerSeen(surface: Surface, path: string): Point | undefined {
  const rect = seenRect(surface, path);
  return rect && surface.seen([rect.x + rect.wide, rect.y], faceOf(surface, path));
}
/** The same as `whereSeen` for whatever is selected. That can also be a sentence, or several at once. */
export function whereSelected(surface: Surface): Rect | undefined {
  const { names, led, isAdding, pane } = surface;
  if (led !== undefined) {
    return whereSeen(surface, led);
  }
  const all = names.flatMap((name) => {
    const words = isWords(name) ? from(surface, flatSeen(surface, name), 0) : undefined;
    return words ?? whereSeen(surface, name) ?? [];
  });
  if (all.length > 0) {
    return spanOf(all);
  }
  // Whoever has begun to select several can end that also while they have none.
  const isEmpty = isAdding && names.length === 0;
  return isEmpty ? { x: pane.wide / 2, y: pane.high - pane.bottom, wide: 0, high: 0 } : undefined;
}
/** Where a box or a sentence would be in the window if one looked from the front. */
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
    .flatMap(({ on, rect }) => from(surface, rect, faceOf(surface, on)) ?? []);
/** The word for a state stands on its box: "Home.List: empty". For a page it's beside the name, and that lies on the board. */
function heightOf(surface: Surface, at: string): number {
  const [, path = at] = surface.has(at) ? [] : (/^(.*): /.exec(at) ?? []);
  return path === at || path.includes(".") ? faceOf(surface, path) : 0;
}
/** `rect` is where it would be from the front, and `height` is how high above the board it lies. */
const from = (surface: Surface, rect: Rect | undefined, height: number): Rect | undefined =>
  rect && surface.camera ? spanAside(surface, rect, height) : rect;
