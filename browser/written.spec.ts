// A build can write a page ahead, and somebody sees that before its code comes. Each box stands where it stands in the page that
// runs then, so nothing jumps. That's for every page of every drawing, and for whoever has set nothing about their letters.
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

/** Where each box stands that somebody sees, to a tenth of a pixel. */
const placesOn = (page: Page): Promise<readonly string[]> =>
  page.locator("#app [class^=b]").evaluateAll((all) =>
    all.flatMap((one) => {
      const { x, y, width, height } = one.getBoundingClientRect();
      const place = [x, y, width, height].map((size) => Math.round(size * 10) / 10);
      return one.checkVisibility() ? [`${one.className}: ${place.join(" ")}`] : [];
    }),
  );
/** Nothing is left of the page before, not even its style sheets. The window is as large as the drawing of the next one. */
async function clear(page: Page, { wide, high }: Sized): Promise<void> {
  await page.setViewportSize({ width: wide, height: high });
  await page.evaluate(
    ([width, height]) => {
      const root = document.getElementById("app") as HTMLElement;
      (window as unknown as Shown).app.close();
      for (const sheet of document.querySelectorAll("style[data-qd]")) {
        sheet.remove();
      }
      root.replaceChildren();
      Object.assign(root.style, { width: `${width}px`, height: `${height}px` });
    },
    [wide, high] as const,
  );
}
/** Where all boxes stand when a build has written the page, once its code has come, and when that has written it alone. */
async function placesIn(page: Page, one: Sized): Promise<readonly (readonly string[])[]> {
  const { screen } = one;
  await clear(page, one);
  await page.evaluate((name) => (window as unknown as Shown).app.write({ screen: name }), screen);
  const written = await placesOn(page);
  await page.evaluate(() => (window as unknown as Shown).app.play());
  const taken = await placesOn(page);
  await clear(page, one);
  await page.evaluate(() => (window as unknown as Shown).app.play());
  return [written, taken, await placesOn(page)];
}

/** Each drawing in the bones, and the one of a new board in each look. Some drawings have no page, only what runs behind one. */
const ALL: readonly (readonly [name: string, text: string, look?: string])[] = [
  ...Object.entries(TEXTS).filter(([, text]) => text.includes(": screen")),
  ...LOOKS.map((look) => [`a new board in ${look}`, TEXTS["a new board"] ?? "", look] as const),
];
for (const [name, text, look] of ALL) {
  test(`nothing moves when the code of a page comes, in ${name}`, async ({ page }) => {
    page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
    await runApp(page, "any-app.ts", [1280, 800], true);
    const all = await page.evaluate(
      ([one, file]) => (window as unknown as Shown).app.take(one, file),
      [text, look] as const,
    );
    expect(all.length).toBeGreaterThan(0);
    for (const one of all) {
      const [written, taken, alone] = await placesIn(page, one);
      expect.soft(written, `${one.screen}, before its code comes`).toEqual(alone);
      expect.soft(taken, `${one.screen}, when its code has come`).toEqual(alone);
    }
  });
}
