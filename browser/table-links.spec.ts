// Links among the words of a table: a hand and the keys get to them, and the row around them hears nothing of that.
import { expect, type Locator, type Page, test } from "playwright/test";
import { bringAxe, wrongOn } from "./axe";
import { runApp } from "./run-app";
import type { State, TableLinks } from "./table-links-app";
import { sideOf } from "./table-lines";
import { quiet } from "./waits";

type Shown = Window & { app: TableLinks };
const boats = (page: Page): Locator => page.getByRole("table", { name: "Boats" });
/** The second boat, and its row. */
const BOAT = "Meeresbodenbewohner";
const rowOf = (page: Page): Locator => boats(page).getByRole("row", { name: BOAT });
const heard = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.heard);
const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.set(() => to), change);

async function open(page: Page, wide: number): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await page.setViewportSize({ width: wide, height: 480 });
  await runApp(page, "table-links-app.ts", [wide, 480], false);
  await quiet(page);
}

test("a press on a link in a row of a table is only that, and beside it one chooses the row", async ({
  page,
}) => {
  await open(page, 700);
  const row = rowOf(page);
  const [plan, undo] = [
    row.getByRole("cell").getByRole("link", { name: "the plan" }),
    row.getByRole("cell").getByRole("button", { name: "undo" }),
  ];
  await expect(plan).toHaveAttribute("href", "/plans/7");
  const beside = page.context().waitForEvent("page");
  await plan.click({ modifiers: ["ControlOrMeta"] });
  await (await beside).close();
  expect(await heard(page)).toEqual([]);
  await undo.click();
  expect(await heard(page)).toEqual(["undo"]);
  await expect(boats(page).locator("[aria-current=true]")).toHaveCount(0);
  await row.getByText(BOAT).click();
  await expect(row).toHaveAttribute("aria-current", "true");
  expect(await heard(page)).toEqual(["undo", BOAT]);
  // The row has the focus by now. From there, the next one is the link in it.
  await expect(row).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await expect(row).toBeFocused();
  await undo.focus();
  await page.keyboard.press("Enter");
  expect(await heard(page)).toEqual(["undo", BOAT, "undo"]);
  await expect(undo).toBeFocused();
});

test("a table that is wider than its place is a stop for the keys, unless there is a link in it", async ({
  page,
  browserName,
}) => {
  await open(page, 220);
  await set(page, { canChoose: false });
  await quiet(page);
  const view = sideOf(boats(page));
  const isWider = (): Promise<boolean> =>
    view.evaluate(({ scrollWidth, clientWidth }) => scrollWidth > clientWidth);
  /** Which rule the page breaks for whoever can't see it. That's the same HTML in all browsers. */
  const wrong = async (): Promise<readonly string[]> =>
    browserName === "chromium" ? await wrongOn(page) : [];
  await (browserName === "chromium" && bringAxe(page));
  expect(await isWider()).toBe(true);
  await expect(view).toHaveAttribute("tabindex", "-1");
  expect(await wrong()).toEqual([]);
  await set(page, { hasLinks: false });
  await expect(boats(page).getByRole("link")).toHaveCount(0);
  await expect(view).toHaveAttribute("tabindex", "0");
  expect(await isWider()).toBe(true);
  expect(await wrong()).toEqual([]);
  await set(page, { hasLinks: true });
  await expect(view).toHaveAttribute("tabindex", "-1");
});
