// What takes a while in the garden: a box below the mouse, and the way from one look to another. The clock stands still
// here, so each test sees single frames.
import { expect, type Locator, type Page, test } from "playwright/test";
import { arrive, type Hatched, LOOSE, QUICK, SIZES } from "./looks";
import { expectSame } from "./pictures";

// Both pictures are kept when they differ, and a trace would take longer than the test.
test.use({ ...QUICK, trace: "off" });

async function openGarden(page: Page, look: string): Promise<Locator> {
  await page.setViewportSize(SIZES.desk);
  await page.goto(`/garden/index.html?look=${look}`);
  const app = page.locator("#app");
  await expect(app.locator("canvas")).toBeVisible();
  return app;
}

test("a box glides to what it looks like below the mouse, whoever draws it", async ({
  page,
}, info) => {
  await page.clock.install();
  const app = await openGarden(page, "office");
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  const setPlain = (isPlain: boolean): Promise<void> =>
    page.evaluate((is) => (window as unknown as Hatched).setPlain(is), isPlain);
  /** Until the page has heard of the mouse, and until one sees what it painted. That's a bit later in Firefox. */
  const shown = (): Promise<void> => page.waitForTimeout(100);
  await page.evaluate(() => {
    document.addEventListener("transitionrun", () => {
      for (const glide of document.getAnimations()) {
        glide.pause();
        glide.currentTime = 50;
      }
    });
  });
  for (const name of [/^New Chat/, /^Harbour picnic 3/]) {
    const box = app.getByRole("button", { name });
    await box.hover();
    await shown();
    // The first of these is the one in which it begins.
    await page.clock.runFor(17);
    await page.clock.runFor(50);
    await shown();
    const engine = await page.screenshot({ animations: "allow" });
    await page.mouse.move(700, 5);
    await setPlain(true);
    await box.hover();
    await shown();
    const html = await page.screenshot({ animations: "allow" });
    await expectSame(page, info, { html, engine }, LOOSE);
    // It has to be back before the next one begins.
    await page.mouse.move(700, 5);
    await shown();
    await setPlain(false);
    await page.clock.runFor(500);
  }
});

/** How many pictures the page has painted so far. */
const pictures = (page: Page): Promise<number> =>
  page.evaluate(() => (window as unknown as { pictures: number }).pictures);
const countPictures = (page: Page): Promise<unknown> =>
  page.addInitScript(() => {
    Object.assign(window, { pictures: 0 });
    const { prototype } = WebGL2RenderingContext;
    const paint = prototype.drawArraysInstanced;
    prototype.drawArraysInstanced = function count(...shapes): void {
      if ((this.canvas as HTMLElement).parentElement?.id === "app") {
        (window as unknown as { pictures: number }).pictures++;
      }
      paint.apply(this, shapes);
    };
  });

test("another look takes 300 ms: it starts as one was, ends as the other is, and then nothing runs", async ({
  page,
}, info) => {
  await countPictures(page);
  await page.emulateMedia({ colorScheme: "light" });
  await page.clock.install();
  await openGarden(page, "quickdraw");
  await page.clock.runFor(500);
  const goal = await page.screenshot();
  await openGarden(page, "office");
  await page.clock.runFor(500);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  const start = await page.screenshot();
  const before = await pictures(page);

  await page.keyboard.press("3");
  await page.clock.runFor(17);
  await expectSame(page, info, { html: start, engine: await page.screenshot() });
  await page.clock.runFor(140);
  const middle = await page.screenshot();
  expect(middle.equals(start)).toBe(false);
  expect(await pictures(page)).toBeGreaterThan(before + 5);
  await page.clock.runFor(180);
  const end = await page.screenshot();
  await expectSame(page, info, { html: goal, engine: end });
  // A picture for each frame of these 300 ms, and one for the end.
  const after = await pictures(page);
  expect(after - before).toBeLessThanOrEqual(21);
  await page.clock.runFor(2000);
  expect(await pictures(page)).toBe(after);
});

test("whoever wants less motion gets another look at once", async ({ page }) => {
  await countPictures(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openGarden(page, "office");
  await expect.poll(() => pictures(page)).toBeGreaterThan(0);
  await arrive(page);
  const before = await pictures(page);
  await page.keyboard.press("3");
  await arrive(page);
  expect(await pictures(page)).toBe(before + 1);
});
