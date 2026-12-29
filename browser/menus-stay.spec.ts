// Menus that stay open: because code can't close them, because it opened them by itself, or because a dialog lies over them.
// The keyboard never gets stuck there.
import { expect, type Locator, type Page, test } from "playwright/test";
import { menu } from "./menus";
import type { App, State } from "./menus-app";
import { runApp } from "./run-app";
import { enter } from "./waits";

type Desk = Window & { readonly app: App };
const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Desk).app.set(to), change);
const isTaken = (page: Page): Promise<boolean> =>
  page.evaluate(() => (window as unknown as Desk).app.isTaken);
const field = (page: Page, name: string): Locator =>
  page.getByRole("textbox", { name, exact: true });
const more = (page: Page): Locator => page.getByRole("button", { name: "More" });
const hasFocus = (page: Page): Promise<string | undefined> =>
  page.evaluate(() => document.activeElement?.tagName);

/** Whoever draws the page, it does the same. */
function always(name: string, use: (page: Page) => Promise<void>): void {
  for (const isPlain of [false, true]) {
    test(`${name} (drawn by the ${isPlain ? "browser" : "engine"})`, async ({ page }) => {
      await runApp(page, "menus-app.ts", [390, 600], isPlain);
      await use(page);
    });
  }
}
/** Opens the menu from the keyboard. */
async function open(page: Page): Promise<void> {
  await enter(more(page));
  await expect(field(page, "First")).toBeFocused();
}

always("Tab goes on from its button once code has closed it", async (page) => {
  await open(page);
  await page.keyboard.press("Tab");
  await expect(field(page, "Second")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(menu(page)).toHaveCount(0);
  await expect(field(page, "Find")).toBeFocused();
  await open(page);
  await page.keyboard.press("Shift+Tab");
  await expect(menu(page)).toHaveCount(0);
  await expect(more(page)).toBeFocused();
});

always("where code can't close it, Tab goes on as anywhere else on the page", async (page) => {
  await set(page, { canClose: false });
  await open(page);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  // That's what stands behind it. From its button on, nobody would ever get there.
  await expect(field(page, "Words")).toBeFocused();
  await expect(menu(page)).toHaveCount(1);
  await field(page, "First").focus();
  await page.keyboard.press("Shift+Tab");
  await expect(field(page, "Last")).toBeFocused();
  await expect(menu(page)).toHaveCount(1);
});

always("one that code opens by itself leaves the keys to the page", async (page) => {
  await set(page, { isOpen: true });
  await expect(menu(page)).toHaveCount(1);
  await page.keyboard.press("ArrowDown");
  expect([await hasFocus(page), await isTaken(page)]).toEqual(["BODY", false]);
  // It has no button to go back to. So backwards, one goes on from where it stands.
  await field(page, "First").focus();
  await page.keyboard.press("Shift+Tab");
  await expect(menu(page)).toHaveCount(0);
  expect(await isTaken(page)).toBe(false);
});

always("while a dialog lies over it, no key goes into it", async (page) => {
  await more(page).click();
  await expect(menu(page)).toHaveCount(1);
  await set(page, { asks: true });
  await expect(field(page, "Why")).toBeFocused();
  // Nothing has the focus, as after a press on a button in Safari.
  await field(page, "Why").blur();
  for (const key of ["ArrowDown", "ArrowUp"]) {
    await page.keyboard.press(key);
    expect([await hasFocus(page), await isTaken(page)]).toEqual(["BODY", false]);
  }
  // Without the dialog, the same key goes into the menu again.
  await set(page, { asks: false });
  await page.keyboard.press("ArrowDown");
  await expect(field(page, "First")).toBeFocused();
});
