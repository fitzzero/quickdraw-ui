// What takes a while in the garden: a box below the mouse, and the way from one look to another. The clock stands still
// here, so each test sees single frames.
import { expect, type Locator, type Page, test } from "playwright/test";
import {
  arrive,
  expectBelow,
  expectPainted,
  expectSoon,
  goAside,
  goTo,
  PATIENT,
  QUICK,
  setPlain,
  SIZES,
} from "./looks";
import { expectFaces } from "./pictures";

// Both pictures are kept when they differ, and a trace would take longer than the test.
test.use({ ...QUICK, trace: "off" });
// On a slow machine, all the pictures of a change take the painter in software a while.
test.setTimeout(120_000);

async function openGarden(page: Page, look: string): Promise<Locator> {
  await page.setViewportSize(SIZES.desk);
  await goAside(page);
  // Where both have to look the same, nothing can stand out of the page.
  await page.goto(`/garden/index.html?look=${look}&flat`);
  const app = page.locator("#app");
  await expect(app.locator("canvas")).toBeVisible(PATIENT);
  await expectFaces(page);
  return app;
}

test("a box glides to what it looks like below the mouse, whoever draws it", async ({
  page,
}, info) => {
  await page.clock.install();
  const app = await openGarden(page, "office");
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  const take = (): Promise<Buffer> => page.screenshot({ animations: "allow" });
  // What the mouse is on begins at 50 of the browser's 140 ms, and goes on ten thousand times slower from there. So it
  // stands still, however long a frame takes.
  const slowly = "transition-duration:1400000ms!important;transition-delay:-500000ms!important";
  await page.addStyleTag({ content: `#app :is(button,[data-press]):hover{${slowly}}` });
  /** Whatever glides has arrived after these two pictures. */
  const arriveAtOnce = async (): Promise<void> => {
    await page.clock.fastForward(17);
    await page.clock.fastForward(500);
  };
  for (const name of [/^New Chat/, /^Harbour picnic 3/]) {
    const box = app.getByRole("button", { name });
    await setPlain(page, true);
    await goTo(page, box);
    const glides = (): Promise<number> => box.evaluate((one) => one.getAnimations().length);
    await expect.poll(glides, PATIENT).toBeGreaterThan(0);
    const html = await take();
    await goAside(page);
    await expectBelow(box, false);
    await setPlain(page, false);
    await arriveAtOnce();
    await goTo(page, box);
    // The first of these is the one in which it begins.
    await page.clock.runFor(17);
    await page.clock.runFor(50);
    await expectSoon(page, info, html, take);
    // It has to be back before the next one begins.
    await goAside(page);
    await expectBelow(box, false);
    await arriveAtOnce();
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
  /** Only the page itself. The switch below it, and what is around both, have a time of their own. */
  const take = async (): Promise<Buffer> => {
    const clip = (await page.locator("#app").boundingBox()) ?? undefined;
    return page.screenshot({ ...(clip && { clip }) });
  };
  const drawnByBrowser = async (look: string): Promise<Buffer> => {
    await openGarden(page, look);
    await setPlain(page, true);
    return take();
  };
  const [goal, start] = [await drawnByBrowser("quickdraw"), await drawnByBrowser("office")];
  await setPlain(page, false);
  await page.clock.runFor(500);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  await expectSoon(page, info, start, take);
  const [before, first] = [await pictures(page), await take()];

  await page.keyboard.press("3");
  await page.clock.runFor(17);
  await expectSoon(page, info, start, take);
  await page.clock.runFor(140);
  await expectPainted(page);
  await expect.poll(async () => (await take()).equals(first), PATIENT).toBe(false);
  expect(await pictures(page)).toBeGreaterThan(before + 5);
  await page.clock.runFor(180);
  await expectSoon(page, info, goal, take);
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
  await expect.poll(() => pictures(page), PATIENT).toBeGreaterThan(0);
  await arrive(page);
  const before = await pictures(page);
  await page.keyboard.press("3");
  await arrive(page);
  expect(await pictures(page)).toBe(before + 1);
});
