// With letters so large that hardly anything has room, one still gets to everything: to all words and buttons, and to the rows of
// a list that stands below others. Those pages are hardest on a phone, and those of a desk in a small window.
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "playwright/test";
import { writeText } from "#bones/text";
import { DRAWINGS } from "../demo/drawings";
import type { App } from "./any-app";
import { setLetters, USUAL } from "./letter-size";
import { unreached } from "./reach";
import { runApp } from "./run-app";
import { quiet } from "./waits";

type Shown = Window & { app: App };
type Size = readonly [wide: number, high: number];
/** Two small phones, and a usual one. */
const PHONES: readonly Size[] = [
  [320, 640],
  [375, 667],
  [390, 844],
];
const DESKS: readonly Size[] = [
  [1024, 640],
  [1280, 800],
];
const LETTERS = [1.3, 2, 3.1];
const TEXTS = {
  "a new board": readFileSync("src/board/app.txt", "utf8"),
  ...Object.fromEntries(
    Object.entries(DRAWINGS).map(([name, drawing]) => [name, writeText(drawing)]),
  ),
};
/** All that the pages for phones or for desks in this drawing show, with whatever somebody can pick there. */
async function wrongIn(page: Page, text: string, isPhone: boolean): Promise<readonly string[]> {
  const all = await page.evaluate((one) => (window as unknown as Shown).app.take(one), text);
  const found: string[] = [];
  for (const { screen } of all.filter(({ wide }) => wide < 500 === isPhone)) {
    const picks = await page.evaluate((one) => (window as unknown as Shown).app.picks(one), screen);
    for (const picked of picks) {
      await page.evaluate((asked) => (window as unknown as Shown).app.show(asked), {
        screen,
        picked,
      });
      const where = `${screen} ${JSON.stringify(picked)}`;
      found.push(...(await unreached(page)).map((one) => `${where}: ${one}`));
    }
  }
  return found;
}

const ALL = Object.entries(TEXTS).flatMap(
  ([name, text]) =>
    [
      [`the phone pages of ${name}`, text, PHONES],
      [`the pages for a desk of ${name}`, text, DESKS],
    ] as const,
);
for (const [where, text, windows] of ALL) {
  test(`one gets to everything on ${where}`, async ({ page }) => {
    page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
    await runApp(page, "any-app.ts", [390, 844], true);
    for (const [width, height] of windows) {
      await page.setViewportSize({ width, height });
      await page.evaluate(
        ([wide, high]) => {
          const root = document.getElementById("app") as HTMLElement;
          Object.assign(root.style, { width: `${wide}px`, height: `${high}px` });
        },
        [width, height] as const,
      );
      for (const by of LETTERS) {
        await setLetters(page, Math.round(USUAL * by));
        await quiet(page);
        const wrong = await wrongIn(page, text, windows === PHONES);
        expect.soft(wrong, `${width} x ${height}, ${by} times`).toEqual([]);
      }
    }
  });
}

for (const path of [
  ...["harbour/index.html?still", "charts/", "meters/", "talk/?every=0", "scores/?every=0"],
  ...["chats/", "garden/?look=office", "garden/?look=quickdraw", "members/", "menus/", "team/"],
]) {
  test(`one gets to everything on a phone and on a desk in ${path}`, async ({ page }) => {
    page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${path}`);
    await expect(page.locator("#app canvas")).toBeVisible();
    for (const [width, height] of [...PHONES, ...DESKS]) {
      await page.setViewportSize({ width, height });
      for (const by of LETTERS) {
        await setLetters(page, Math.round(USUAL * by));
        await quiet(page);
        expect.soft(await unreached(page), `${width} x ${height}, ${by} times`).toEqual([]);
      }
    }
  });
}
