// Tables that stand where few of them do: in a cell of another one, and in a page that somebody has used before its code came.
import { expect, type Page, test } from "playwright/test";
import type { App } from "./any-app";
import { runApp } from "./run-app";
import { quiet } from "./waits";

type Shown = Window & { app: App };
const PHONE = [390, 500] as const;
async function open(page: Page, text: string): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await page.setViewportSize({ width: PHONE[0], height: PHONE[1] });
  await runApp(page, "any-app.ts", PHONE, true);
  await page.evaluate((all) => (window as unknown as Shown).app.take(all), text);
}
const LONG = "a longer text that has to go on in the next line in here";
const NESTED = `Page: screen
  Boats: table
    Boat: row
      Name: text "Heron"
      Crew: table
        One: row
          Who: text "${LONG}"
          Since: text "2027"
`;
const WIDE = `Page: screen
  Boats: table
    Heads: row
${Array.from({ length: 9 }, (_, k) => `      Head ${k}: text "Column ${k}"`).join("\n")}
    Boat: row, many
${Array.from({ length: 9 }, (_, k) => `      Cell ${k}: text "Words ${k}", example`).join("\n")}
`;

test("the words of a table in a cell go on in the next line, and nothing has to be scrolled", async ({
  page,
}) => {
  await open(page, NESTED);
  await page.evaluate(() => (window as unknown as Shown).app.show({ screen: "Page" }));
  await quiet(page);
  const beyond = await page
    .locator(".w")
    .evaluateAll((all) => all.map(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth));
  expect(beyond.length).toBe(2);
  expect(Math.max(...beyond)).toBeLessThanOrEqual(1);
  const lines = await page.getByText(LONG).evaluate((one) => {
    const range = document.createRange();
    range.selectNodeContents(one);
    return range.getClientRects().length;
  });
  expect(lines).toBeGreaterThan(1);
});
test("whoever has scrolled a table to the side before the code of a page comes still sees the same columns", async ({
  page,
}) => {
  await open(page, WIDE);
  await page.evaluate(() => (window as unknown as Shown).app.write({ screen: "Page" }));
  const view = page.locator(".w").first();
  await view.evaluate((one) => one.scrollTo(200, 0));
  const read = page.getByText("Column 4", { exact: true });
  const xOf = async (): Promise<number> => (await read.boundingBox())?.x ?? 0;
  const before = await xOf();
  expect(before).toBeGreaterThan(0);
  expect(before).toBeLessThan(PHONE[0]);
  await page.evaluate(() => (window as unknown as Shown).app.play(true));
  await expect(page.locator("canvas")).toBeVisible();
  await quiet(page);
  expect(Math.abs((await xOf()) - before)).toBeLessThan(1);
});
