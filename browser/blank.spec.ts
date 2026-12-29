// A page stays blank, and `watch` says why: once, with its name, and what to do.
import { expect, type Page, test } from "playwright/test";
import type { Blank } from "./blank-app";
import { runApp } from "./run-app";

type Shown = Window & { readonly blank: Blank };
type Does = "play" | "show" | "close";
const HIGH = "width:300px;height:200px";
const NO_HEIGHT =
  "one sees nothing of this page, because its element has no height. Give it one, such as `height: 100dvh`";
const SECOND =
  "the style sheets in this document are those of another page, and there's room for one. Put this page into a shadow root, or bring it with `page.show(next)`";

/** Does something in the window with one of the small pages. */
const does = <D extends Does>(page: Page, what: D, ...of: Parameters<Blank[D]>): Promise<void> =>
  page.evaluate(
    ([name, all]) =>
      ((window as unknown as Shown).blank[name] as (...given: readonly unknown[]) => void)(...all),
    [what, of] as const,
  );
const style = (page: Page, id: string, css: string): Promise<void> =>
  page.locator(`#${id}`).evaluate((element: HTMLElement, text) => {
    element.style.cssText = text;
  }, css);
const said = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => [...(window as unknown as Shown).blank.said]);
/** By the time that the engine draws a page, `watch` has looked at it. */
const expectDrawn = (page: Page, ...ids: readonly string[]): Promise<void> =>
  expect.poll(() => page.evaluate(() => (window as unknown as Shown).blank.drawn)).toEqual(ids);

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  // It has an element of its own for each page.
  await runApp(page, "blank-app.ts", [0, 0], true);
});

test("because its element has no height", async ({ page }) => {
  await does(page, "play", "flat", "Dinner", "width:300px");
  await expect.poll(() => said(page)).toEqual([`Dinner: ${NO_HEIGHT}`]);
  // As soon as it has one, all is well.
  await style(page, "flat", HIGH);
  await expectDrawn(page, "flat");
  await expect(page.getByText("What do we eat?")).toBeVisible();
  expect(await said(page)).toHaveLength(1);
});

test("but not when somebody has hidden it, or while its data is on its way", async ({ page }) => {
  await does(page, "play", "page", "Dinner", `display:none;${HIGH}`);
  await style(page, "page", HIGH);
  await expectDrawn(page, "page");
  await does(page, "show", "page", ["Soup"]);
  await expect(page.getByText("Soup")).toBeVisible();
  expect(await said(page)).toEqual([]);
});

test("because a server has sent something else than text", async ({ page }) => {
  await does(page, "play", "page", "Dinner", HIGH);
  await does(page, "show", "page", ["Soup", 2, 3]);
  await does(page, "show", "page", ["Soup", 2, 3, 4]);
  await expect(page.getByRole("listitem")).toHaveCount(4);
  await expectDrawn(page, "page");
  expect(await said(page)).toEqual([
    "Dinner.Dish.Name: it stays blank, because its words are a number. Give it text, such as `${count}`",
  ]);
});

test("because its document has the style sheets of another page", async ({ page }) => {
  await does(page, "play", "first", "Dinner", HIGH);
  await expectDrawn(page, "first");
  // A shadow root has room for one of its own.
  await does(page, "play", "apart", "Lamps", HIGH, true);
  await expectDrawn(page, "first", "apart");
  expect(await said(page)).toEqual([]);
  await does(page, "play", "second", "Lamps", HIGH);
  await expectDrawn(page, "first", "apart", "second");
  expect(await said(page)).toEqual([`Lamps: ${SECOND}`]);
  // Those of a page that is gone are still there. For the same page once more, they're the right ones.
  await does(page, "close", "first");
  await does(page, "close", "second");
  await does(page, "play", "again", "Dinner", HIGH);
  await expectDrawn(page, "first", "apart", "second", "again");
  expect(await said(page)).toHaveLength(1);
  await does(page, "close", "again");
  await does(page, "play", "third", "Lamps", HIGH);
  await expectDrawn(page, "first", "apart", "second", "again", "third");
  expect(await said(page)).toEqual([`Lamps: ${SECOND}`, `Lamps: ${SECOND}`]);
});
