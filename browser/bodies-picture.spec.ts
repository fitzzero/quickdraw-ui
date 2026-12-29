// Something round is the same body whoever draws it: the engine by a formula for each pixel, or a browser with gradients.
import { expect, test } from "playwright/test";
import { expectBoth } from "./looks";
import { runApp } from "./run-app";
import { quiet } from "./waits";

/** So wide, all of its boxes begin on whole pixels of any screen. */
const SIZE = { width: 462, height: 260 };
test.use({ viewport: SIZE });
test("balls, tubes and lines with light on them are the same in an SVG", async ({ page }, info) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await runApp(page, "bodies-app.ts", [SIZE.width, SIZE.height], false);
  await quiet(page);
  await expect(page.locator(".qd-sketch")).toHaveCount(0);
  await expectBoth(page, info);
});
