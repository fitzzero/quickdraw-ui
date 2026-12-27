// A field that grows at the end of a list, such as a remark below many others. It gets higher at the edge of what one sees,
// and one still sees what one types.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { App, State } from "./lines-app";
import { runApp } from "./run-app";

const [LINE, ONE] = [22, 44];
const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate(async (to) => {
    (window as unknown as { app: App }).app.set(to);
    await new Promise((then) => {
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(then)));
    });
  }, change);
const message = (page: Page): Locator => page.getByRole("textbox", { name: "Write a message" });
const list = (page: Page): Locator => page.getByRole("group", { name: "List" });
/** From the lower edge of the line that somebody types in to the lower edge of the list. */
const below = async (page: Page, line: number): Promise<number> => {
  const [field, view] = [await message(page).boundingBox(), await list(page).boundingBox()];
  const rolled = await message(page).evaluate(({ scrollTop }) => scrollTop);
  const end = (field?.y ?? 0) + (ONE - LINE) / 2 + line * LINE - rolled;
  return (view?.y ?? 0) + (view?.height ?? 0) - end;
};

test.afterEach(async ({ page }) => {
  const wrong = await page.evaluate(() => (window as unknown as { app?: App }).app?.wrong);
  expect(wrong ?? []).toEqual([]);
});
for (const isPlain of [false, true]) {
  test(`one sees what one types in a field at the edge of a list (drawn by the ${isPlain ? "browser" : "engine"})`, async ({
    page,
  }) => {
    await runApp(page, "lines-app.ts", [390, 600], isPlain);
    await set(page, { form: 40 });
    const view = list(page);
    // The field stands right at the lower edge, and the button below it is out of sight.
    await view.evaluate((one) => {
      const field = one.querySelector("textarea") as HTMLElement;
      const { bottom } = field.getBoundingClientRect();
      one.scrollTop += bottom - one.getBoundingClientRect().bottom;
    });
    await message(page).evaluate((one) => one.focus({ preventScroll: true }));
    const from = await view.evaluate(({ scrollTop }) => scrollTop);
    for (let line = 1; line <= 6; line++) {
      if (line > 1) {
        await page.keyboard.press("Enter");
      }
      await page.keyboard.type(`Line ${line}`);
      const high = (await message(page).boundingBox())?.height;
      expect(high).toBe(ONE + (Math.min(line, 5) - 1) * LINE);
      expect(await below(page, line), `line ${line}`).toBeGreaterThan(-1);
    }
    // It went on just as far as it needs for that.
    const to = await view.evaluate(({ scrollTop }) => scrollTop);
    expect(to - from).toBeGreaterThan(LINE * 3);
    expect(to - from).toBeLessThan(LINE * 5 + ONE);
  });
}
