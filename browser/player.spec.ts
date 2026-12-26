// Shapes of one's own on a canvas, without a drawing.
import { expect, test } from "playwright/test";
import { colorsAt } from "./pictures";

test("draws a box with round corners, and the page shines through around it", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 300 });
  await page.goto("/box/index.html");
  const picture = await page.screenshot();
  // In its middle, in its corner, which is too round to reach that far, and beside it.
  const [middle, corner, beside] = await colorsAt(page, picture, [
    [200, 150],
    [41, 51],
    [10, 10],
  ]);
  expect(middle).toBe("#9775fa");
  expect(beside).not.toBe(middle);
  expect(corner).toBe(beside);
});
