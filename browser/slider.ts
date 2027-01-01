// A slider as somebody finds it on a page: by its name, where they see its knob, and where a hand goes for a number.
import type { Locator, Page } from "playwright/test";

export const slider = (page: Page, name: string): Locator =>
  page.getByRole("slider", { name, exact: true });
/** The knob is so large, and its middle never gets nearer to an end than half of that. */
const KNOB = 20;
export interface Point {
  readonly x: number;
  readonly y: number;
}
/** A place on its line: 0 at the left end, and 1 at the right one. */
export async function placeOn(what: Locator, share: number): Promise<Point> {
  const { x, y, width, height } = (await what.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  return { x: x + KNOB / 2 + share * (width - KNOB), y: y + height / 2 };
}
export async function moveTo(page: Page, what: Locator, share: number, steps = 1): Promise<void> {
  const { x, y } = await placeOn(what, share);
  await page.mouse.move(x, y, { steps });
}
/** Takes its knob at the first of these places, and pulls it to all others. The hand is still down then. */
export async function pull(page: Page, what: Locator, ...shares: readonly number[]): Promise<void> {
  const [from = 0, ...others] = shares;
  await moveTo(page, what, from);
  await page.mouse.down();
  for (const share of others) {
    await moveTo(page, what, share, 4);
  }
}
/** Where one sees the knob, from 0 to 1, or that there's none. It lies right behind the element. */
export const knobOf = (what: Locator): Promise<string> =>
  what.evaluate((one) => {
    const line = one.nextElementSibling as HTMLElement;
    return line.hasAttribute("style") ? line.style.getPropertyValue("--at") : "none";
  });
