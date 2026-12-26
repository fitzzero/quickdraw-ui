// The engine's picture lies exactly on the page that the browser draws.
import { expect, test } from "playwright/test";
import { drawnBy, flip, openPage, PAGES } from "./pages";
import { expectSame, offInked } from "./pictures";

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
  await page.evaluate(() => {
    let headWrites = 0;
    new MutationObserver((records) => {
      headWrites += records.length;
    }).observe(document.head, { childList: true, attributes: true, subtree: true });
    Object.assign(window, { getHeadWrites: () => headWrites });
  });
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
  expect(
    await page.evaluate(() =>
      (window as unknown as { getHeadWrites: () => number }).getHeadWrites(),
    ),
  ).toBe(0);
  expect(await page.evaluate(() => document.head.querySelectorAll("div[hidden]").length)).toBe(1);
  expect(await page.evaluate(() => document.head.querySelectorAll("canvas").length)).toBe(0);
  const engine = await page.screenshot();
  await flip(page);
  await drawnBy(page, "HTML");
  await expectSame(page, info, { html: await page.screenshot(), engine });
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`letters are as dark as the browser's own, and emoji keep their colors: ${colorScheme}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme });
    // Title, button, plain words, Arabic, and a colored sock, without the `-6px` box-name badges.
    const bands = [
      { x: 20, y: 20, width: 350, height: 42 },
      { x: 28, y: 100, width: 330, height: 220 },
    ] as const;
    await page.goto("/chats/index.html?shipped&every=0");
    await expect(page.locator("canvas")).toBeVisible();
    const engine = await Promise.all(bands.map((clip) => page.screenshot({ clip })));

    await page.goto("/chats/index.html?shipped&every=0&plain");
    await expect(page.locator(".qd")).toBeVisible();
    const html = await Promise.all(bands.map((clip) => page.screenshot({ clip })));

    await page.addStyleTag({
      content:
        ".qd,.qd *,.qd [data-edge]::before,.qd [data-top]::before,.qd [data-middle]::before{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:0 0 0 transparent!important}",
    });
    const bare = await Promise.all(bands.map((clip) => page.screenshot({ clip })));

    const [head, rows] = await Promise.all(
      bands.map((_, at) =>
        offInked(page, {
          html: html[at] as Buffer,
          bare: bare[at] as Buffer,
          engine: engine[at] as Buffer,
        }),
      ),
    );
    expect(head?.share).toBeLessThanOrEqual(0.015);
    expect(rows?.share).toBeLessThanOrEqual(0.015);
    expect(rows?.browserColorful).toBeGreaterThan(0);
    expect(rows?.colorful).toBeGreaterThanOrEqual((rows?.browserColorful ?? 0) * 0.8);
  });
}
