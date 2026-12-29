// What code draws in a list ends where that ends, also at its round corners. It's the same in every program that draws a page, and
// in the browser.
import { expect, test } from "playwright/test";
import { expectBoth } from "./looks";
import { runApp } from "./run-app";
import type { App } from "./strip-app";
import { drawn } from "./talk";
import { quiet } from "./waits";

type Shown = Window & { app: App };
/** So wide, all of its boxes begin on whole pixels of any screen. */
const SIZE = { width: 900, height: 480 };
test.use({ viewport: SIZE });

for (const look of ["bones", "flat", "solid"] as const) {
  test(`round corners of a list cut off what code draws in it, in ${look}`, async ({
    page,
  }, info) => {
    page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
    await runApp(page, "strip-app.ts", [SIZE.width, SIZE.height], false);
    await page.evaluate((one) => (window as unknown as Shown).app.wear(one), look);
    const list = page.locator(".v");
    for (const top of [0, 30]) {
      await list.evaluate((one, to) => {
        one.scrollTop = to;
      }, top);
      await drawn(page);
      await quiet(page);
      await expectBoth(page, info, list);
    }
  });
}
