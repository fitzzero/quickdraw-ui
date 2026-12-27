// What the tests of menus know: how to find an open one, and whether it stands at its button.
import { expect, type Locator, type Page } from "playwright/test";

/** As the look says it, where the drawing says nothing. */
export const APART = 6;
/** The one that is open. By this name, its button says that it belongs to it. */
export const menu = (page: Page): Locator => page.locator("[id^=qd-]:visible");

interface Place {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}
export const placeOf = (locator: Locator): Promise<Place> =>
  locator.evaluate((element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return { left, right, top, bottom };
  });
/** The menu stands at this button, on the lower side or the upper one, with their right edges in line. */
export async function expectAt(page: Page, at: Locator, side: "below" | "above"): Promise<void> {
  const [box, own] = [await placeOf(at), await placeOf(menu(page))];
  const gap = side === "below" ? own.top - box.bottom : box.top - own.bottom;
  expect(gap).toBeCloseTo(APART, 1);
  expect(own.right).toBeCloseTo(box.right, 1);
}
