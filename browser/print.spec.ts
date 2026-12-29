// What code draws, on paper: it's there, as high as it was on the screen, and after that the screen is as before.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { App, Name } from "./print-app";
import { runApp } from "./run-app";
import { quiet } from "./waits";

type Shown = Window & { app: App };
const SIZE = [900, 640] as const;
test.use({ viewport: { width: 900, height: 640 } });

const show = async (page: Page, name: Name, isPlain = false): Promise<void> => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await runApp(page, "print-app.ts", SIZE, isPlain);
  await page.evaluate((next) => (window as unknown as Shown).app.show(next), name);
  await quiet(page);
};
/** How a browser goes onto paper: it says so first, and then all rules for paper count. */
async function begin(page: Page): Promise<void> {
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
}
async function end(page: Page): Promise<void> {
  await page.emulateMedia({ media: null });
  await page.evaluate(() => dispatchEvent(new Event("afterprint")));
  await quiet(page);
}
const highOf = (box: Locator): Promise<number> =>
  box.evaluate((element) => element.getBoundingClientRect().height);
/** How high everything is that a sketch shows in its box, from its highest line to its lowest one. */
const seenIn = (box: Locator): Promise<number> =>
  box.evaluate((element) => {
    const all = [...element.querySelectorAll("svg *")].map((one) => one.getBoundingClientRect());
    return all.length === 0
      ? 0
      : Math.max(...all.map(({ bottom }) => bottom)) - Math.min(...all.map(({ top }) => top));
  });

for (const isPlain of [false, true]) {
  const who = isPlain ? "the browser" : "the engine";
  test(`a chart in the rest of its page is as high on paper as on the screen, where ${who} draws it`, async ({
    page,
  }) => {
    await show(page, "Power", isPlain);
    const history = page.locator("[data-picture]");
    const before = await highOf(history);
    expect(before).toBeGreaterThan(400);
    for (let round = 0; round < 2; round++) {
      await begin(page);
      expect(await highOf(history)).toBeCloseTo(before, 0);
      expect(await seenIn(history)).toBeGreaterThan(before * 0.7);
      // Its words stand below it, and not on it.
      const lane = page.getByRole("button", { name: "Boats" });
      const [below, foot] = await Promise.all([
        lane.evaluate((element) => element.getBoundingClientRect().top),
        history.evaluate((element) => element.getBoundingClientRect().bottom),
      ]);
      expect(below).toBeGreaterThanOrEqual(foot - 1);
      await end(page);
      expect(await highOf(history)).toBe(before);
      await expect(page.locator(".qd-sketch")).toHaveCount(isPlain ? 1 : 0);
    }
  });
}

test("so is every sketch in the rest of a page, and one with a height of its own keeps that", async ({
  page,
}) => {
  await show(page, "Meters");
  const [first, second, sky] = [0, 1, 2].map((n) => page.locator("[data-picture]").nth(n)) as [
    Locator,
    Locator,
    Locator,
  ];
  const before = await Promise.all([first, second, sky].map(highOf));
  await begin(page);
  const now = await Promise.all([first, second, sky].map(highOf));
  now.forEach((high, n) => expect(high).toBeCloseTo(before[n] ?? 0, 0));
  expect(now[0]).toBe(10);
  await end(page);
});

test("a page that a build wrote has them on paper as well, as high as they usually are", async ({
  page,
}) => {
  await show(page, "Power");
  const html = await page.evaluate(() => (window as unknown as Shown).app.written("Power"));
  await page.setContent(html);
  const history = page.locator("[data-picture]");
  await page.emulateMedia({ media: "print" });
  expect(await highOf(history)).toBe(440);
  expect(await seenIn(history)).toBeGreaterThan(300);
  // Only the one for the light that somebody has is there.
  await expect(page.locator(".qd-sketch:visible")).toHaveCount(1);
});

/** Every frame in which a browser shows what code draws, and one can see it. */
const frames = (page: Page): Locator =>
  page.locator(".qd-sketch").filter({ has: page.locator("svg:visible") });
for (const name of ["Behind", "Harbour"] as const) {
  const [says, named] = name === "Behind" ? ["a chart", "Boats"] : ["a scene", "Shed"];
  test(`${says} behind a page isn't on paper, because its names only stand in their rows there`, async ({
    page,
  }) => {
    await show(page, name);
    const button = page.getByRole("button", { name: named, exact: true });
    await begin(page);
    await expect(frames(page)).toHaveCount(0);
    await expect(button).toBeVisible();
    await end(page);
    await expect(page.locator("canvas")).toBeVisible();
    // Where the browser draws, it's there on the screen and gone on paper.
    await show(page, name, true);
    await expect(frames(page)).toHaveCount(1);
    await begin(page);
    await expect(frames(page)).toHaveCount(0);
    await end(page);
    await expect(frames(page)).toHaveCount(1);
  });
}
test("the same goes for a page that a build wrote, and that nothing runs in", async ({ page }) => {
  await show(page, "Wall");
  const html = await page.evaluate(() => (window as unknown as Shown).app.written("Wall"));
  await page.setContent(html);
  await expect(frames(page)).toHaveCount(1);
  await page.emulateMedia({ media: "print" });
  await expect(frames(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Boats" })).toBeVisible();
});
test("and what gives no box a place is there, also behind a page", async ({ page }) => {
  await show(page, "Meters");
  await begin(page);
  await expect(frames(page)).toHaveCount(4);
  await end(page);
});
