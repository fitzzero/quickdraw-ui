// The engine's picture lies exactly on the page that the browser draws.
import { test } from "playwright/test";
import { drawnBy, flip, openPage, PAGES } from "./pages";
import { expectSame } from "./pictures";

for (const { key, width, height } of PAGES) {
  test(`nothing moves when the engine takes over: ${key}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await openPage(page, key);
    const engine = await page.screenshot();
    await flip(page);
    await drawnBy(page, "HTML");
    const html = await page.screenshot();
    await expectSame(page, info, { html, engine });
  });
}

test("letters stay right when there are more of them than fit into the store", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPage(page, "chats/300 chats");
  // Down in steps and up again, so that every row comes into view.
  for (let step = 1; step <= 60; step++) {
    await page.evaluate(
      async (to) => {
        document.querySelector(".v")?.scrollTo({ top: to * 24_600 });
        await new Promise(requestAnimationFrame);
      },
      Math.min(step, 60 - step + 8) / 60,
    );
  }
  const engine = await page.screenshot();
  await flip(page);
  await drawnBy(page, "HTML");
  await expectSame(page, info, { html: await page.screenshot(), engine });
});
