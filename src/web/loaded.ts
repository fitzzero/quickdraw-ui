// A picture that a browser has loaded and unpacked, so that drawing it takes no time.
import type { Rect } from "#engine/shape";

export type Size = Pick<Rect, "wide" | "high">;
export interface Loaded extends Size {
  readonly image: HTMLImageElement;
  /** How much larger one has to draw it than it should be. That's 1, unless a browser gets it wrong. */
  readonly by: Size;
}

/** Nothing comes back when there is none, or when a page may not draw it. */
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
