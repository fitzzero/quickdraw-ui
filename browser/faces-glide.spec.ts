// Rows with pictures on their way to another place. The clock stands still, so one can look at each picture of the page.
import { expect, type Page, test } from "playwright/test";
import { open, people, set } from "./faces";
import type { Look, Person, State } from "./faces-app";
import { Gallery } from "./gallery";
import { colorsAt, photoOf } from "./pictures";

const gallery = new Gallery();
test.beforeAll(() => gallery.open());
test.afterAll(() => gallery.close());
test.use({ viewport: { width: 390, height: 700 } });

/** Counts what goes into the store from here on: pictures, and lines of words. */
const count = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const cut = { faces: 0, words: 0 };
    Object.assign(window, { cut });
    const { prototype } = CanvasRenderingContext2D;
    const { drawImage, fillText } = prototype;
    prototype.drawImage = function draw(this: unknown, ...all: unknown[]): void {
      cut.faces++;
      Reflect.apply(drawImage, this, all);
    } as typeof drawImage;
    prototype.fillText = function write(this: unknown, ...all: unknown[]): void {
      cut.words++;
      Reflect.apply(fillText, this, all);
    } as typeof fillText;
  });
const cutIn = (page: Page): Promise<unknown> =>
  page.evaluate(() => (window as unknown as { cut: unknown }).cut);
/** Opens a page and waits until all of its pictures are there. After that, only the test moves the clock. */
async function start(page: Page, state: Partial<State>, look: Look): Promise<void> {
  await page.clock.install();
  await open(page, state, { look });
  await expect(async () => {
    await page.clock.runFor(100);
    await expect(page.locator("[data-picture=coming]")).toHaveCount(0, { timeout: 100 });
  }).toPass();
  await page.clock.pauseAt(new Date(Date.now() + 120_000));
  await page.clock.runFor(500);
  await count(page);
}
const placeOf = async (page: Page, name: string): Promise<{ x: number; y: number }> => {
  const row = page.locator("[data-press]").filter({ has: page.getByText(name, { exact: true }) });
  return (await row.boundingBox()) ?? { x: 0, y: 0 };
};

test("a row takes its picture along, and nothing gets cut out again for that", async ({ page }) => {
  const all = people(gallery, 9);
  await start(page, { people: all }, "lines");
  const shot = async (): Promise<Buffer> => {
    const { x, y } = await placeOf(page, "Ella");
    return photoOf(page, { clip: { x: x + 10, y: y + 9, width: 310, height: 38 } });
  };
  const atRest = await shot();
  await set(page, { people: [all[4] as Person, ...all.slice(0, 4), ...all.slice(5)] });
  const places = new Set<number>();
  for (let step = 0; step < 12; step++) {
    await page.clock.runFor(20);
    const { y } = await placeOf(page, "Ella");
    places.add(y);
    expect.soft((await shot()).equals(atRest), `at ${y}`).toBe(true);
  }
  expect(places.size).toBeGreaterThan(8);
  expect(await cutIn(page)).toEqual({ faces: 0, words: 0 });
});

test("one that goes keeps its picture until nobody sees it any more", async ({ page }) => {
  const all = people(gallery, 6);
  await start(page, { people: all }, "round");
  const { x, y } = await placeOf(page, "Cleo");
  const sky = async (): Promise<number> => {
    const [color = ""] = await colorsAt(page, await photoOf(page), [[x + 28, y + 28]]);
    // From the blue of the sky to the paper behind it, the red gets more and more.
    return Number.parseInt(color.slice(1, 3), 16);
  };
  const reds = [await sky()];
  await set(page, { people: all.filter(({ name }) => name !== "Cleo") });
  for (let step = 0; step < 6; step++) {
    await page.clock.runFor(20);
    reds.push(await sky());
  }
  expect(reds).toEqual([...reds].sort((one, other) => one - other));
  expect(reds.at(-1)).toBeGreaterThan((reds[0] ?? 0) + 10);
  expect(await cutIn(page)).toMatchObject({ faces: 0 });
});

test.describe("between two pixels", () => {
  test.use({ viewport: { width: 440, height: 700 }, deviceScaleFactor: 1.25 });
  test("pictures beside each other are cut out once for where they go, and not on the way", async ({
    page,
  }) => {
    const all = people(gallery, 10);
    await start(page, { page: "Many", people: all }, "round");
    await set(page, { people: [all[7] as Person, ...all.slice(0, 7), ...all.slice(8)] });
    const cuts: unknown[] = [];
    for (let step = 0; step < 13; step++) {
      await page.clock.runFor(20);
      cuts.push(JSON.stringify(await cutIn(page)));
    }
    expect(new Set(cuts.slice(1)).size).toBe(1);
  });
});
