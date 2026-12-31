// A day, a time, a color and a field for files look the same whoever draws them, our engine or the browser, in the bones and in every look of
// the garden: with nothing chosen, with something, when nobody can choose there, and when something is wrong with them.
import { expect, type Page, type TestInfo, test } from "playwright/test";
import { drawnNow, expectSoon, LOOKS, QUICK } from "./looks";
import type { App, State } from "./picked-picture-app";
import { photoOf } from "./pictures";
import { runApp } from "./run-app";
import { focus, quiet } from "./waits";

type Shown = Window & { app: App };
const [WIDE, HIGH] = [400, 920];
test.use({ ...QUICK, viewport: { width: WIDE, height: HIGH }, trace: "off" });

async function open(page: Page, look: string, light: "light" | "dark"): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: light });
  await runApp(page, "picked-picture-app.ts", [WIDE, HIGH], false);
  await page.addStyleTag({ content: "*,::before,::after{transition:none!important}" });
  await page.evaluate(([name, side]) => (window as unknown as Shown).app.wear(name, side), [
    look,
    light,
  ] as const);
  // Nothing is below it there.
  await page.mouse.move(WIDE - 1, HIGH - 1);
}
const show = (page: Page, state: State): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.show(to), state);
const setPlain = (page: Page, isPlain: boolean): Promise<void> =>
  page.evaluate((is) => (window as unknown as Shown).app.setPlain(is), isPlain);
/** The engine's picture is the one that the browser draws of the same page, also when `then` happens while the engine draws it. */
async function expectBoth(page: Page, info: TestInfo, then?: () => Promise<void>): Promise<void> {
  await setPlain(page, true);
  await expect(page.locator("canvas")).toBeHidden();
  await quiet(page);
  const drawn = await drawnNow(page, () => photoOf(page));
  await setPlain(page, false);
  await expect(page.locator("canvas")).toBeVisible();
  await quiet(page);
  await then?.();
  await expectSoon(page, info, drawn, () => photoOf(page));
}

test.describe("on a phone", () => {
  test.use({ hasTouch: true, isMobile: true });
  test.skip(({ browserName }) => browserName === "firefox", "it can't stand in for a phone");
  test("our words stay where somebody chooses, whoever draws them", async ({ page }, info) => {
    await open(page, "bones", "light");
    await show(page, { isWrong: false, isFull: true });
    await focus(page.locator("input[type=date]").first());
    await expectBoth(page, info);
  });
});

for (const look of ["bones", ...LOOKS.filter((name) => name !== "bones")]) {
  for (const light of ["light", "dark"] as const) {
    test(`nobody sees who draws a day: ${look}, ${light}`, async ({ page }, info) => {
      await open(page, look, light);
      for (const isWrong of [false, true]) {
        for (const isFull of [false, true]) {
          await show(page, { isWrong, isFull });
          await expect(page.locator("input[type=date][aria-invalid=true]")).toHaveCount(
            isWrong ? 5 : 0,
          );
          await expectBoth(page, info);
        }
      }
      // With the focus, the browser shows its own parts on top of either picture.
      const day = page.locator("input[type=date]").first();
      await focus(day);
      await expectBoth(page, info, async () => {
        await day.blur();
        await quiet(page);
        await focus(day);
      });
    });
  }
}
