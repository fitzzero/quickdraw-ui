// Compares two pictures of a page: did anything move?
import { writeFile } from "node:fs/promises";
import {
  expect,
  type JSHandle,
  type Page,
  type PageScreenshotOptions,
  type TestInfo,
} from "playwright/test";

/**
 * The browser has shown two more pictures on its real screen, and has said by then whatever it only says with those: that
 * something is scrolled, or has another size. `requestAnimationFrame` belongs to the clock that a test has stopped, but the
 * time of an animation goes on all the same.
 */
export const onScreen = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    // It ends with one picture of the screen, and only the one after that comes when everything is handed on.
    for (let left = 2; left > 0; left--) {
      await document.body.animate([], 1).finished;
    }
  });
/**
 * A photo of a page whose clock stands still, with all that has been drawn by now. Firefox only hands a canvas on with the next
 * picture of its real screen, and nobody waits for that one here. So without this, a quick step now and then shows the picture
 * before.
 */
export async function photoOf(page: Page, how?: PageScreenshotOptions): Promise<Buffer> {
  await onScreen(page);
  return page.screenshot(how);
}

interface Moved {
  /** Pixels that have nothing like them in the other picture, one pixel around the same place. */
  readonly pixels: number;
  readonly total: number;
  /** Where the first ones are. */
  readonly first: readonly string[];
}
/**
 * So different may a color be. Letters have soft edges, and a thin stem that stands a quarter of a pixel
 * further is lighter. A line that moved is another color altogether.
 */
const CLOSE = 64;

/** Where a thing has its side, in pixels of the page, from the corner of the picture. */
export interface Side {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}
/**
 * A browser draws a side in flat bands, and the engine lets their colors run. So there, a color can be that far off. But it
 * has to be there: without a side, one would see the page.
 */
const BANDS = 110;
interface Loosely {
  readonly reach?: number;
  readonly close?: number;
  readonly allow?: number;
  readonly plain?: number;
  readonly sides?: readonly Side[];
  /**
   * Where a browser stretches letters that it has already, as on a panel at an angle. That makes them paler, and by how much depends on
   * the font. So there it's enough when a color is the same on average, over a pixel and those around it.
   */
  readonly stretched?: readonly Side[];
}

/**
 * Fails when anything is more than one pixel of the screen away from where it is in the other picture,
 * or has another color. Then both pictures are kept beside the test's trace. `reach` is for more
 * pixels than one, and `plain` for how far a color may be off where nothing is soft.
 */
export async function expectSame(
  page: Page,
  info: TestInfo,
  pictures: { readonly html: Buffer; readonly engine: Buffer },
  { reach = 1, close = CLOSE, allow = 0, plain = 4, sides = [], stretched = [] }: Loosely = {},
): Promise<void> {
  const html = await read(page, pictures.html);
  const engine = await read(page, pictures.engine);
  const asked = { html, engine, reach, close, plain, sides, stretched, bands: BANDS };
  const { pixels, total, first } = await page.evaluate(findMoved, asked);
  const limit = Math.floor(total * allow);
  if (pixels > limit) {
    await writeFile(info.outputPath("html.png"), pictures.html);
    await writeFile(info.outputPath("engine.png"), pictures.engine);
  }
  expect(pixels, `moved at ${first.join(" ")}`).toBeLessThanOrEqual(limit);
}

/** The boxes whose picture the engine doesn't have yet, also where the browser shows it already. */
const WAITING = "[data-picture=coming],[data-picture=shown]";
/** Waits until all pictures are there that code gives. A box of more than 256 pixels goes on showing its letter. */
export const expectFaces = (page: Page): Promise<void> =>
  expect
    .poll(() =>
      page
        .locator(WAITING)
        .evaluateAll(
          (boxes: HTMLElement[]) =>
            boxes.filter(
              ({ offsetWidth, offsetHeight }) => Math.max(offsetWidth, offsetHeight) <= 256,
            ).length,
        ),
    )
    .toBe(0);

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

/** Where a picture has exactly this color, such as "#ffffff": the box around all of it, and how many pixels that is. */
export async function findColor(
  page: Page,
  picture: Buffer,
  color: string,
): Promise<{ x: number; y: number; wide: number; high: number; count: number }> {
  const image = await read(page, picture);
  return image.evaluate(({ data, width }, wanted) => {
    const [red, green, blue] = [1, 3, 5].map((at) => Number.parseInt(wanted.slice(at, at + 2), 16));
    let [left, top, right, bottom, count] = [width, data.length, -1, -1, 0];
    for (let at = 0; at < data.length; at += 4) {
      if (data[at] === red && data[at + 1] === green && data[at + 2] === blue) {
        const [x, y] = [(at / 4) % width, Math.floor(at / 4 / width)];
        [left, right] = [Math.min(left, x), Math.max(right, x)];
        [top, bottom] = [Math.min(top, y), y];
        count++;
      }
    }
    return { x: left, y: top, wide: right + 1 - left, high: bottom + 1 - top, count };
  }, color);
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
  plain,
  sides,
  stretched,
  bands,
}: {
  html: ImageData;
  engine: ImageData;
  reach: number;
  close: number;
  plain: number;
  sides: readonly Side[];
  stretched: readonly Side[];
  bands: number;
}): Moved {
  const { width, height } = one;
  /** The darkest and the lightest of a color around a pixel, and the average. */
  const around = (
    { data }: ImageData,
    x: number,
    y: number,
    color: number,
  ): readonly [least: number, most: number, average: number] => {
    let [least, most, sum, count] = [255, 0, 0, 0];
    for (let down = Math.max(0, y - reach); down <= Math.min(height - 1, y + reach); down++) {
      for (let right = Math.max(0, x - reach); right <= Math.min(width - 1, x + reach); right++) {
        const near = data[(down * width + right) * 4 + color] ?? 0;
        [least, most] = [Math.min(least, near), Math.max(most, near)];
        [sum, count] = [sum + near, count + 1];
      }
    }
    return [least, most, sum / count];
  };
  const isIn = (all: readonly Side[], x: number, y: number): boolean => {
    const [right, down] = [x / devicePixelRatio, y / devicePixelRatio];
    return all.some(
      (side) =>
        right >= side.left - 1 && right <= side.right && down >= side.top && down <= side.bottom,
    );
  };
  /** Whether two pixels can be the same thing, of which one stands a bit further. */
  const isSame = (x: number, y: number, color: number): boolean => {
    const at = (y * width + x) * 4 + color;
    const [a = 0, b = 0] = [one.data[at], other.data[at]];
    if (Math.abs(a - b) <= plain || (Math.abs(a - b) <= bands && isIn(sides, x, y))) {
      return true;
    }
    const [leastA, mostA, averageA] = around(one, x, y, color);
    const [leastB, mostB, averageB] = around(other, x, y, color);
    if (Math.abs(averageA - averageB) <= close && isIn(stretched, x, y)) {
      return true;
    }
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
  // Nearly all of them are the same number in both, and then nothing is left to look at. With three pixels for each one of the
  // page, that's nine million in a picture.
  const [here, there] = [new Uint32Array(one.data.buffer), new Uint32Array(other.data.buffer)];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (here[y * width + x] !== there[y * width + x]) {
        look(x, y);
      }
    }
  }
  return { pixels: found.length, total: width * height, first: found.slice(0, 8) };
}

/** Share of inked text pixels off by more than a tenth (26 of 255), and how many keep an emoji's own color. */
export async function offInked(
  page: Page,
  pictures: { readonly html: Buffer; readonly bare: Buffer; readonly engine: Buffer },
): Promise<{
  readonly share: number;
  readonly colorful: number;
  readonly browserColorful: number;
}> {
  const [html, bare, engine] = await Promise.all([
    read(page, pictures.html),
    read(page, pictures.bare),
    read(page, pictures.engine),
  ]);
  return page.evaluate(countOffInked, { one: html, empty: bare, other: engine });
}
function countOffInked({
  one,
  empty,
  other,
}: {
  one: ImageData;
  empty: ImageData;
  other: ImageData;
}): { share: number; colorful: number; browserColorful: number } {
  const gap = (a: Uint8ClampedArray, b: Uint8ClampedArray, at: number): number =>
    Math.max(
      Math.abs((a[at] ?? 0) - (b[at] ?? 0)),
      Math.abs((a[at + 1] ?? 0) - (b[at + 1] ?? 0)),
      Math.abs((a[at + 2] ?? 0) - (b[at + 2] ?? 0)),
    );
  // `🧦` is orange-red, and the bones have no color at all.
  const isWarm = (data: Uint8ClampedArray, at: number, ink: number): boolean =>
    ink > 30 && (data[at] ?? 0) - (data[at + 2] ?? 0) > 40;
  let [inked, off, colorful, browserColorful] = [0, 0, 0, 0];
  for (let at = 0; at < one.data.length; at += 4) {
    const htmlInk = gap(one.data, empty.data, at);
    if (htmlInk > 6) {
      inked++;
      off += gap(one.data, other.data, at) > 26 ? 1 : 0;
      browserColorful += isWarm(one.data, at, htmlInk) ? 1 : 0;
      colorful += isWarm(other.data, at, gap(other.data, empty.data, at)) ? 1 : 0;
    }
  }
  return { share: off / Math.max(1, inked), colorful, browserColorful };
}

/** How far a part of a picture is from the other one, on average, when that is moved by so many pixels of the screen. */
export interface Shift {
  readonly across: number;
  readonly down: number;
  readonly off: number;
}
/** Tries it moved by a pixel in each direction, and not at all. What fits best comes first. `clip` is in pixels of the page. */
export async function shifted(
  page: Page,
  pictures: { readonly html: Buffer; readonly engine: Buffer },
  clip: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
): Promise<readonly Shift[]> {
  const [html, engine] = [await read(page, pictures.html), await read(page, pictures.engine)];
  return page.evaluate(tryShifts, { html, engine, clip });
}
function tryShifts({
  html,
  engine,
  clip,
}: {
  html: ImageData;
  engine: ImageData;
  clip: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
}): readonly Shift[] {
  const by = devicePixelRatio;
  const [left, top] = [Math.round(clip.x * by) + 1, Math.round(clip.y * by) + 1];
  const right = Math.min(html.width, Math.round((clip.x + clip.width) * by)) - 1;
  const bottom = Math.min(html.height, Math.round((clip.y + clip.height) * by)) - 1;
  const offBy = (across: number, down: number): number => {
    let [sum, count] = [0, 0];
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const [a, b] = [(y * html.width + x) * 4, ((y + down) * html.width + x + across) * 4];
        for (let color = 0; color < 3; color++) {
          sum += Math.abs((html.data[a + color] ?? 0) - (engine.data[b + color] ?? 0));
        }
        count += 3;
      }
    }
    return sum / count;
  };
  const steps = [-1, 0, 1];
  return steps
    .flatMap((down) => steps.map((across) => ({ across, down, off: offBy(across, down) })))
    .sort((one, other) => one.off - other.off);
}
