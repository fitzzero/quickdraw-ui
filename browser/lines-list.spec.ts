// Fields that grow in a list. One at its end, such as a remark below many others, gets higher at the edge of what one sees,
// and one still sees what one types. And with one in each row, whoever writes stays with theirs, wherever it goes.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { App, State } from "./lines-app";
import { expectSame } from "./pictures";
import { runApp } from "./run-app";
import { quiet } from "./waits";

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

  test(`a note goes to the top, and one goes on writing there (drawn by the ${isPlain ? "browser" : "engine"})`, async ({
    page,
  }, info) => {
    await runApp(page, "lines-app.ts", [390, 600], isPlain);
    const long = Array.from({ length: 20 }, (_, k) => `Line ${k}`).join("\n");
    const all = ["One", "Two", long, "Four", "Five"].map((words, id) => ({ id, words }));
    await set(page, { notes: all });
    const notes = page.getByRole("textbox", { name: "Note" });
    const first = notes.first();
    const highs = (): Promise<readonly number[]> =>
      notes.evaluateAll((fields) => fields.map((one) => one.getBoundingClientRect().height));
    expect(await highs()).toEqual([ONE, ONE, ONE + LINE * 3, ONE, ONE]);
    // The second line comes while the note is still on its way.
    for (const [nth, words] of [
      [2, long],
      [3, "Four"],
    ] as const) {
      await notes.nth(nth).focus();
      await notes.nth(nth).evaluate((one) => {
        const field = one as HTMLTextAreaElement;
        field.setSelectionRange(field.value.length, field.value.length);
      });
      await page.keyboard.type(" and\nmore");
      await expect(first).toBeFocused();
      await expect(first).toHaveValue(`${words} and\nmore`);
      // One sees the line that one types in, also when it's far down in a long text.
      const rest = await first.evaluate(
        ({ scrollTop, scrollHeight, clientHeight }) => scrollHeight - clientHeight - scrollTop,
      );
      expect(rest).toBeLessThan(LINE);
    }
    expect(await highs()).toEqual([ONE + LINE, ONE + LINE * 3, ONE, ONE, ONE]);
    await quiet(page);
    // It's the first one already. So the next line only pushes the others down, and they go at once.
    await page.keyboard.press("Enter");
    expect(await page.locator('[style*="translate"]').count()).toBe(0);
    expect(await highs()).toEqual([ONE + LINE * 2, ONE + LINE * 3, ONE, ONE, ONE]);
    if (!isPlain) {
      // With the focus, the browser shows the words of a field, and without it the engine does.
      await first.blur();
      // The engine only has them with the next picture.
      await set(page, {});
      const engine = await page.screenshot();
      await page.evaluate(() => (window as unknown as { app: App }).app.setPlain(true));
      await expect(page.locator("canvas")).toBeHidden();
      await expectSame(page, info, { html: await page.screenshot(), engine });
    }
  });
}
