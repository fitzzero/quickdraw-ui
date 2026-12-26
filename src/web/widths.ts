// How wide letters are, asked from a canvas. A board needs that, because it has no HTML that it could
// ask. Once a font has arrived, letters have another width, and the board takes a new ruler.
import type { Widths } from "#board/letters";
import { fontOf } from "#web/pictures";

export function newWidths(): Widths {
  const context = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
  return (text, letters) => {
    context.font = fontOf(letters);
    return context.measureText(text).width;
  };
}
