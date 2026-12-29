// Another look glides over a page on every screen, also on a phone with three pixels each way for each one of the page. There, letters
// take nine times the room, and those of two looks had none beside each other. The clock stands still here, so each test sees
// single pictures.
import { expect, type Page, test } from "playwright/test";
import type { App, Look } from "./change-app";
import { countIn, now } from "./counts";
import { LOOSE } from "./looks";
import { colorsAt, expectSame, photoOf } from "./pictures";
import { runApp } from "./run-app";

// Both pictures are kept when they differ, and a trace would take longer than the test.
test.use({ trace: "off" });
// On a slow machine, all the pictures of a change take the painter in software a while.
test.slow();

const SIZES = { phone: { width: 390, height: 844 }, desk: { width: 1360, height: 860 } };
type Held = Window & { held: Map<WebGLTexture, number> };

/** Counts what the graphics card holds for the page, in bytes. */
const watchCard = (page: Page): Promise<unknown> =>
  page.addInitScript(() => {
    const held: Held["held"] = new Map();
    Object.assign(window, { held });
    const { prototype } = WebGL2RenderingContext;
    const { texStorage2D, deleteTexture } = prototype;
    prototype.texStorage2D = function hold(...[target, levels, format, wide, high]): void {
      const one = this.getParameter(this.TEXTURE_BINDING_2D) as WebGLTexture;
      held.set(one, wide * high * (format === this.RGBA8 ? 4 : 16));
      texStorage2D.call(this, target, levels, format, wide, high);
    };
    prototype.deleteTexture = function drop(one): void {
      held.delete(one as WebGLTexture);
      deleteTexture.call(this, one);
    };
  });
const heldBy = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const all = [...(window as unknown as Held).held.values()];
    return all.reduce((sum, one) => sum + one, 0) / 1024 / 1024;
  });

async function open(page: Page, { width, height }: (typeof SIZES)["phone"]): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ colorScheme: "light" });
  await page.clock.install();
  await countIn(page);
  await watchCard(page);
  await runApp(page, "change-app.ts", [width, height], false);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  await page.clock.runFor(500);
}
const picturesOf = async (page: Page): Promise<number> => (await now(page)).pictures;
/** Lets the page paint its next picture, and none after that. */
async function onePicture(page: Page): Promise<void> {
  const before = await picturesOf(page);
  await expect(async () => {
    await page.clock.runFor(1);
    expect(await picturesOf(page)).toBeGreaterThan(before);
  }).toPass({ intervals: [0] });
}
const wear = (page: Page, look: Look): Promise<void> =>
  page.evaluate((name) => (window as unknown as App).wear(name), look);
/** How bright the page is in its corner, where nothing stands. */
async function groundOf(page: Page): Promise<number> {
  const [color = ""] = await colorsAt(page, await photoOf(page), [[2, 2]]);
  return Number.parseInt(color.slice(1, 3), 16);
}

for (const [name, size] of Object.entries(SIZES)) {
  test(`a page full of words glides from one look to another on a ${name}`, async ({
    page,
    deviceScaleFactor,
  }, info) => {
    test.skip(name === "desk" && deviceScaleFactor === 3, "Only phones have that many pixels");
    await open(page, size);
    const atRest = await heldBy(page);
    // There and back, and there again. Each of them finds other letters in the store than its own.
    for (const [look, from, to] of [
      ["bright", 0x10, 0xf6],
      ["dark", 0xf6, 0x10],
      ["bright", 0x10, 0xf6],
    ] as const) {
      const [html, before] = [await photoOf(page), await picturesOf(page)];
      await wear(page, look);
      await onePicture(page);
      // It begins as what one saw, with all of its words. Only that nothing is on whole pixels any more.
      await expectSame(page, info, { html, engine: await photoOf(page) }, LOOSE);
      await page.clock.runFor(150);
      expect(Math.abs((await groundOf(page)) - (from + to) / 2), look).toBeLessThan(60);
      // One screen of letters more, for as long as both looks need theirs.
      expect(await heldBy(page)).toBeLessThan(atRest * 2);
      await page.clock.runFor(200);
      expect(await groundOf(page), look).toBe(to);
      expect((await picturesOf(page)) - before).toBeGreaterThan(10);
      expect(await heldBy(page)).toBeCloseTo(atRest, 1);
    }
  });
}
