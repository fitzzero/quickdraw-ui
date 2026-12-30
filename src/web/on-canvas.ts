// A picture that a browser has loaded, drawn on a canvas. Only the engine's picture needs that, so it comes along with the engine.
import type { Rect } from "#engine/shape";
import type { Loaded, Size } from "#web/loaded";

/** Whatever is drawn from here on ends at these round corners. */
function clipTo(context: CanvasRenderingContext2D, { wide, high }: Size, round: number): void {
  const corner = Math.min(round, wide / 2, high / 2);
  context.beginPath();
  context.moveTo(corner, 0);
  context.arcTo(wide, 0, wide, high, corner);
  context.arcTo(wide, high, 0, high, corner);
  context.arcTo(0, high, 0, 0, corner);
  context.arcTo(0, 0, wide, 0, corner);
  context.clip();
}
/** Draws it from the corner of the canvas on, into a box of this size with round corners. `goal` is where all of it goes. */
export function paintInto(
  context: CanvasRenderingContext2D,
  loaded: Loaded,
  size: Size,
  round: number,
  goal: Rect,
): void {
  clipTo(context, size, round);
  const { image, by } = loaded;
  const { x, y, wide, high } = goal;
  context.beginPath();
  context.rect(x, y, wide, high);
  context.clip();
  const [across, down] = [wide * by.wide, high * by.high];
  let from: CanvasImageSource = image;
  // Whoever sets this where nobody knows it only gives the context something that looks as if.
  if ("imageSmoothingQuality" in context) {
    context.imageSmoothingQuality = "high";
  } else {
    from = halved(loaded, across, down);
  }
  context.drawImage(from, x - (across - wide) / 2, y - (down - high) / 2, across, down);
}
/**
 * However much smaller a picture gets, Firefox only looks at four of its pixels for each of the new ones, and what lies
 * between those is lost. So there it goes by halves, until that is enough.
 */
function halved({ image, wide, high }: Loaded, across: number, down: number): CanvasImageSource {
  let from: CanvasImageSource = image;
  let [w, h] = [wide, high];
  while (w > Math.max(1, across * 2) && h > Math.max(1, down * 2)) {
    [w, h] = [Math.ceil(w / 2), Math.ceil(h / 2)];
    const half = document.createElement("canvas");
    [half.width, half.height] = [w, h];
    half.getContext("2d", { willReadFrequently: true })?.drawImage(from, 0, 0, w, h);
    from = half;
  }
  return from;
}
