// What the tests of things with a thickness have in common. The clock stands still in all of them, so one picture comes
// after the other, and each of them is there to be looked at.
import { expect, type Locator, type Page } from "playwright/test";
import { runApp } from "./run-app";
import type { App, Box, Ink, Picture, State } from "./solid-app";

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
/** Where one sees something in this color, such as the ring around the focus or marked words. */
export async function find(page: Page, ink: Ink): Promise<Box> {
  const picture = (await page.screenshot()).toString("base64");
  return page.evaluate(([png, color]) => (window as unknown as Hatch).app.find(png, color), [
    picture,
    ink,
  ] as const);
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
 * Everything on a thing is drawn where the browser has its element. Both round, so they can be a part of a pixel apart. A row
 * that somebody has taken away while it was up has no element any more, and one still sees it go.
 */
export function expectAlong({ drawn, twin, raised: names }: Picture, gone = 0): void {
  const lost = drawn.filter((box) => twin.every((one) => far(box, one) > 0.8));
  const says = `drawn, but no element is there: ${JSON.stringify(lost)}. Up are: ${names.join(", ")}`;
  expect([0, gone * BOXES], says).toContain(lost.length);
  // Whatever isn't at rest is a box that one sees.
  expect(drawn.length).toBeGreaterThanOrEqual(names.length);
}
