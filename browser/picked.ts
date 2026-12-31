// What the tests of a day, a time and a color have in common: a trip in a page of its own, and what one reads in its fields.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { App, Given, State } from "./picked-app";
import { runApp } from "./run-app";
import { quiet } from "./waits";

type Shown = Window & { readonly app: App };
export const LABEL = "When does it begin?";
export const SIZE = { width: 400, height: 700 };

/** `given` is there before the page is. */
export async function open(page: Page, isPlain: boolean, given: Given = {}): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await page.addInitScript((all) => Object.assign(window, all), given);
  await runApp(page, "picked-app.ts", [SIZE.width, SIZE.height], isPlain || given.isAhead === true);
}
/** The script comes to a page that a build has written. */
export async function play(page: Page, isPlain: boolean): Promise<void> {
  await page.evaluate((is) => {
    document.getElementById("app")?.toggleAttribute("data-plain", is);
    (window as unknown as Shown).app.play();
  }, isPlain);
  await expect(page.locator("canvas")).toBeVisible({ visible: !isPlain });
}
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
      await open(page, isPlain);
      await run(page, browserName);
    });
  }
}
export const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.set(() => to), change);
export const heard = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.heard());
/** Waits until code has heard all of this since the last time that somebody asked. Which field they have left is only told where one asks for that. */
export async function expectHeard(page: Page, what: readonly string[]): Promise<void> {
  const all: string[] = [];
  const isAsked = what.some((one) => one.endsWith("left"));
  const more = async (): Promise<readonly string[]> => {
    all.push(...(await heard(page)));
    return all.filter((one) => isAsked || !one.endsWith("left"));
  };
  await expect.poll(more).toEqual(what);
}
/** Nobody does anything, or not more than half of something. */
export async function expectSilence(page: Page): Promise<void> {
  await quiet(page);
  await expectHeard(page, []);
}
export const start = (page: Page): Locator => page.getByLabel(LABEL, { exact: true });
export const born = (page: Page): Locator => page.getByLabel("Your birthday", { exact: true });
export const at = (page: Page): Locator => page.getByLabel("Choose a time", { exact: true });
export const ink = (page: Page): Locator => page.getByLabel("Choose a color", { exact: true });
export const name = (page: Page): Locator => page.getByRole("textbox", { name: "Your name" });
/** What lies on a field, and whether that's what one reads, or the browser shows its own words. */
export const readOn = (field: Locator): Promise<string> =>
  field.evaluate((one) => {
    const words = one.nextElementSibling?.firstElementChild as HTMLElement;
    const isSeen = getComputedStyle(words).visibility === "visible" && words.textContent !== "";
    const isHint = one.matches("[data-reads~=hint]");
    const isBrowsers = getComputedStyle(one).opacity === "1";
    return isSeen
      ? `${words.textContent}${isHint ? " (hint)" : ""}`
      : isBrowsers
        ? "the browser's own"
        : "nothing";
  });
export const expectRead = (field: Locator, words: string): Promise<void> =>
  expect.poll(() => readOn(field)).toBe(words);
/** Types month, day and year, as somebody does who writes them in this order. Safari doesn't go on to the next part by itself. */
export async function typeDay(
  page: Page,
  browserName: string,
  ...parts: readonly string[]
): Promise<void> {
  for (const [k, part] of parts.entries()) {
    if (k > 0 && browserName === "webkit") {
      await page.keyboard.press("ArrowRight");
    }
    await page.keyboard.type(part);
  }
}
