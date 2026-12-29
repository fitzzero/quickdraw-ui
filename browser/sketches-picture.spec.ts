// What code draws looks the same, whoever draws it: the engine with its shapes, or a browser with an SVG. That's what one
// sees before the engine is there, on paper, and without a graphics card.
import { expect, test } from "playwright/test";
import { expectBoth } from "./looks";
import { runApp } from "./run-app";
import type { App } from "./sketch-app";
import { drawn } from "./talk";

type Shown = Window & { app: App };
/** So wide, all of its boxes begin on whole pixels of any screen. */
const SIZE = { width: 462, height: 460 };
test.use({ viewport: SIZE });
for (const look of ["bones", "quickdraw"] as const) {
  test(`boxes, lines, glass and light are the same in an SVG, in ${look}`, async ({
    page,
  }, info) => {
    page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
    await runApp(page, "sketch-app.ts", [SIZE.width, SIZE.height], false);
    await page.evaluate((one) => (window as unknown as Shown).app.wear(one), look);
    // It takes a while to get from one look to another.
    await page.waitForTimeout(500);
    await drawn(page);
    await expect(page.locator("canvas")).toBeVisible();
    await expect(page.locator(".qd-sketch")).toHaveCount(0);
    // Where a line bends, its light adds up. An SVG only knows how far away the line is.
    const lights = await page.getByRole("img", { name: "The picture Lights" }).boundingBox();
    const { x: left = 0, y: top = 0, width = 0, height = 0 } = lights ?? {};
    const bends = {
      left: left + width / 2 - 8,
      top,
      right: left + width,
      bottom: top + height / 2,
    };
    await expectBoth(page, info, undefined, [bends]);
  });
}
