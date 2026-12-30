// What marks-links.spec.ts and marks-ahead.spec.ts have in common: how their app comes onto a page, and what one asks it there.
import { expect, type Locator, type Page } from "playwright/test";
import type { App, How, State } from "./marks-links-app";
import { runApp } from "./run-app";
import { quiet } from "./waits";

export type Shown = Window & { app: App };
export const SIZE = [400, 640] as const;

export async function open(page: Page): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await runApp(page, "marks-links-app.ts", SIZE, true);
}
export async function play(page: Page, how: How = {}): Promise<void> {
  await page.evaluate((to) => (window as unknown as Shown).app.play(to), how);
  if (!how.isPlain) {
    await expect(page.locator("canvas")).toBeVisible();
  }
  await quiet(page);
}
export const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.set(to), change);
/** What code has heard, and where the app has gone by itself. */
export const heard = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.heard);
/** What `watch` has said. */
export const said = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.said);
export const linkTo = (page: Page, name: string): Locator =>
  page.getByRole("link", { name, exact: true });
