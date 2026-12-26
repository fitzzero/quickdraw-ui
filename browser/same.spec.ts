// The browser and our engine lay out the same page.
import { expect, test } from "playwright/test";

const SCREENS = 2000;

test("both lay out random screens the same way", async ({ page, browserName }) => {
  await page.goto(`/same/index.html?screens=${SCREENS}`);
  const result = page.locator("#result[data-different]");
  await expect(result).toBeAttached({ timeout: 50_000 });
  console.log(`${browserName}: ${await result.textContent()}`);
  expect(await result.getAttribute("data-different")).toBe("0");
  // Nobody sees half a pixel. But on a screen with one pixel for each, the two agree to the hundredth.
  // Safari rounds the width of every word up a bit, and that adds up in a strip of thirty.
  const most = browserName === "webkit" ? 0.5 : 0.1;
  const worst = await result.getAttribute("data-worst");
  expect(Number(await result.getAttribute("data-most")), worst ?? "").toBeLessThan(most);
});
