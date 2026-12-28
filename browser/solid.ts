// What the tests of things with a thickness have in common. The clock stands still in all of them, so one picture comes
// after the other, and each of them is there to be looked at.
import { expect, type Locator, type Page } from "playwright/test";
import { photoOf } from "./pictures";
import { runApp } from "./run-app";
import type { App, Box, Differ, Ink, Picture, State } from "./solid-app";

export type Hatch = Window & { app: App };
export const WINDOW = { width: 480, height: 600 };
export const NAMES = "Ada Ben Cleo Dan Ella Finn Gia Hugo Iris Jon Kira Leo".split(" ");
/** So long a thing takes to come, or to go back, in milliseconds. */
export const TAKES = 140;

export const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((next) => (window as unknown as Hatch).app.set(next), change);
/** All pictures since somebody has asked for them. */
export const pictures = (page: Page): Promise<readonly Picture[]> =>
  page.evaluate(() => (window as unknown as Hatch).app.pictures.splice(0));
export const pressed = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Hatch).app.pressed.splice(0));
/** Everything that the page has said is wrong with it. */
export const said = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Hatch).app.said);
/** Which things aren't at rest right now. */
export const raised = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Hatch).app.now().raised);
export async function open(page: Page, state: Partial<State> = {}, isPlain = false): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  // Where the mouse of the screen is, no test knows.
  await page.mouse.move(WINDOW.width - 1, WINDOW.height - 1);
  await page.clock.install();
  await runApp(page, "solid-app.ts", [WINDOW.width, WINDOW.height], isPlain);
  await set(page, { things: NAMES, ...state });
  await page.clock.runFor(500);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  await page.clock.runFor(500);
  await pictures(page);
}
/** A row or a card. */
export const thingOf = (page: Page, name: string): Locator =>
  page.locator("[data-press]").filter({ has: page.getByText(name, { exact: true }) });
export async function boxOf(one: Locator): Promise<Box> {
  const { x, y, width, height } = (await one.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  return [x, y, x + width, y + height];
}
/**
 * Whether what stands on a leaning element can be compared with the engine's picture. Without a graphics card, WebKit knows
 * where that element is, but it paints it without the perspective, on any page (measured with a bare `translateZ`).
 */
export const paintsDepth = (browserName: string): boolean => browserName !== "webkit";
/** Waits until a browser has shown all that is drawn. Its own frames don't go by our clock. */
async function shown(page: Page): Promise<void> {
  await page.evaluate(async () => {
    // Without a graphics card, all that is to be drawn can take longer than a frame. Asking for a pixel waits for that.
    const gl = document
      .querySelector<HTMLCanvasElement>("canvas:not([hidden])")
      ?.getContext("webgl2");
    gl?.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    for (let frames = 0; frames < 2; frames++) {
      await new Promise<void>((then) => {
        // It hears of that with the next frame, whatever stands there.
        const watcher = new IntersectionObserver(() => {
          watcher.disconnect();
          then();
        });
        watcher.observe(document.documentElement);
      });
    }
  });
}
/** A photo of the window, with the last picture of the engine in it, however long a painter in software takes for that. */
export async function see(page: Page): Promise<Buffer> {
  await shown(page);
  return photoOf(page);
}
const lettersOf = (picture: Buffer): string => picture.toString("base64");
/** Where one sees something in this color, such as the ring around the focus or marked words. */
export async function find(page: Page, ink: Ink): Promise<Box> {
  const picture = lettersOf(await see(page));
  return page.evaluate(([png, color]) => (window as unknown as Hatch).app.find(png, color), [
    picture,
    ink,
  ] as const);
}
/** These two pictures are the same to the pixel. */
export const SAME: Differ = { pixels: 0, first: [] };
/** Where these two pictures aren't the same to the pixel, other than in one of these boxes. */
export const differ = (
  page: Page,
  one: Buffer,
  other: Buffer,
  but: readonly Box[] = [],
): Promise<Differ> =>
  page.evaluate((all) => (window as unknown as Hatch).app.differ(...all), [
    lettersOf(one),
    lettersOf(other),
    but,
  ] as const);
/** How much the words in this box are still the same after they have gone about so far down. */
export const follow = (
  page: Page,
  before: Buffer,
  after: Buffer,
  around: Box,
  down: number,
): Promise<number> =>
  page.evaluate((all) => (window as unknown as Hatch).app.follow(...all), [
    lettersOf(before),
    lettersOf(after),
    around,
    down,
  ] as const);
/**
 * Lets everything arrive that is on its way, in as few pictures as possible. Without a graphics card, a large one takes so long
 * that a second full of them would keep a browser busy for minutes.
 */
export async function arrive(page: Page): Promise<void> {
  await page.clock.runFor(20);
  await page.clock.fastForward(1000);
  await page.clock.runFor(40);
}
/**
 * Waits until nothing runs any more, and says what still does if that never ends. One thing can come after the other: a card
 * glides below the mouse and comes up, and then a button of it is there. And a browser says some of it with its next frame
 * only, such as that it has scrolled.
 */
export async function quiet(page: Page): Promise<readonly string[]> {
  let last: readonly string[] = [];
  for (let round = 0; round < 8; round++) {
    await pictures(page);
    await shown(page);
    await arrive(page);
    last = (await pictures(page)).map(({ raised: up }) => up.join());
    if (round > 0 && last.length === 0) {
      return [];
    }
  }
  return last;
}
/** Puts the mouse there, and waits until everything has come that comes by that. */
export async function goTo(page: Page, x: number, y: number): Promise<void> {
  await page.mouse.move(x, y);
  await page.clock.runFor(TAKES * 3);
}

const far = (one: Box, other: Box): number =>
  Math.max(...one.map((side, k) => Math.abs(side - (other[k] ?? 0))));
/** On each row are a picture and a button. */
const BOXES = 3;
/**
 * So far is an element from its thing at most, in pixels. Both round, so it's never nothing. On the way, one that nobody sees
 * goes along in steps, and so does the one that it stands on.
 */
const [THERE, ON_ITS_WAY] = [1, 4.5];
/** What a test knows about these pictures. */
interface About {
  /** So many rows that somebody has taken away have no element any more, and one still sees them go. */
  readonly gone?: number;
  /** One sees the focus on it, or marked words. So it's right there in every picture. */
  readonly isSeen?: boolean;
}
/** Everything on a thing is drawn where the browser has its element. The last of these pictures shows how it ends. */
export function expectAlong(
  all: readonly Picture[],
  { gone = 0, isSeen = false }: About = {},
): void {
  expect(all.length).toBeGreaterThan(0);
  for (const [k, { drawn, twin, raised: names }] of all.entries()) {
    const most = isSeen || k === all.length - 1 ? THERE : ON_ITS_WAY;
    const nearest = (box: Box): number => Math.min(...twin.map((one) => far(box, one)));
    const lost = drawn.filter((box) => nearest(box) > most).map((box) => [nearest(box), ...box]);
    const says = `drawn, but no element is there: ${JSON.stringify(lost)}. Up are: ${names.join(", ")}`;
    expect([0, gone * BOXES], says).toContain(lost.length);
    // Whatever isn't at rest is a box that one sees.
    expect(drawn.length).toBeGreaterThanOrEqual(names.length);
  }
}
