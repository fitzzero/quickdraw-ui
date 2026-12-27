// Random screens. They have everything in them that a drawing can have, and often too little room for it.
import { expect, test } from "playwright/test";
import { drawnBy, flip, openPage } from "./pages";
import { expectFaces, expectSame } from "./pictures";

const PICTURES = 40;

for (const [what, asked] of [
  ["random screens", "screens=700&menus=0"],
  // Two of them have boxes that share the room in a list which opens at its end, and is as high as what is in it.
  ["six more", "screens=6&from=2914&menus=0"],
  // Each in five windows, before somebody scrolls everything in it and after that.
  ["200 random screens with a menu at any of their boxes", "screens=0&menus=200"],
] as const) {
  test(`both lay out ${what} the same way`, async ({ page, browserName }) => {
    await page.goto(`/same/index.html?${asked}`);
    const result = page.locator("#result[data-different]");
    await expect(result).toBeAttached({ timeout: 50_000 });
    console.log(`${browserName}: ${await result.textContent()}`);
    expect(await result.getAttribute("data-different")).toBe("0");
    // Nobody sees half a pixel. But on a screen with one pixel for each, the two agree to the hundredth.
    const worst = await result.getAttribute("data-worst");
    expect(Number(await result.getAttribute("data-most")), worst ?? "").toBeLessThan(0.1);
  });
}

for (let seed = 1; seed <= PICTURES; seed++) {
  test(`both draw random screen ${seed} the same way`, async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openPage(page, `random/${seed}`);
    await expectFaces(page);
    const engine = await page.screenshot();
    await flip(page);
    await drawnBy(page, "HTML");
    // Some boxes are so narrow that every letter has a line of its own. It may stand half a pixel off.
    await expectSame(page, info, { html: await page.screenshot(), engine }, { close: 130 });
  });
}

test("a text in the middle of a random screen centers each of its lines in both", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPage(page, "random/27");
  const centered = page
    .locator("p:not([hidden])")
    .filter({ hasText: "Somebody left a perfectly fine umbrella in the reading room again." });
  const offsets = await centered.evaluate((element) => {
    const node = element.firstChild;
    if (!(node instanceof Text)) {
      return [];
    }
    const range = document.createRange();
    range.selectNodeContents(node);
    const left = element.getBoundingClientRect().left;
    return [...range.getClientRects()].map((rect) => Math.round(rect.left - left));
  });
  expect(offsets.length).toBeGreaterThan(1);
  expect(Math.max(...offsets)).toBeGreaterThan(4);
});
