// Open choices (radio, multi-choice tick, segmented bar) and ticks look the same whoever draws them, our engine or the browser,
// in the bones, in every look of the garden, and as a segmented bar, without moving by a single pixel when selection changes.
import { expect, type Page, type TestInfo, test } from "playwright/test";
import { drawnNow, expectSoon, LOOKS, QUICK } from "./looks";
import type { App, State } from "./open-choice-picture-app";
import { photoOf } from "./pictures";
import { runApp } from "./run-app";
import { quiet } from "./waits";

type Shown = Window & { app: App };
const [WIDE, HIGH] = [420, 720];
test.use({ ...QUICK, viewport: { width: WIDE, height: HIGH }, trace: "off" });

async function open(page: Page, look: string, light: "light" | "dark"): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: light });
  await runApp(page, "open-choice-picture-app.ts", [WIDE, HIGH], false);
  await page.addStyleTag({
    content:
      "*,::before,::after{transition:none!important}#app :focus-visible,#app label:has(>.e:focus-visible){outline-color:transparent!important}",
  });
  await page.evaluate(([name, side]) => (window as unknown as Shown).app.wear(name, side), [
    look,
    light,
  ] as const);
  await page.mouse.move(WIDE - 1, HIGH - 1);
}
const show = (page: Page, state: State): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.show(to), state);
const setPlain = (page: Page, isPlain: boolean): Promise<void> =>
  page.evaluate((is) => (window as unknown as Shown).app.setPlain(is), isPlain);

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

for (const look of ["bones", "segmented", ...LOOKS.filter((name) => name !== "bones")]) {
  for (const light of ["light", "dark"] as const) {
    test(`nobody sees who draws open choices and ticks: ${look}, ${light}`, async ({
      page,
    }, info) => {
      await open(page, look, light);
      for (const isWrong of [false, true]) {
        for (const isFull of [false, true]) {
          await show(page, { isWrong, isFull });
          await expect(page.locator("[role=radiogroup][aria-invalid=true]")).toHaveCount(
            isWrong ? 1 : 0,
          );
          await expectBoth(page, info);
        }
      }
    });
  }
}

test("choosing another piece of a segmented bar moves no option by even a pixel", async ({
  page,
}, info) => {
  await open(page, "segmented", "light");
  const boxesOf = (): Promise<readonly unknown[]> =>
    page.evaluate(() => {
      const group = document.querySelector("[role=radiogroup][aria-label=View]");
      return [...(group?.querySelectorAll("label") ?? [])].map((one) => {
        const { x, y, width, height } = one.getBoundingClientRect();
        return [x, y, width, height];
      });
    });
  await show(page, { isWrong: false, isFull: false, view: "day" });
  const before = await boxesOf();
  expect(before).toHaveLength(3);
  for (const view of ["week", "month", "day"] as const) {
    await show(page, { isWrong: false, isFull: false, view });
    expect(await boxesOf()).toEqual(before);
    await expectBoth(page, info);
  }
});
