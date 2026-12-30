// However a page has become what it is, each of its boxes stands in the same place. A build can write it ahead, and somebody sees
// that before its code comes, so nothing jumps then. And an app can put on larger letters while the page runs. That's for every
// page of every drawing.
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "playwright/test";
import { writeText } from "#bones/text";
import { DRAWINGS } from "../demo/drawings";
import type { App, Sized } from "./any-app";
import { LOOKS } from "./looks";
import { runApp } from "./run-app";

type Shown = Window & { app: App };
/** Two boxes in a row take the rest, each in a state of its own. So their words stand one step further in. */
const HEADS = `Page: screen, 390 x 844
  Head: row
    Heading: title "Night walk", rest, only in shown
    Edit: button "Edit", only in shown
    New heading: field "What's it called?", rest, only in changing
  Card
    Line: row
      Name: title "A second title, long enough for another line on a phone", rest
      Go: link "Go"
    Below: text "This stands below"`;
const TEXTS: Readonly<Record<string, string>> = {
  "a page with a title in a row": HEADS,
  "a new board": readFileSync("src/board/app.txt", "utf8"),
  ...Object.fromEntries(
    Object.entries(DRAWINGS).map(([name, drawing]) => [name, writeText(drawing)]),
  ),
};

/** Opens a page for this drawing, and says which ones there are in it. */
async function take(page: Page, text: string, look?: string): Promise<readonly Sized[]> {
  await runApp(page, "any-app.ts", [1280, 800], true);
  const all = await page.evaluate(
    ([one, file]) => (window as unknown as Shown).app.take(one, file),
    [text, look] as const,
  );
  expect(all.length).toBeGreaterThan(0);
  return all;
}
/**
 * Before the code comes, a browser rounds each column of a table by itself, and Firefox counts in 60ths of a pixel. So a box can be a
 * hair further on. Where these places are that close to the others, this says the same as those.
 */
const near = (places: readonly string[], others: readonly string[]): readonly string[] =>
  places.map((place, k) => {
    const [own, other] = [place, others[k] ?? ""].map((one) => one.split(" "));
    const isClose = own?.every(
      (size, at) => size === other?.[at] || Math.abs(Number(size) - Number(other?.[at])) < 0.11,
    );
    return isClose ? (others[k] ?? place) : place;
  });
/** Each drawing in the bones, and the one of a new board in each look. Some drawings have no page, only what runs behind one. */
const ALL: readonly (readonly [name: string, text: string, look?: string])[] = [
  ...Object.entries(TEXTS).filter(([, text]) => text.includes(": screen")),
  ...LOOKS.map((look) => [`a new board in ${look}`, TEXTS["a new board"] ?? "", look] as const),
];
for (const [name, text, look] of ALL) {
  test(`nothing moves when the code of a page comes, in ${name}`, async ({ page }) => {
    page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
    for (const one of await take(page, text, look)) {
      await page.setViewportSize({ width: one.wide, height: one.high });
      const [written, taken, alone] = await page.evaluate((asked) => {
        const { app } = window as unknown as Shown;
        app.clear(asked);
        app.write(asked);
        const before = app.places();
        app.play();
        const after = app.places();
        app.clear(asked);
        app.play();
        return [before, after, app.places()];
      }, one);
      const before = near(written, alone);
      expect.soft(before, `${one.screen}, before its code comes`).toEqual(alone);
      expect.soft(taken, `${one.screen}, when its code has come`).toEqual(alone);
    }
  });
}

/** An app can have a setting of its own for that. So a page puts on one of these after the other, and then the usual ones again. */
const LETTERS = [1.5, 2, 1];
for (const [name, text, look] of ALL) {
  test(`a page that puts on larger letters is the one that begins with them, in ${name}`, async ({
    page,
  }) => {
    page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
    for (const one of await take(page, text, look)) {
      await page.setViewportSize({ width: one.wide, height: one.high });
      const [anew, worn] = await page.evaluate(
        ([asked, sizes]) => {
          const { app } = window as unknown as Shown;
          app.clear(asked);
          app.show(asked);
          const begun = sizes.map((by) => {
            app.clear(asked);
            app.play(false, by);
            return app.places();
          });
          const changed = sizes.map((by) => {
            app.wear(by);
            return app.places();
          });
          return [begun, changed] as const;
        },
        [one, LETTERS] as const,
      );
      for (const [k, by] of LETTERS.entries()) {
        expect.soft(worn[k], `${one.screen}, ${by} times as large`).toEqual(anew[k]);
      }
    }
  });
}
