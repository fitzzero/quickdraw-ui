// Somebody reads a page in their own language. A browser's translator writes that into the HTML, and nobody tells a page.
// Our picture lies over it, so from then on the browser has to draw it.
import { expect, type Locator, type Page, test } from "playwright/test";
import { runApp } from "./run-app";
import type { App, State } from "./translated-app";
import { nothingFor } from "./waits";

type Shown = Window & { app: App };
const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.set(to), change);
const drawn = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.drawn);
const canvas = (page: Page): Locator => page.locator("canvas");
/** All words of the page, box by box. */
const words = (page: Page): Promise<readonly string[]> =>
  page
    .locator("#app [class^=b]:not(:has([class^=b]))")
    .evaluateAll((all) => all.flatMap(({ textContent }) => textContent || []));
/** Whether one sees them, or only what lies below them. */
const isSeen = (page: Page): Promise<boolean> =>
  page.locator("#app h1").evaluate((one) => getComputedStyle(one).color !== "rgba(0, 0, 0, 0)");

/** The two ways in which browsers do that. Each word gets a mark, so a test knows who has written it. */
const WAYS = {
  // Chrome and Edge put elements of their own in the place of each text.
  "with elements around the words": (): void => {
    for (const text of textsNow()) {
      const [outer, inner] = [document.createElement("font"), document.createElement("font")];
      outer.style.verticalAlign = "inherit";
      inner.style.verticalAlign = "inherit";
      inner.textContent = `«${text.data}»`;
      outer.append(inner);
      text.replaceWith(outer);
    }
    document.documentElement.classList.add("translated-ltr");
    function textsNow(): readonly Text[] {
      const [all, walker] = [[] as Text[], document.createTreeWalker(document.body, 4)];
      while (walker.nextNode()) {
        const { currentNode: node } = walker;
        if (node instanceof Text && node.parentElement?.closest("#app") && node.data.trim()) {
          all.push(node);
        }
      }
      return all;
    }
  },
  // Safari and Firefox change the words themselves.
  "in the place of the words": (): void => {
    const walker = document.createTreeWalker(document.getElementById("app") as Element, 4);
    while (walker.nextNode()) {
      const { currentNode: node } = walker;
      if (node instanceof Text && node.data.trim()) {
        node.data = `«${node.data}»`;
      }
    }
  },
} as const;

test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});
const open = async (page: Page): Promise<void> => {
  await runApp(page, "translated-app.ts", [390, 600], true);
};
const play = (page: Page, isPlain = false): Promise<void> =>
  page.evaluate((is) => (window as unknown as Shown).app.play(is), isPlain);

for (const [how, translate] of Object.entries(WAYS)) {
  test(`one sees a page that somebody translates ${how}`, async ({ page }) => {
    await open(page);
    await play(page);
    await expect(canvas(page)).toBeVisible();
    const before = await words(page);
    expect(before.length).toBeGreaterThan(14);
    await page.evaluate(translate);
    await expect(canvas(page)).toBeHidden();
    expect(await isSeen(page)).toBe(true);
    const after = before.map((one) => `«${one}»`);
    expect(await words(page)).toEqual(after);

    // What the app changes from then on is there as well, and all else stays translated.
    const { dishes } = await page.evaluate(() => (window as unknown as Shown).app.state());
    const others = dishes.map((dish) => (dish.id === 2 ? { ...dish, name: "Plum cake" } : dish));
    await set(page, { dishes: others });
    const now = after.map((one) => (one === "«Carrot cake»" ? "Plum cake" : one));
    expect(await words(page)).toEqual(now);
    // Rows come and go, and nothing gets stuck.
    await set(page, { dishes: others.slice(1) });
    await expect(page.getByText("Onion soup")).toHaveCount(0);
    expect(await words(page)).toHaveLength(now.length - 4);
    await set(page, { dishes: [...others, { id: 4, name: "Bread", who: "Dan" }] });
    await expect(page.getByText("Bread")).toBeVisible();
    await expect(canvas(page)).toBeHidden();
    expect(await drawn(page)).toEqual(["engine", "browser"]);
  });

  test(`one goes on seeing a page that somebody has translated ${how} before its code came`, async ({
    page,
  }) => {
    await open(page);
    await page.evaluate(() => (window as unknown as Shown).app.write());
    const before = await words(page);
    await page.evaluate(translate);
    await play(page);
    if (how === "in the place of the words") {
      // These could also be the words of an older build, and then ours are right. A translator sees that and does it again.
      expect(await words(page)).toEqual(before);
      await page.evaluate(translate);
    }
    await nothingFor(page, 400);
    await expect(canvas(page)).toBeHidden();
    expect(await words(page)).toEqual(before.map((one) => `«${one}»`));
    expect(await isSeen(page)).toBe(true);
  });
}

test("what a translator has written into a hint stays until the app has another one", async ({
  page,
}) => {
  await open(page);
  await play(page);
  await expect(canvas(page)).toBeVisible();
  await page.evaluate(WAYS["with elements around the words"]);
  const field = page.locator("#app input");
  await field.evaluate((one: HTMLInputElement) => {
    one.placeholder = "Ein Gericht dazu";
    one.setAttribute("aria-label", "Ein Gericht dazu");
  });
  await set(page, { isLoud: true });
  await expect(page.getByRole("switch")).toBeChecked();
  await expect(field).toHaveAttribute("placeholder", "Ein Gericht dazu");
  await expect(field).toHaveAccessibleName("Ein Gericht dazu");
  await set(page, { hint: "One more dish" });
  await expect(field).toHaveAttribute("placeholder", "One more dish");
});

test("a menu that opens in a row leaves the name of its button as a translator has written it", async ({
  page,
}) => {
  await open(page);
  await play(page);
  await expect(canvas(page)).toBeVisible();
  await page.evaluate(WAYS["with elements around the words"]);
  // Its words are only a sign, so it's called as in the drawing.
  const more = page.locator("#app").getByRole("listitem").nth(1).locator("button[aria-label]");
  await expect(more).toHaveAccessibleName("More");
  await more.evaluate((one) => one.setAttribute("aria-label", "Mehr"));
  for (const isOpen of [true, false]) {
    await more.click();
    await expect(more).toHaveAttribute("aria-expanded", `${isOpen}`);
    await expect(more).toHaveAccessibleName("Mehr");
  }
});

test("the engine goes on drawing when others only put something beside the words", async ({
  page,
}) => {
  await open(page);
  await play(page);
  await expect(canvas(page)).toBeVisible();
  // Such as the sign of a program that keeps passwords.
  await page.locator("#app input").evaluate((one) => {
    const sign = document.createElement("div");
    sign.textContent = "key";
    one.after(sign);
  });
  await set(page, { isLoud: true, hint: "Two\r\nlines" });
  await set(page, { dishes: [{ id: 9, name: "A line\r\nand another one", who: "" }] });
  await nothingFor(page, 300);
  await expect(canvas(page)).toBeVisible();
  expect(await drawn(page)).toEqual(["engine"]);
});

test("whoever develops an app hears why the engine doesn't draw it any more", async ({ page }) => {
  await open(page);
  await play(page);
  await expect(canvas(page)).toBeVisible();
  await page.evaluate(WAYS["in the place of the words"]);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as Shown).app.said))
    .toEqual([expect.stringMatching(/^Dinner: something else has changed words on this page/)]);
});
