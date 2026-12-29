// What takes a while in the garden: a box below the mouse, and the way from one look to another. The clock stands still
// here, so each test sees single frames.
import { expect, type Locator, type Page, test } from "playwright/test";
import {
  arrive,
  type Drawn,
  drawnNow,
  expectBelow,
  expectPainted,
  expectSoon,
  goAside,
  goTo,
  LOOSE,
  QUICK,
  setPlain,
  SIZES,
} from "./looks";
import { colorsAt, expectFaces, expectSame } from "./pictures";
import { PATIENT } from "./waits";

// Both pictures are kept when they differ, and a trace would take longer than the test.
test.use({ ...QUICK, trace: "off" });
// On a slow machine, all the pictures of a change take the painter in software a while.
test.slow();

async function openGarden(page: Page, look: string): Promise<Locator> {
  await page.setViewportSize(SIZES.desk);
  await goAside(page);
  await page.goto(`/garden/index.html?look=${look}`);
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
    const html = await drawnNow(page, take);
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
  const drawnByBrowser = async (look: string): Promise<Drawn> => {
    await openGarden(page, look);
    await setPlain(page, true);
    return drawnNow(page, take);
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

/** The switch below the page has a button for each look. */
async function choose(page: Page, look: string): Promise<void> {
  const box = await page.getByRole("button", { name: look, exact: true }).boundingBox();
  const { x = 0, y = 0, width = 0, height = 0 } = box ?? {};
  await page.mouse.click(x + width / 2, y + height / 2);
}

test("a look that somebody chooses comes as a wave, from the button that they have pressed", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.clock.install();
  await openGarden(page, "quickdraw");
  await page.clock.runFor(500);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  const { width, height } = (await page.locator("#app").boundingBox()) ?? { width: 0, height: 0 };
  /** How bright the page is right above the switch, and in the corner that is furthest from there. */
  const brightAt = async (): Promise<readonly number[]> => {
    await expectPainted(page);
    const places = [
      [Math.round(width / 2), height - 4],
      [3, 3],
    ] as const;
    const colors = await colorsAt(page, await page.screenshot(), places);
    return colors.map((color) => Number.parseInt(color.slice(1, 3), 16));
  };
  const [near = 0, far = 0] = await brightAt();
  expect(Math.max(near, far)).toBeLessThan(60);
  await choose(page, "Night");
  await page.clock.runFor(17);
  await page.clock.fastForward(320);
  await expect.poll(async () => (await brightAt())[0], PATIENT).toBeGreaterThan(110);
  expect((await brightAt())[1]).toBeLessThan(60);
  await page.clock.fastForward(600);
  await expect.poll(async () => Math.min(...(await brightAt())), PATIENT).toBeGreaterThan(190);
});

test("a panel that stands turned goes on from there when a second look comes in the middle of a wave", async ({
  page,
}, info) => {
  await countPictures(page);
  await page.emulateMedia({ colorScheme: "light" });
  await page.clock.install();
  await openGarden(page, "night");
  await page.clock.runFor(500);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  /** Lets the page paint its next picture. So no time has gone by since what one sees. */
  const take = async (): Promise<Buffer> => {
    const before = await pictures(page);
    await expect(async () => {
      await page.clock.runFor(1);
      expect(await pictures(page)).toBeGreaterThan(before);
    }).toPass({ intervals: [0] });
    return page.locator("#app").screenshot();
  };
  // Neither of these two looks turns the sidebar. So it's on its way to lie flat, and both know that only from the first one.
  await choose(page, "Office");
  await page.clock.fastForward(200);
  const html = await take();
  await choose(page, "Bones");
  await expectSame(page, info, { html, engine: await take() }, LOOSE);
});

test("whoever wants less motion gets another look at once", async ({ page }) => {
  await countPictures(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openGarden(page, "office");
  await expect.poll(() => pictures(page), PATIENT).toBeGreaterThan(0);
  await arrive(page);
  for (const change of [
    () => page.keyboard.press("3"),
    // It also says where somebody has pressed.
    () => choose(page, "Night"),
  ]) {
    const before = await pictures(page);
    await change();
    await arrive(page);
    expect(await pictures(page)).toBe(before + 1);
  }
});
