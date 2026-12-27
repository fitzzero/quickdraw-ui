// A switch looks the same whoever draws it, our engine or the browser: off, on, off for good, below the mouse and held down.
import { expect, type Page, test } from "playwright/test";
import { arrive, expectBoth, goTo, QUICK } from "./looks";
import { colorsAt } from "./pictures";
import { runApp } from "./run-app";
import type { App, Look } from "./switch-app";

const WINDOW = { width: 300, height: 260 };
test.use({ ...QUICK, viewport: WINDOW, trace: "off" });

async function open(page: Page, look: Look): Promise<void> {
  // Nothing comes toward the mouse then. Without the engine, nothing does in any case.
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
  await runApp(page, "switch-app.ts", [WINDOW.width, WINDOW.height], false);
  const content =
    "*,::before,::after{transition:none!important}#app :focus-visible{outline-color:transparent!important}";
  await page.addStyleTag({ content });
  await page.evaluate((name) => (window as unknown as App).wear(name), look);
  await goAway(page);
}
const goAway = async (page: Page): Promise<void> => {
  await page.mouse.move(WINDOW.width - 1, WINDOW.height - 1);
  await arrive(page, 400);
};

for (const look of ["bones", "flat", "solid"] as const) {
  test(`nobody sees who draws a switch: ${look}`, async ({ page }, info) => {
    await open(page, look);
    // All of them are off, and the last two are for good.
    await expectBoth(page, info);
    for (const name of ["Mute", "Dark"]) {
      const one = page.getByRole("switch", { name });
      await goTo(page, one);
      await arrive(page);
      await expectBoth(page, info);
      await page.mouse.down();
      await arrive(page);
      await expectBoth(page, info);
      await page.mouse.up();
      await expect(one).toBeChecked();
      await arrive(page);
      await expectBoth(page, info);
      // One that is on stays as it is while somebody holds it down.
      await page.mouse.down();
      await arrive(page);
      await expectBoth(page, info);
      await page.mouse.up();
      await expect(one).not.toBeChecked();
      await one.press("Space");
      await goAway(page);
      await expectBoth(page, info);
    }
  });
}

test("`on` says how track and knob look while it's on, and `press` while somebody holds it down", async ({
  page,
}) => {
  await open(page, "flat");
  const one = page.getByRole("switch", { name: "Mute" });
  const { x = 0, y = 0, height = 0 } = (await one.boundingBox()) ?? {};
  const by = await page.evaluate(() => devicePixelRatio);
  /** The middle of its track, and of its knob on the left or on the right. */
  const colors = async (isOn: boolean): Promise<readonly string[]> => {
    const down = Math.round((y + height / 2) * by);
    const spots = [18, isOn ? 26 : 10].map((far) => [Math.round((x + far) * by), down] as const);
    return colorsAt(page, await page.screenshot(), spots);
  };
  expect(await colors(false)).toEqual(["#ffffff", "#5c6470"]);
  await goTo(page, one);
  await page.mouse.down();
  await arrive(page);
  await expect.poll(() => colors(false)).toEqual(["#ffd9a0", "#b8432f"]);
  await page.mouse.up();
  await goAway(page);
  await expect.poll(() => colors(true)).toEqual(["#0b6b4b", "#f6fcf9"]);
});
