// Compares two pictures of a page: did anything move?
import { writeFile } from "node:fs/promises";
import { expect, type Page, type TestInfo } from "playwright/test";

interface Moved {
  /** Pixels that have nothing like them in the other picture, one pixel around the same place. */
  readonly pixels: number;
  /** Where the first ones are. */
  readonly first: readonly string[];
}
/**
 * So different may a color be. Letters have soft edges, and a thin stem that stands a quarter of a pixel
 * further is lighter. A line that moved is another color altogether.
 */
const CLOSE = 64;

/**
 * Fails when anything is more than one pixel of the screen away from where it is in the other picture.
 * Then both pictures are kept beside the test's trace.
 */
export async function expectSame(
  page: Page,
  info: TestInfo,
  pictures: { readonly html: Buffer; readonly engine: Buffer },
  close = CLOSE,
): Promise<void> {
  const both = [pictures.html, pictures.engine].map((picture) => picture.toString("base64"));
  const { pixels, first } = await page.evaluate(findMoved, { pictures: both, close });
  if (pixels > 0) {
    await writeFile(info.outputPath("html.png"), pictures.html);
    await writeFile(info.outputPath("engine.png"), pictures.engine);
  }
  expect(pixels, `moved at ${first.join(" ")}`).toBe(0);
}

/** Runs in the browser, because that can read a picture. */
async function findMoved({
  pictures,
  close,
}: {
  pictures: string[];
  close: number;
}): Promise<Moved> {
  const read = async (picture: string): Promise<ImageData> => {
    const bytes = Uint8Array.from(atob(picture), (letter) => letter.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext("2d");
    context?.drawImage(image, 0, 0);
    return context?.getImageData(0, 0, image.width, image.height) as ImageData;
  };
  const [one, other] = (await Promise.all(pictures.map(read))) as [ImageData, ImageData];
  const { width, height } = one;
  const found: string[] = [];
  /** Whether a pixel's color lies between the darkest and the lightest one around it over there. */
  const isThere = (from: ImageData, to: ImageData, x: number, y: number): boolean => {
    const at = (y * width + x) * 4;
    for (let color = 0; color < 3; color++) {
      const value = from.data[at + color] ?? 0;
      let [least, most] = [255, 0];
      for (let down = Math.max(0, y - 1); down <= Math.min(height - 1, y + 1); down++) {
        for (let right = Math.max(0, x - 1); right <= Math.min(width - 1, x + 1); right++) {
          const near = to.data[(down * width + right) * 4 + color] ?? 0;
          least = Math.min(least, near);
          most = Math.max(most, near);
        }
      }
      if (value < least - close || value > most + close) {
        return false;
      }
    }
    return true;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      const isSame = [0, 1, 2].every((color) => {
        const [a = 0, b = 0] = [one.data[at + color], other.data[at + color]];
        return Math.abs(a - b) <= close;
      });
      if (!isSame && !(isThere(one, other, x, y) && isThere(other, one, x, y))) {
        found.push(`${x},${y}`);
      }
    }
  }
  return { pixels: found.length, first: found.slice(0, 8) };
}
