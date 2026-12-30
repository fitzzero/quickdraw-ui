// Words in a button, a link or a row have the ink of that one while it's on, off or held down, whoever draws them.
import { expect, type Page, test } from "playwright/test";
import type { App, Look } from "./ink-app";
import { arrive, expectBoth, goTo, QUICK } from "./looks";
import { runApp } from "./run-app";

const WINDOW = { width: 320, height: 560 };
test.use({ ...QUICK, viewport: WINDOW, trace: "off" });

const goAway = async (page: Page): Promise<void> => {
  await page.mouse.move(WINDOW.width - 1, WINDOW.height - 1);
  await arrive(page, 400);
};
const inkOf = (page: Page, words: string): Promise<string> =>
  page.getByText(words, { exact: true }).evaluate((one) => getComputedStyle(one).color);

for (const look of ["day", "night", "dressed", "mixed"] as const satisfies readonly Look[]) {
  test(`nobody sees who draws words in a button: ${look}`, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
    await runApp(page, "ink-app.ts", [WINDOW.width, WINDOW.height], false);
    const content =
      "*,::before,::after{transition:none!important}#app :focus-visible{outline-color:transparent!important}";
    await page.addStyleTag({ content });
    await page.evaluate((name) => (window as unknown as App).wear(name), look);
    await goAway(page);
    await expectBoth(page, info);
    for (const words of ["Ada", "Ben", "Person 0"]) {
      await goTo(page, page.getByText(words, { exact: true }));
      await page.mouse.down();
      await arrive(page);
      await expectBoth(page, info);
      await page.mouse.up();
      await goAway(page);
      await expectBoth(page, info);
    }
  });
}

test("words have the ink of what they stand in, unless they have their own ground or ink", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await runApp(page, "ink-app.ts", [WINDOW.width, WINDOW.height], false);
  await page.evaluate(() => (window as unknown as App).setPlain(true));
  const [ink, on] = ["rgb(23, 24, 27)", "rgb(252, 251, 248)"];
  await expect.poll(() => inkOf(page, "Ben")).toBe(on);
  expect(await inkOf(page, "Where")).toBe(on);
  expect(await inkOf(page, "Ada")).toBe(ink);
  // These lie on a box in the button, which is as light as ever.
  expect(await inkOf(page, "Inner")).toBe(ink);
  expect(await inkOf(page, "Cleo")).toBe("rgb(148, 145, 138)");
  expect(await inkOf(page, "Own")).toBe("rgb(184, 67, 47)");
});
