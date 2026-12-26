// A board has no HTML that it could ask how big words are, so it asks a canvas. Every line has to end
// where it ends on the page.
import { expect, test } from "playwright/test";

const SCREENS = 1000;

test("lines end at the same letter on a board and on a page", async ({ page, browserName }) => {
  await page.goto(`/same/index.html?screens=${SCREENS}`);
  const result = page.locator("#result[data-broken]");
  await expect(result).toBeAttached({ timeout: 50_000 });
  const [texts, wide] = await Promise.all(
    ["texts", "wide"].map(async (name) => Number(await result.getAttribute(`data-${name}`))),
  );
  const broken = JSON.parse((await result.getAttribute("data-broken")) ?? "") as readonly string[];
  // Firefox also ends a line behind the / of a web address. The other two don't.
  const others = broken.filter((words) => browserName !== "firefox" || !words.startsWith("http"));
  console.log(`${browserName}: ${texts} texts, ${broken.length} break elsewhere: ${others.join()}`);
  expect(texts).toBeGreaterThan(8000);
  // A letter can stand a quarter of a pixel closer to another one, and sometimes that's what's missing.
  expect(others.length, others.join("\n")).toBeLessThan(3);
  expect(wide).toBeLessThan(0.05);
});
