// The lab, used like a person uses it.
import { expect, type Locator, type Page, test } from "playwright/test";
import { expectSame } from "./pictures";

/** Large enough for every page in its own size. */
const DESK = { width: 1700, height: 1100 };
// Otherwise one page fades into the next, and a picture shows a bit of both.
test.use({ contextOptions: { reducedMotion: "reduce" } });

/** The page in the middle. All others can't be reached. */
const middle = (page: Page): Locator => page.locator(".slide:not([inert])");
const press = async (within: Page | Locator, name: string): Promise<void> => {
  await within.getByRole("button", { name, exact: true }).first().click();
};
const says = async (page: Page, name: string): Promise<void> => {
  await expect(page.locator("#name")).toHaveText(name);
  // And it stands still.
  await expect
    .poll(() => page.locator("#stage").evaluate((stage) => stage.scrollLeft % stage.clientWidth))
    .toBe(0);
};

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(DESK);
  await page.goto("/");
  await says(page, "Chats");
});

test("arrow keys flip through the pages, and quick presses add up", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.keyboard.press("ArrowRight");
  await says(page, "Chats page");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await says(page, "Chat phone");
  await page.keyboard.press("ArrowLeft");
  await says(page, "Chat page");
  await page.reload();
  await says(page, "Chat page");
});

test("a press follows the arrow of the drawing", async ({ page }) => {
  const dialog = middle(page).getByRole("dialog", { name: "Ask" });
  await press(middle(page), "New");
  await expect(dialog).toBeVisible();
  await press(middle(page), "Create");
  await expect(dialog).toBeHidden();
  await press(middle(page), "New");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await press(page, "Chats page, One chat");
  await says(page, "Chats page");
  await press(middle(page), "New chat");
  await says(page, "Chat page");
});

test("the engine draws the page in the middle, and a switch gives it to the browser", async ({
  page,
}, info) => {
  const canvas = middle(page).locator("canvas");
  const picture = (): Promise<Buffer> => middle(page).locator(".frame").screenshot();
  for (const name of ["Chats", "Chats page"]) {
    await says(page, name);
    await expect(canvas).toBeVisible();
    // With something on top, as it is after a press.
    await press(middle(page), name === "Chats" ? "New" : "User");
    const engine = await picture();
    await press(page, "browser");
    await expect(canvas).toHaveCount(0);
    await expectSame(page, info, { html: await picture(), engine });
    await press(page, "engine");
    await expect(canvas).toBeVisible();
    await page.keyboard.press("ArrowRight");
  }
});

test("light, dark, and with names or without, whoever draws", async ({ page }, info) => {
  const canvas = middle(page).locator("canvas");
  const picture = (): Promise<Buffer> => middle(page).locator(".frame").screenshot();
  const seen: Buffer[] = [];
  for (const change of ["Names", "Dark", "Names"]) {
    await press(page, change);
    await expect(canvas).toBeVisible();
    const engine = await picture();
    await press(page, "browser");
    await expect(canvas).toHaveCount(0);
    const html = await picture();
    await expectSame(page, info, { html, engine });
    expect(seen.some((before) => before.equals(html))).toBe(false);
    seen.push(html);
    await press(page, "engine");
  }
});

test("a page that is shown smaller than it is stays the same, too", async ({ page }, info) => {
  await page.setViewportSize({ width: 1100, height: 700 });
  for (const name of ["Chats", "Chats page"]) {
    await says(page, name);
    const canvas = middle(page).locator("canvas");
    await expect(canvas).toBeVisible();
    const engine = await middle(page).locator(".frame").screenshot();
    await press(page, "browser");
    await expect(canvas).toHaveCount(0);
    const html = await middle(page).locator(".frame").screenshot();
    // The browser lets lines and letters stand between two pixels then, so they are paler.
    await expectSame(page, info, { html, engine }, { reach: 2, close: 140 });
    await press(page, "engine");
    await page.keyboard.press("ArrowRight");
  }
});
