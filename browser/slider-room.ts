// The page of slider-app.ts, as its tests use it: with a hand or a key on one side, and what code has heard on the other.
import { expect, type Locator, type Page, test } from "playwright/test";
import { runApp } from "./run-app";
import { knobOf } from "./slider";
import type { App, State } from "./slider-app";

export type Shown = Window & { readonly app: App };
export const LOUD = "Loudness";
/** Runs a test twice: while the engine draws the page, and while the browser does. */
export function always(
  name: string,
  run: (page: Page, browserName: string) => Promise<void>,
): void {
  for (const isPlain of [false, true]) {
    test(`${name} (drawn by the ${isPlain ? "browser" : "engine"})`, async ({
      page,
      browserName,
    }) => {
      page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
      await runApp(page, "slider-app.ts", [400, 600], isPlain);
      await run(page, browserName);
    });
  }
}
export const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.set(() => to), change);
export const heard = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.heard());
export const said = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.said);
/** What stands at the top beside the buttons: where each knob is, or what code says. */
export const says = (page: Page, words: string): Promise<void> =>
  expect(page.getByText(words, { exact: true })).toBeVisible();
export const button = (page: Page, name: string): Locator =>
  page.getByRole("button", { name, exact: true });

export const expectKnob = async (what: Locator, at: string, value: string): Promise<void> => {
  await expect.poll(() => knobOf(what)).toBe(at);
  await expect(what).toHaveValue(value);
};
