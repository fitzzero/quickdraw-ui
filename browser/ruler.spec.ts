// A board has no HTML that it could ask how big words are, so it asks a canvas. Every line has to end
// where it ends on the page.
import { expect, test } from "playwright/test";
import { PATIENT } from "./waits";

const SCREENS = 700;

test("lines end at the same letter on a board and on a page", async ({ page, browserName }) => {
  await page.goto(`/same/index.html?screens=${SCREENS}&menus=0`);
  const result = page.locator("#result[data-broken]");
  await expect(result).toBeAttached(PATIENT);
  const [texts = 0, wide] = await Promise.all(
    ["texts", "wide"].map(async (name) => Number(await result.getAttribute(`data-${name}`))),
  );
  const broken = JSON.parse((await result.getAttribute("data-broken")) ?? "") as readonly string[];
  // Firefox also ends a line behind the / of a web address. The other two don't.
  const others = broken.filter((words) => browserName !== "firefox" || !words.startsWith("http"));
  console.log(`${browserName}: ${texts} texts, ${broken.length} break elsewhere: ${others.join()}`);
  expect(texts).toBeGreaterThan(5600);
  // With some fonts, Chrome makes a closing bracket half as wide where a line would be too long. A
  // canvas knows nothing about that, so a few Japanese lines end one word earlier on a board.
  expect(others.length, others.join("\n")).toBeLessThan(texts / 300);
  expect(wide).toBeLessThan(0.05);
});
