// Where in the window one sees what is selected, from wherever one looks.
import type { Rect } from "#board/rect";
import { rectOnPane } from "#board/view";
import { STEP } from "#engine/heights";
import { faceOf, spanAside } from "#web/board/aim-aside";
import { wordsSeen } from "#web/board/arrow-words";
import { where } from "#web/board/look";
import type { Surface } from "#web/board/surface";

export function whereSelected(surface: Surface): Rect | undefined {
  const { picked, led, camera } = surface;
  const rect = fromFront(surface);
  if (!rect || !camera) {
    return rect;
  }
  // The words of an arrow are as high as the first layer of a page.
  return spanAside(surface, rect, led === undefined ? faceOf(surface, picked) : STEP);
}
/** A box, a sentence, or the words of an arrow. */
function fromFront(surface: Surface): Rect | undefined {
  const { picked, noted, led, view, pane, sentences } = surface;
  if (picked !== undefined) {
    return where(surface, picked);
  }
  if (led !== undefined) {
    return wordsSeen(surface).get(led);
  }
  const words = noted && sentences.from(view.zoom).find(({ id }) => id === noted)?.rect;
  return words ? rectOnPane(view, pane, words) : undefined;
}
