// A choice looks the same whoever draws it, our engine or the browser, in the bones and in every look of the garden: with nothing
// chosen, with something, when nobody can choose there, and when something is wrong with it.
import { expect, type Page, type TestInfo, test } from "playwright/test";
import type { App, State } from "./choice-picture-app";
import { drawnNow, expectSoon, LOOKS, QUICK } from "./looks";
import { photoOf } from "./pictures";
import { runApp } from "./run-app";
import { quiet } from "./waits";

type Shown = Window & { app: App };
const [WIDE, HIGH] = [400, 980];
test.use({ ...QUICK, viewport: { width: WIDE, height: HIGH }, trace: "off" });

async function open(page: Page, look: string, light: "light" | "dark"): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: light });
  await runApp(page, "choice-picture-app.ts", [WIDE, HIGH], false);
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
/** The engine's picture is the one that the browser draws of the same page. */
async function expectBoth(page: Page, info: TestInfo): Promise<void> {
  await setPlain(page, true);
  await expect(page.locator("canvas")).toBeHidden();
  await quiet(page);
  const drawn = await drawnNow(page, () => photoOf(page));
  await setPlain(page, false);
  await expect(page.locator("canvas")).toBeVisible();
  await quiet(page);
  await expectSoon(page, info, drawn, () => photoOf(page));
}

for (const look of ["bones", ...LOOKS.filter((name) => name !== "bones")]) {
  for (const light of ["light", "dark"] as const) {
    test(`nobody sees who draws a choice: ${look}, ${light}`, async ({ page }, info) => {
      await open(page, look, light);
      for (const isWrong of [false, true]) {
        for (const isFull of [false, true]) {
          await show(page, { isWrong, isFull });
          await expect(page.locator("select[aria-invalid=true]")).toHaveCount(isWrong ? 7 : 0);
          await expectBoth(page, info);
        }
      }
      await show(page, { isWrong: false, isFull: true, isOpen: true });
      await expect(page.getByRole("listbox", { name: "Who comes along?" })).toBeVisible();
      await expectBoth(page, info);
    });
  }
}
