// The small app that the README shows. People copy it to begin with, so all of it has to work.
import { expect, type Locator, type Page, test } from "playwright/test";

const dishes = (page: Page): Locator => page.getByRole("listitem");
const idea = (page: Page): Locator => page.getByRole("textbox", { name: "Something else?" });
const vote = (page: Page, dish: string): Promise<void> =>
  dishes(page).filter({ hasText: dish }).getByRole("button", { name: "Me too" }).click();

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await page.goto("/dinner/index.html");
  await expect(page.locator("canvas")).toBeVisible();
});

test("somebody has an idea, and with enough votes it stands at the top", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "What do we eat tonight?" })).toBeVisible();
  await expect(dishes(page)).toHaveText([/^Soup\s*2/]);
  await idea(page).click();
  await page.keyboard.type("Pancakes");
  await page.keyboard.press("Enter");
  await expect(idea(page)).toHaveValue("");
  await expect(dishes(page)).toHaveText([/^Soup\s*2/, /^Pancakes\s*1/]);
  await vote(page, "Pancakes");
  await expect(dishes(page)).toHaveText([/^Soup\s*2/, /^Pancakes\s*2/]);
  await vote(page, "Pancakes");
  await expect(dishes(page)).toHaveText([/^Pancakes\s*3/, /^Soup\s*2/]);
});

test("without an idea, Enter adds nothing", async ({ page }) => {
  await idea(page).click();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Rice");
  await page.keyboard.press("Enter");
  await expect(dishes(page)).toHaveText([/^Soup/, /^Rice/]);
});

test("it fills a phone, and stands in the middle of a desk", async ({ page }) => {
  const app = page.locator("#app");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => app.boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 });
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(() => app.boundingBox()).toEqual({ x: 400, y: 0, width: 480, height: 800 });
});
