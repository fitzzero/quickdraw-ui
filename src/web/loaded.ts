// A picture that a browser has loaded and unpacked, and how it's drawn on a canvas.
import { fitted } from "#engine/face";
import type { Rect } from "#engine/shape";

export type Size = Pick<Rect, "wide" | "high">;
export interface Loaded extends Size {
  readonly image: HTMLImageElement;
  /** How much larger one has to draw it than it should be. That's 1, unless a browser gets it wrong. */
  readonly by: Size;
}

/** Unpacked, so that drawing it takes no time. Nothing comes back when there is none, or when a page may not draw it. */
export async function loadedFrom(src: string): Promise<Loaded | undefined> {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = src;
  try {
    await image.decode();
  } catch {
    return undefined;
  }
  const [wide, high] = [image.naturalWidth, image.naturalHeight];
  return wide > 0 && high > 0 ? { image, wide, high, by: await wrongBy(image) } : undefined;
}
/** Whether it comes to somebody who only wants to show it. */
export function isThere(src: string): Promise<boolean> {
  const image = new Image();
  image.src = src;
  return image.decode().then(
    () => true,
    () => false,
  );
}

/**
 * An SVG that doesn't say how large it is counts as 300 wide. Firefox says so too, with the right height for that. But then
 * it draws it into the middle of a picture that is 300 by 150. Such a one it hands out here, and others none.
 */
async function wrongBy(image: HTMLImageElement): Promise<Size> {
  const right = { wide: 1, high: 1 };
  if (image.naturalWidth !== UNSAID) {
    return right;
  }
  const slim = image.naturalWidth / image.naturalHeight;
  try {
    const drawn = await createImageBitmap(image);
    const by = drawn.width / drawn.height / slim;
    drawn.close();
    return { wide: Math.max(1, by), high: Math.max(1, 1 / by) };
  } catch {
    return right;
  }
}
const UNSAID = 300;

// --- on a canvas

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
/** Draws it from the corner of the canvas on, as large as this. All four sides stand on whole pixels, as in browsers. */
export function paintInto(
  context: CanvasRenderingContext2D,
  loaded: Loaded,
  size: Size,
  { round, isWhole }: { readonly round: number; readonly isWhole: boolean },
): void {
  clipTo(context, size, round);
  const { image, by } = loaded;
  const goal = fitted(size, loaded, isWhole);
  const [left, top] = [Math.round(goal.x), Math.round(goal.y)];
  const right = Math.round(goal.x + goal.wide);
  const bottom = Math.round(goal.y + goal.high);
  const [wide, high] = [Math.max(1, right - left), Math.max(1, bottom - top)];
  context.beginPath();
  context.rect(left, top, wide, high);
  context.clip();
  const [across, down] = [wide * by.wide, high * by.high];
  let from: CanvasImageSource = image;
  // Whoever sets this where nobody knows it only gives the context something that looks as if.
  if ("imageSmoothingQuality" in context) {
    context.imageSmoothingQuality = "high";
  } else {
    from = halved(loaded, across, down);
  }
  context.drawImage(from, left - (across - wide) / 2, top - (down - high) / 2, across, down);
}
/**
 * However much smaller a picture gets, Firefox only looks at four of its pixels for each of the new ones, and what lies
 * between those is lost. So there it goes by halves, until that is enough.
 */
function halved({ image, wide, high }: Loaded, across: number, down: number): CanvasImageSource {
  let from: CanvasImageSource = image;
  let [w, h] = [wide, high];
  while (w > across * 2 && h > down * 2) {
    [w, h] = [Math.ceil(w / 2), Math.ceil(h / 2)];
    const half = document.createElement("canvas");
    [half.width, half.height] = [w, h];
    half.getContext("2d", { willReadFrequently: true })?.drawImage(from, 0, 0, w, h);
    from = half;
  }
  return from;
}
