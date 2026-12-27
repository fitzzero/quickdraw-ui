// A browser at 125 %, as on many laptops. There, most boxes begin or end between two pixels of the screen, and so does a
// picture that is cut off. All of them still have to lie where the browser has them.
import { expect, type Page, test } from "playwright/test";
import { expectOnPixels, open, people, setPlain, settled, there } from "./faces";
import { Gallery } from "./gallery";
import { expectSame } from "./pictures";

const ZOOM = 1.25;
const gallery = new Gallery();
test.beforeAll(() => gallery.open());
test.afterAll(() => gallery.close());
test.use({
  // Ten pictures fit beside each other. And it's a whole number of pixels on the screen, or Safari would stretch the page.
  viewport: { width: 440, height: 700 },
  deviceScaleFactor: ZOOM,
  launchOptions: async ({ browserName, launchOptions }, give) => {
    // Otherwise, Chrome lays out a page without any zoom, and makes a picture of that larger.
    const args = [...(launchOptions.args ?? []), `--force-device-scale-factor=${ZOOM}`];
    await give(browserName === "chromium" ? { ...launchOptions, args } : launchOptions);
  },
});

async function expectBoth(page: Page, count: number, isExact: boolean): Promise<void> {
  await there(page, count);
  expect(await page.evaluate(() => devicePixelRatio)).toBe(ZOOM);
  const engine = await page.screenshot();
  await setPlain(page, true);
  await settled(page);
  const pictures = { html: await page.screenshot(), engine };
  await expectOnPixels(page, pictures, count);
  if (isExact) {
    // Nothing is even one pixel further out.
    await expectSame(page, test.info(), pictures, { reach: 0, plain: 70 });
  }
}

test("at 125 %, each picture lies on the pixels of its box", async ({ page }) => {
  const says = "Ada";
  const pictures = {
    Logo: { src: gallery.at("sized"), says },
    Me: { src: gallery.at("photo"), says },
    Wide: { src: gallery.at("photo"), says },
    Whole: { src: gallery.at("clear"), says, fit: "whole" as const },
  };
  await open(page, { pictures, people: people(gallery, 5) }, { look: "lines" });
  await expectBoth(page, 9, false);
});

test("at 125 %, that's also so for pictures beside each other", async ({ page, browserName }) => {
  // Every second one is a pixel wider than the others. And the second line begins at half a pixel. Chrome rounds where a
  // picture begins that is cut off, as we do, and the others draw it between two pixels.
  const isExact = browserName === "chromium";
  const count = isExact ? 30 : 10;
  await open(page, { page: "Many", people: people(gallery, count) });
  await expectBoth(page, count, isExact);
});
