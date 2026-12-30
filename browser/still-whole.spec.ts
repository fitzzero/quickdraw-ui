// What scrolls as a whole, because there is too little room for it: a dialog, and a page with very large letters. Whoever reads
// something in there still sees it at the same place, whatever comes above it.
import { expect, type Page, test } from "playwright/test";
import { setLetters, USUAL } from "./letter-size";
import { onScreen } from "./pictures";
import { runApp } from "./run-app";
import { quiet } from "./waits";
import type { State, WholeApp } from "./whole-app";

type Hatch = Window & { app: WholeApp };
const LINES = Array.from({ length: 60 }, (_, k) => k + 1);
const LONGER = "This hint is a lot longer than before, and it goes on in a few more lines. ".repeat(
  4,
);

async function change(page: Page, state: Partial<State>): Promise<void> {
  await page.evaluate((to) => (window as unknown as Hatch).app.set(() => to), state);
  await onScreen(page);
  await quiet(page);
}
for (const [where, state, letters] of [
  ["a dialog", { isDialog: true }, USUAL],
  ["a table in a dialog", { isDialog: true, isTable: true }, USUAL],
  ["a page with very large letters", {}, USUAL * 2],
] as const) {
  test(`whoever reads something in ${where} stays there when something above it gets longer, or comes`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 600 });
    await runApp(page, "whole-app.ts", [390, 600], false);
    await setLetters(page, letters);
    await change(page, state);
    const read = page.getByText("Line 30", { exact: true });
    await read.evaluate((one) => one.scrollIntoView({ block: "center" }));
    await onScreen(page);
    const topOf = (): Promise<number> => read.evaluate((one) => one.getBoundingClientRect().top);
    const before = await topOf();
    // It's really this that scrolls, and as a whole.
    expect(
      await read.evaluate((one) => one.closest(".v,.w:not(:has(>[role=table]))")?.className),
    ).toBe("w");
    await change(page, { hint: LONGER });
    expect(Math.abs((await topOf()) - before), "a longer hint").toBeLessThan(1);
    await change(page, { lines: [-1, 0, ...LINES] });
    expect(Math.abs((await topOf()) - before), "two more lines").toBeLessThan(1);
    await change(page, { lines: LINES.slice(5) });
    expect(Math.abs((await topOf()) - before), "some that go").toBeLessThan(1);
  });
}
