// What code draws can lie on a whole page, and then every hand goes through it to what is below: a press, a tap and the wheel. Only
// what somebody can use there keeps it, and so does an image that is meant to cover the page.
import { expect, type Locator, type Page, test } from "playwright/test";
import { setLetters, USUAL } from "./letter-size";
import { runApp } from "./run-app";
import type { App, Top } from "./through-app";
import { nothingFor, quiet, wheel } from "./waits";

type Shown = Window & { app: App };
const SIZE = { width: 360, height: 640 };
test.use({ viewport: SIZE, hasTouch: true });

const put = (page: Page, top: Top): Promise<void> =>
  page.evaluate((next) => (window as unknown as Shown).app.set(() => ({ top: next })), top);
/** What somebody has done since the last time that a test has asked. */
const heard = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.heard.splice(0));
const middleOf = async (box: Locator): Promise<readonly [x: number, y: number]> => {
  const { x = 0, y = 0, width = 0, height = 0 } = (await box.boundingBox()) ?? {};
  return [x + width / 2, y + height / 2];
};
const rowOf = (page: Page, id: number): Locator =>
  page.getByRole("button", { name: `Row ${id}`, exact: true });
const scrolled = (page: Page): Promise<number> =>
  page.locator(".v").evaluate(({ scrollTop }) => scrollTop);

for (const [isPlain, larger] of [
  [false, 1],
  [true, 1],
  [false, 2],
] as const) {
  const by = `(drawn by the ${isPlain ? "browser" : "engine"}, with letters ${larger}x)`;
  test.describe(() => {
    test.beforeEach(async ({ page }) => {
      page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
      await runApp(page, "through-app.ts", [SIZE.width, SIZE.height], isPlain);
      if (larger > 1) {
        const row = rowOf(page, 1);
        const highOf = (): Promise<number> => row.evaluate(({ clientHeight }) => clientHeight);
        const before = await highOf();
        await setLetters(page, USUAL * larger);
        await expect.poll(highOf).toBeGreaterThan(before);
      }
      await quiet(page);
    });

    test(`a press, a tap and the wheel go through what code draws on top ${by}`, async ({
      page,
    }) => {
      const [x, y] = await middleOf(rowOf(page, 1));
      await page.mouse.click(x, y);
      expect(await heard(page)).toContain("Row 1");
      await page.touchscreen.tap(x, y);
      await expect.poll(() => heard(page)).toContain("Row 1");
      const beside = page.getByRole("button", { name: "Beside" });
      await page.mouse.click(...(await middleOf(beside)));
      expect(await heard(page)).toContain("Beside");
      await page.mouse.move(x, y);
      await wheel(page, 0, 200);
      await expect.poll(() => scrolled(page)).toBeGreaterThan(100);
      // Where no box lies, a hand even gets to what is behind the page.
      const { y: top = 0, height = 0 } = (await beside.boundingBox()) ?? {};
      await page.mouse.move(40, top + height + 40);
      await expect.poll(() => heard(page)).toContain("behind");
      // It's a picture for whoever can't see it all the same, and no key gets to it.
      await expect(page.getByRole("img", { name: "A stripe" })).not.toHaveAttribute("tabindex");
    });

    test(`nothing goes through what somebody can use, or through an image ${by}`, async ({
      page,
    }) => {
      const [x, y] = await middleOf(rowOf(page, 1));
      for (const top of ["ears", "image", "letter", "cover"] as const) {
        await put(page, top);
        await quiet(page);
        await page.mouse.move(x, y + 1);
        await heard(page);
        await page.mouse.click(x, y);
        await page.mouse.wheel(0, 200);
        await nothingFor(page, 200);
        expect(await scrolled(page)).toBe(0);
        const all = await heard(page);
        expect(all.filter((one) => one !== "ears")).toEqual([]);
        expect(all.includes("ears"), top).toBe(top === "ears");
      }
      // As soon as something else lies there, or nothing, hands get through again.
      for (const top of ["drawing", "nothing"] as const) {
        await put(page, top);
        await quiet(page);
        await page.mouse.click(x, y);
        expect(await heard(page)).toContain("Row 1");
      }
    });
  });
}
