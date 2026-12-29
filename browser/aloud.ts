// The place that a screen reader listens to. It stands in a tree that is closed, so nobody finds the words of a note twice, and a
// test has to open that first.
import type { Locator, Page } from "playwright/test";

/** From the next page on, all closed trees are open. */
export async function openTrees(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const { attachShadow } = Element.prototype;
    Element.prototype.attachShadow = function attachOpen(how) {
      return attachShadow.call(this, { ...how, mode: "open" });
    };
  });
}
/** What comes in here gets read out. Nobody sees it. */
export const place = (page: Page): Locator => page.getByRole("log");
