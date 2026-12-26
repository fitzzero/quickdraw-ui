// Compares two pictures of a page: did anything move?
import { writeFile } from "node:fs/promises";
import { expect, type JSHandle, type Page, type TestInfo } from "playwright/test";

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
  const html = await read(page, pictures.html);
  const engine = await read(page, pictures.engine);
  const { pixels, first } = await page.evaluate(findMoved, { html, engine, reach, close });
  if (pixels > 0) {
    await writeFile(info.outputPath("html.png"), pictures.html);
    await writeFile(info.outputPath("engine.png"), pictures.engine);
  }
  expect(pixels, `moved at ${first.join(" ")}`).toBe(0);
}

/** The colors in some places of a picture, such as "#ffffff". */
export async function colorsAt(
  page: Page,
  picture: Buffer,
  places: readonly (readonly [x: number, y: number])[],
): Promise<readonly string[]> {
  const image = await read(page, picture);
  return image.evaluate(
    ({ data, width }, all) =>
      all.map(([x, y]) => {
        const at = (y * width + x) * 4;
        const parts = [...data.subarray(at, at + 3)];
        return `#${parts.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
      }),
    places,
  );
}

/** A browser can read a picture, so nothing else has to. */
const read = (page: Page, picture: Buffer): Promise<JSHandle<ImageData>> =>
  page.evaluateHandle(async (letters) => {
    const bytes = Uint8Array.from(atob(letters), (letter) => letter.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D;
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, image.width, image.height);
  }, picture.toString("base64"));

/** Runs in the browser, where the pictures are. */
function findMoved({
  html: one,
  engine: other,
  reach,
  close,
}: {
  html: ImageData;
  engine: ImageData;
  reach: number;
  close: number;
}): Moved {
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

/** Share of inked text pixels off by more than a tenth (26 of 255), and how many keep an emoji's own color. */
export async function offInked(
  page: Page,
  pictures: { readonly html: Buffer; readonly bare: Buffer; readonly engine: Buffer },
): Promise<{ readonly share: number; readonly colorful: number }> {
  const [html, bare, engine] = await Promise.all([
    read(page, pictures.html),
    read(page, pictures.bare),
    read(page, pictures.engine),
  ]);
  return page.evaluate(
    ({ one, empty, other }) => {
      let inked = 0;
      let off = 0;
      let colorful = 0;
      for (let at = 0; at < one.data.length; at += 4) {
        const [hr = 0, hg = 0, hb = 0] = [one.data[at], one.data[at + 1], one.data[at + 2]];
        const [br = 0, bg = 0, bb = 0] = [empty.data[at], empty.data[at + 1], empty.data[at + 2]];
        const [er = 0, eg = 0, eb = 0] = [other.data[at], other.data[at + 1], other.data[at + 2]];
        const htmlInk = Math.max(Math.abs(hr - br), Math.abs(hg - bg), Math.abs(hb - bb));
        const engineInk = Math.max(Math.abs(er - br), Math.abs(eg - bg), Math.abs(eb - bb));
        if (htmlInk > 6) {
          inked++;
          if (Math.max(Math.abs(hr - er), Math.abs(hg - eg), Math.abs(hb - eb)) > 26) {
            off++;
          }
          // `🧦` is orange-red, while the skin's inks are blue-violet or slate.
          if (engineInk > 30 && er - eb > 40) {
            colorful++;
          }
        }
      }
      return { share: off / Math.max(1, inked), colorful };
    },
    { one: html, empty: bare, other: engine },
  );
}
