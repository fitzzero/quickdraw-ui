// When the engine can't draw, the HTML is the page.
import { type Page, test } from "playwright/test";
import { quiet } from "./board";
import { drawnBy, flip, openPage } from "./pages";
import { expectSame } from "./pictures";

const KEY = "chats/Chats";

/** Takes the graphics card away from the page. What comes back gives it back. */
async function loseCard(page: Page): Promise<() => Promise<void>> {
  const card = await page.evaluateHandle(() => {
    const board = document.getElementById("board")?.firstElementChild?.shadowRoot;
    const canvas = (board ?? document).querySelector("canvas");
    const lose = canvas?.getContext("webgl2")?.getExtension("WEBGL_lose_context");
    lose?.loseContext();
    return lose;
  });
  return () => card.evaluate((lose) => lose?.restoreContext());
}

test("the HTML is the page again when the graphics card goes away", async ({ page }, info) => {
  await openPage(page, KEY);
  await flip(page);
  await drawnBy(page, "HTML");
  const html = await page.screenshot();
  await flip(page);
  await drawnBy(page, "Engine");

  const giveBack = await loseCard(page);
  await drawnBy(page, "HTML");
  await expectSame(page, info, { html, engine: await page.screenshot() });
  await giveBack();
  await drawnBy(page, "Engine");
  await expectSame(page, info, { html, engine: await page.screenshot() });
});

test("a board is as before once the graphics card is back, from each side", async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.goto("/board/index.html?demo");
  for (const face of ["1", "2", "4"]) {
    await page.keyboard.press(face);
    await quiet(page);
    const before = await page.screenshot();
    const giveBack = await loseCard(page);
    await giveBack();
    await quiet(page);
    await expectSame(page, info, { html: before, engine: await page.screenshot() });
  }
});

test("on paper, and in somebody's own colors, the HTML is the page", async ({ page }) => {
  await openPage(page, KEY);
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  await drawnBy(page, "HTML");
  await page.evaluate(() => dispatchEvent(new Event("afterprint")));
  await drawnBy(page, "Engine");
  await page.emulateMedia({ forcedColors: "active" });
  await drawnBy(page, "HTML");
  await page.emulateMedia({ forcedColors: "none" });
  await drawnBy(page, "Engine");
});
