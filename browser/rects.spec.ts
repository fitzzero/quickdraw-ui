// A sketch asks where a box is, and hears what the browser would say: also when somebody has scrolled, whatever scrolls there and
// whichever way. So what it draws beside a box stays beside it, whoever draws the page.
import { expect, type Page, test } from "playwright/test";
import { setLetters, USUAL } from "./letter-size";
import type { App } from "./rects-app";
import { runApp } from "./run-app";
import { quiet, wheel } from "./waits";

type Shown = Window & { app: App };
const SIZE = { width: 420, height: 480 };
/** The engine rounds nothing, and a browser counts in steps of a 64th of a pixel. */
const CLOSE = 0.1;
test.use({ viewport: SIZE });

/** Both draw the page: the engine, and a browser without it. */
function always(name: string, use: (page: Page) => Promise<void>): void {
  for (const isPlain of [false, true]) {
    test(`${name} (drawn by the ${isPlain ? "browser" : "engine"})`, async ({ page }) => {
      page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
      await runApp(page, "rects-app.ts", [SIZE.width, SIZE.height], isPlain);
      await quiet(page);
      await use(page);
    });
  }
}
/** It's in a long list, and out of sight. Such rows come a few at a time, and nobody draws a picture for that. */
const LATE = "Line 40";
const apart = (page: Page): Promise<ReturnType<App["apart"]>> =>
  page.evaluate(() => (window as unknown as Shown).app.apart());
/** Every box is where the sketches have found it in the last picture. */
async function expectFoundNow(page: Page): Promise<void> {
  const all = Object.entries(await apart(page));
  expect(all.length).toBeGreaterThan(35);
  expect(all.filter(([key, by]) => !(by < CLOSE) && !key.endsWith(LATE))).toEqual([]);
}
async function expectFound(page: Page): Promise<void> {
  await quiet(page);
  await expectFoundNow(page);
}
/** Rows that nobody sees come and go a few at a time, and nobody draws a picture for that. But the next one knows them. */
async function redraw(page: Page): Promise<void> {
  await quiet(page);
  await page.evaluate(() => (window as unknown as Shown).app.playing.redraw());
}
/** Scrolls whatever stands around the box with these words. */
const scrollBy = (page: Page, says: string, by: number): Promise<number> =>
  page.getByText(says, { exact: true }).evaluate((box, way) => {
    const view = box.closest(".v") as HTMLElement;
    const isAcross = view.scrollWidth > view.clientWidth;
    view.scrollBy({ [isAcross ? "left" : "top"]: way, behavior: "instant" });
    return view.scrollTop + view.scrollLeft;
  }, by);

always("a sketch finds each box where the browser has it, wherever one scrolls", async (page) => {
  await expectFound(page);
  await page.mouse.move(200, 150);
  await wheel(page, 0, 60);
  await expectFound(page);
  // A strip in it goes to the side, and what opens at its end goes up from there.
  expect(await scrollBy(page, "Middle", 85)).toBe(85);
  expect(await scrollBy(page, "New", -70)).toBe(-70);
  await expectFound(page);
  expect(await scrollBy(page, "Second", 1000)).toBeGreaterThan(250);
  await expectFound(page);
});

always("so it does in a list whose rows only exist around what one sees", async (page) => {
  await expect(page.getByText("Line 1498", { exact: true })).toHaveCount(0);
  // By now, there are many more than one sees, and the next picture finds those as well.
  await expect(page.getByText(LATE, { exact: true })).toHaveCount(1);
  await redraw(page);
  await quiet(page);
  const late = await apart(page);
  const all = ["Behind", "Beside", "Over"].map((who) => late[`${who} ${LATE}`]);
  expect(all.map((by) => (by ?? 9) < CLOSE)).toEqual([true, true, true]);
  // At its end, one sees the last ones, and the first ones are gone.
  await scrollBy(page, "Line 1", 1_000_000);
  await expect(page.getByText("Line 1498", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Line 1", { exact: true })).toHaveCount(0);
  await expectFound(page);
});

always("so it does when somebody has set letters at twice the size", async (page) => {
  const title = page.getByText("Title", { exact: true });
  const highOf = (): Promise<number> => title.evaluate((box) => box.getBoundingClientRect().height);
  const before = await highOf();
  await setLetters(page, USUAL * 2);
  await expect.poll(highOf).toBeGreaterThan(before * 1.5);
  await redraw(page);
  await expectFound(page);
  // All boxes are higher now, and so is the way that one can scroll.
  await scrollBy(page, "Middle", 60);
  await scrollBy(page, "New", -70);
  expect(await scrollBy(page, "Second", 1000)).toBeGreaterThan(250);
  await expectFound(page);
  // What a list leaves out isn't there, and its last row is where one has scrolled.
  await expect(page.getByText("Line 1498", { exact: true })).toHaveCount(0);
  await scrollBy(page, "Line 1", 1_000_000);
  await expect(page.getByText("Line 1498", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Line 1", { exact: true })).toHaveCount(0);
  await redraw(page);
  await expectFound(page);
});

test("a row on its way takes along what is drawn beside it, in every picture", async ({ page }) => {
  await page.clock.install();
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await runApp(page, "rects-app.ts", [SIZE.width, SIZE.height], false);
  await page.clock.runFor(500);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  const top = (): Promise<number> =>
    page.getByText("Card 3", { exact: true }).evaluate((box) => box.getBoundingClientRect().y);
  const before = await top();
  await page.evaluate(() => (window as unknown as Shown).app.set(() => ({ cards: [3, 1, 2] })));
  const seen: number[] = [];
  for (const step of [16, 50, 50, 50, 50, 300]) {
    await page.clock.runFor(step);
    await expectFoundNow(page);
    seen.push(before - (await top()));
  }
  // It has gone up by two rows, and one has seen it on the way.
  const all = seen.at(-1) ?? 0;
  expect(all).toBeGreaterThan(80);
  expect(seen.filter((by) => by > 2 && by < all - 2).length).toBeGreaterThan(1);
});
