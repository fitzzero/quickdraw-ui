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
type From = Parameters<App["wear"]>[1];
const wear = (page: Page, look: Look, from?: From): Promise<void> =>
  page.evaluate(([name, at]) => (window as unknown as App).wear(name, at), [look, from] as const);
/** How bright the page is in its corner, where nothing stands. */
async function groundOf(page: Page): Promise<number> {
  const [color = ""] = await colorsAt(page, await photoOf(page), [[2, 2]]);
  return Number.parseInt(color.slice(1, 3), 16);
}

/** The ground of both looks. */
const [DARK, BRIGHT] = [0x10, 0xf6];
for (const [name, size] of Object.entries(SIZES)) {
  test.describe(`on a ${name}`, () => {
    test.beforeEach(({ deviceScaleFactor }) => {
      test.skip(name === "desk" && deviceScaleFactor === 3, "Only phones have that many pixels");
    });
    test("a page full of words glides from one look to another", async ({ page }, info) => {
      await open(page, size);
      const atRest = await heldBy(page);
      // There and back, and there again. Each of them finds other letters in the store than its own.
      for (const [look, from, to] of [
        ["bright", DARK, BRIGHT],
        ["dark", BRIGHT, DARK],
        ["bright", DARK, BRIGHT],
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

    test("a look comes as a wave from where somebody has pressed", async ({ page }, info) => {
      await open(page, size);
      const atRest = await heldBy(page);
      // The corner of the page is where somebody has pressed, and the next time it's the last to change.
      for (const [look, from, start, end, isFar] of [
        ["bright", [0, 0], DARK, BRIGHT, false],
        ["dark", [size.width, size.height], BRIGHT, DARK, true],
      ] as const) {
        const html = await photoOf(page);
        await wear(page, look, from);
        await onePicture(page);
        await expectSame(page, info, { html, engine: await photoOf(page) }, LOOSE);
        await page.clock.fastForward(380);
        const first = await groundOf(page);
        expect(Math.abs(first - (isFar ? start : end)), look).toBeLessThan(isFar ? 3 : 40);
        expect(await heldBy(page)).toBeLessThan(atRest * 2);
        await page.clock.fastForward(240);
        const next = await groundOf(page);
        expect(Math.abs(next - (isFar ? (start + end) / 2 : end)), look).toBeLessThan(
          isFar ? 60 : 3,
        );
        // All of it takes 880 ms, and then nothing runs any more.
        await page.clock.fastForward(300);
        expect(await groundOf(page), look).toBe(end);
        expect(await heldBy(page)).toBeCloseTo(atRest, 1);
        const before = await picturesOf(page);
        await page.clock.runFor(1000);
        expect(await picturesOf(page)).toBe(before);
      }
    });

    test("a look that comes while a wave is on its way goes on from what one sees", async ({
      page,
    }, info) => {
      await open(page, size);
      await wear(page, "bright", [0, 0]);
      await onePicture(page);
      // The first one comes from another corner, and the second one doesn't say from where. Then it's a wave as well.
      for (const [look, from] of [
        ["dark", [size.width, 0]],
        ["bright", undefined],
      ] as const) {
        await page.clock.fastForward(330);
        // After this, no time has gone by since the picture that one sees.
        await onePicture(page);
        const html = await photoOf(page);
        await wear(page, look, from);
        await onePicture(page);
        await expectSame(page, info, { html, engine: await photoOf(page) }, LOOSE);
      }
      await page.clock.fastForward(900);
      expect(await groundOf(page)).toBe(BRIGHT);
    });
  });
}

for (const [name, size] of Object.entries(SIZES)) {
  test(`a look with larger letters is there at once on a ${name}, also in the middle of a wave`, async ({
    page,
    deviceScaleFactor,
  }, info) => {
    test.skip(name === "desk" && deviceScaleFactor === 3, "Only phones have that many pixels");
    await open(page, size);
    const setPlain = (isPlain: boolean): Promise<void> =>
      page.evaluate((is) => (window as unknown as App).setPlain(is), isPlain);
    await wear(page, "bright", [0, 0]);
    await onePicture(page);
    await page.clock.fastForward(300);
    // The page is written anew for those letters. So nothing is left that could glide, and nobody sees a mix of both.
    await wear(page, "large", [0, 0]);
    await page.clock.fastForward(20);
    const [engine, before] = [await photoOf(page), await picturesOf(page)];
    expect(await groundOf(page)).toBe(BRIGHT);
    await page.clock.fastForward(1000);
    expect(await picturesOf(page)).toBe(before);
    await setPlain(true);
    await expect(page.locator("canvas")).toBeHidden();
    await expectSame(page, info, { html: await photoOf(page), engine });
    await setPlain(false);
    // And back again. After that, a wave runs as always.
    await wear(page, "dark", [0, 0]);
    await page.clock.fastForward(20);
    expect(await groundOf(page)).toBe(DARK);
    await wear(page, "bright", [0, 0]);
    await onePicture(page);
    expect(await groundOf(page)).toBeLessThan(DARK + 30);
    await page.clock.fastForward(900);
    expect(await groundOf(page)).toBe(BRIGHT);
  });
}
