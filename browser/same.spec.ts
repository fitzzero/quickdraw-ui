// Random screens. They have everything in them that a drawing can have, and often too little room for it.
import { expect, test } from "playwright/test";
import { drawnBy, flip, openPage } from "./pages";
import { expectSame } from "./pictures";

const SCREENS = 700;
const PICTURES = 40;

test("both lay out random screens the same way", async ({ page, browserName }) => {
  await page.goto(`/same/index.html?screens=${SCREENS}`);
  const result = page.locator("#result[data-different]");
  await expect(result).toBeAttached({ timeout: 50_000 });
  console.log(`${browserName}: ${await result.textContent()}`);
  expect(await result.getAttribute("data-different")).toBe("0");
  // Nobody sees half a pixel. But on a screen with one pixel for each, the two agree to the hundredth.
  const worst = await result.getAttribute("data-worst");
  expect(Number(await result.getAttribute("data-most")), worst ?? "").toBeLessThan(0.1);
});

for (let seed = 1; seed <= PICTURES; seed++) {
  test(`both draw random screen ${seed} the same way`, async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openPage(page, `random/${seed}`);
    await expect(page.locator("[data-picture=coming]")).toHaveCount(0);
    const engine = await page.screenshot();
    await flip(page);
    await drawnBy(page, "HTML");
    // Some boxes are so narrow that every letter has a line of its own. It may stand half a pixel off.
    await expectSame(page, info, { html: await page.screenshot(), engine }, { close: 130 });
  });
}
