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
 * Fails when anything is more than one pixel of the screen away from where it is in the other picture,
 * or has another color. Then both pictures are kept beside the test's trace. `reach` is for more
 * pixels than one.
 */
export async function expectSame(
  page: Page,
  info: TestInfo,
  pictures: { readonly html: Buffer; readonly engine: Buffer },
  { reach = 1, close = CLOSE } = {},
): Promise<void> {
  const both = [pictures.html, pictures.engine].map((picture) => picture.toString("base64"));
  const { pixels, first } = await page.evaluate(findMoved, { pictures: both, reach, close });
  if (pixels > 0) {
    await writeFile(info.outputPath("html.png"), pictures.html);
    await writeFile(info.outputPath("engine.png"), pictures.engine);
  }
  expect(pixels, `moved at ${first.join(" ")}`).toBe(0);
}

/** Runs in the browser, because that can read a picture. */
async function findMoved({
  pictures,
  reach,
  close,
}: {
  pictures: string[];
  reach: number;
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
  /** The darkest and the lightest of a color around a pixel. */
  const around = ({ data }: ImageData, x: number, y: number, color: number): [number, number] => {
    let [least, most] = [255, 0];
    for (let down = Math.max(0, y - reach); down <= Math.min(height - 1, y + reach); down++) {
      for (let right = Math.max(0, x - reach); right <= Math.min(width - 1, x + reach); right++) {
        const near = data[(down * width + right) * 4 + color] ?? 0;
        [least, most] = [Math.min(least, near), Math.max(most, near)];
      }
    }
    return [least, most];
  };
  /** Whether two pixels can be the same thing, of which one stands a bit further. */
  const isSame = (x: number, y: number, color: number): boolean => {
    const at = (y * width + x) * 4 + color;
    const [a = 0, b = 0] = [one.data[at], other.data[at]];
    if (Math.abs(a - b) <= 4) {
      return true;
    }
    const [[leastA, mostA], [leastB, mostB]] = [
      around(one, x, y, color),
      around(other, x, y, color),
    ];
    // In the middle of a plain color, nothing is soft.
    const isPlain = mostA - leastA <= 2 && mostB - leastB <= 2;
    const isNear =
      a >= leastB - close && a <= mostB + close && b >= leastA - close && b <= mostA + close;
    return !isPlain && isNear;
  };
  const found: string[] = [];
  const look = (x: number, y: number): void => {
    if (![0, 1, 2].every((color) => isSame(x, y, color))) {
      found.push(`${x},${y}`);
    }
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      look(x, y);
    }
  }
  return { pixels: found.length, first: found.slice(0, 8) };
}
