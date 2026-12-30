// Somebody has set larger letters in their browser, and does nothing else for it. Then all letters of a page count from there,
// nothing is cut off, and nothing lies over anything. That's for every page of the drawing that a new board begins with.
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "playwright/test";
import type { App, Sized } from "./any-app";
import { setLetters, USUAL } from "./letter-size";
import { LOOKS } from "./looks";
import { drawnBy, flip, openPage } from "./pages";
import { expectSame, photoOf } from "./pictures";
import { runApp } from "./run-app";
import { quiet } from "./waits";

type Shown = Window & { app: App };
const TEXT = readFileSync("src/board/app.txt", "utf8");
async function open(page: Page, look?: string, drawing = TEXT): Promise<readonly Sized[]> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await runApp(page, "any-app.ts", [1280, 800], true);
  return page.evaluate(([text, file]) => (window as unknown as Shown).app.take(text, file), [
    drawing,
    look,
  ] as const);
}
async function show(page: Page, { screen, wide, high }: Sized, isDrawn = false): Promise<void> {
  await page.setViewportSize({ width: wide, height: high });
  await page.evaluate(
    ([name, width, height, is]) => {
      const root = document.getElementById("app") as HTMLElement;
      Object.assign(root.style, { width: `${width}px`, height: `${height}px` });
      (window as unknown as Shown).app.show({ screen: name, isDrawn: is });
    },
    [screen, wide, high, isDrawn] as const,
  );
}
/** The size of the letters of each text on the page, in its order. */
const sizes = (page: Page): Promise<readonly number[]> =>
  page
    .locator("#app [class^=b]:not(:has([class^=b]))")
    .evaluateAll((all) =>
      all.flatMap((one) =>
        one.checkVisibility() && one.textContent
          ? [Number.parseFloat(getComputedStyle(one).fontSize)]
          : [],
      ),
    );
/**
 * What has too little room on any page, with whatever somebody can pick there, and what the engine puts elsewhere. In the lab,
 * each list has three rows, and on a phone, some have no room for them. So with the usual letters, that's how it's drawn.
 */
const wrongAt = (page: Page, all: readonly Sized[], by: number): Promise<readonly string[]> =>
  page.evaluate(
    async ([screens, larger]) => {
      const { app } = window as unknown as Shown;
      const root = document.getElementById("app") as HTMLElement;
      const found: string[] = [];
      for (const size of screens) {
        const { screen, wide, high } = size;
        Object.assign(root.style, { width: `${wide}px`, height: `${high}px` });
        // A page hears of its size with the next frame.
        for (let frame = 0; frame < 2; frame++) {
          await new Promise(requestAnimationFrame);
        }
        for (const picked of app.picks(screen)) {
          const where = `${screen} ${JSON.stringify(picked)}`;
          app.show({ screen, picked });
          // How large something is for a finger, a look says, and that's another matter.
          const room = larger > 1 ? app.room().filter((one) => !one.includes("a finger")) : [];
          const [, ...apart] = app.compare({ screen, picked }, size, larger);
          found.push(...[...room, ...apart].map((one) => `${where}: ${one}`));
        }
      }
      return found;
    },
    [all, by] as const,
  );

for (const size of [16, 20, 24, 32]) {
  test(`with letters of ${size} pixels, nothing is cut off, and both layouts agree`, async ({
    page,
  }) => {
    await setLetters(page, size);
    const all = await open(page);
    await setLetters(page, size);
    expect(await wrongAt(page, all, size / USUAL)).toEqual([]);
  });
}
for (const look of LOOKS) {
  test(`in ${look}, neither at twice the size`, async ({ page }) => {
    const all = await open(page, look);
    await setLetters(page, USUAL * 2);
    expect(await wrongAt(page, all, 2)).toEqual([]);
  });
}

/** What stands in the first one is as long as its box, and in the second one somebody has chosen something. */
const CHOICES = `Order: screen, 390 x 400
  Size label: text "Shirt size", for Size
  Size: choice "Choose a size that fits you really well"
  Row: row
    Fit: choice "How should it fit", rest
    Go: button "Go"
  Color: choice "Any color", 130 wide, 44 high
`;
test("in a choice, one can read all of it with larger letters, whoever draws it", async ({
  page,
}) => {
  const [order] = await open(page, undefined, CHOICES);
  const letters = page.getByRole("combobox").evaluateAll.bind(page.getByRole("combobox"));
  const now = (): Promise<readonly number[]> =>
    letters((all) => all.map((one) => Number.parseFloat(getComputedStyle(one).fontSize)));
  await show(page, order as Sized);
  for (const size of [USUAL, USUAL * 1.5, USUAL * 2]) {
    await setLetters(page, size);
    await expect.poll(() => sizes(page)).toContain(size);
    expect(await wrongAt(page, [order as Sized], size / USUAL)).toEqual([]);
    const [long = 0, short] = await now();
    expect(short).toBe(size);
    // As in a field, words that have no room get smaller again, and never smaller than they are drawn.
    expect(long).toBeGreaterThanOrEqual(USUAL);
    expect(long < size).toBe(size > USUAL);
    await show(page, order as Sized);
    await expect(page.locator("#app canvas")).toBeHidden();
    const html = await photoOf(page);
    await show(page, order as Sized, true);
    await expect(page.locator("#app canvas")).toBeVisible();
    await expectSame(page, test.info(), { html, engine: await photoOf(page) });
  }
});

/** Somebody sets them in their browser, or the app has a setting of its own for that. */
const WAYS: Readonly<Record<string, (page: Page, by: number) => Promise<void>>> = {
  somebody: (page, by) => setLetters(page, USUAL * by),
  "the app": (page, by) =>
    page.evaluate((times) => (window as unknown as Shown).app.wear(times), by),
};
for (const [who, change] of Object.entries(WAYS)) {
  test(`${who} changes the letters while the page is open, and nothing else begins anew`, async ({
    page,
  }) => {
    const all = await open(page);
    const chat = all.find(({ screen }) => screen === "One chat phone");
    if (!chat) {
      throw new Error("the drawing has no chat");
    }
    await show(page, chat, true);
    await expect(page.locator("#app canvas")).toBeVisible();
    const before = await sizes(page);
    const field = page.getByRole("textbox", { name: "Type a message..." });
    await field.fill("Low tide");
    await field.evaluate((one) => Object.assign(window, { field: one }));
    await change(page, 2);
    await expect.poll(() => sizes(page)).toEqual(before.map((size) => size * 2));
    // It's the same field, with the focus and all that somebody has typed.
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("Low tide");
    expect(
      await field.evaluate((one) => (window as unknown as { field: Element }).field === one),
    ).toBe(true);
    await change(page, 1);
    await expect.poll(() => sizes(page)).toEqual(before);
  });
}

test("a page that was closed comes back in the letters that somebody wants by then", async ({
  page,
}) => {
  const all = await open(page);
  const scores = all.find(({ screen }) => screen === "High scores phone");
  if (!scores) {
    throw new Error("the drawing has no scores");
  }
  await show(page, scores);
  const usual = await sizes(page);
  for (const by of [2, 1, 1.5]) {
    await page.evaluate(() => (window as unknown as Shown).app.close());
    await setLetters(page, USUAL * by);
    await page.evaluate(() => (window as unknown as Shown).app.play());
    await expect.poll(() => sizes(page)).toEqual(usual.map((size) => size * by));
    await quiet(page);
    expect(await sizes(page)).toEqual(usual.map((size) => size * by));
  }
});

test("the engine draws larger letters as the browser does", async ({ page }) => {
  const all = await open(page);
  await setLetters(page, USUAL * 2);
  for (const screen of ["High scores phone", "Sign in"]) {
    const one = all.find((some) => some.screen === screen);
    if (one) {
      await show(page, one);
      await expect(page.locator("#app canvas")).toBeHidden();
      const html = await photoOf(page);
      await show(page, one, true);
      await expect(page.locator("#app canvas")).toBeVisible();
      await expectSame(page, test.info(), { html, engine: await photoOf(page) });
    }
  }
});

test("a page from a build has these letters as well when it gets another look at once", async ({
  page,
}) => {
  const all = await open(page);
  await setLetters(page, USUAL * 2);
  const one = all.find(({ screen }) => screen === "Sign in phone");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate((screen) => {
    const root = document.getElementById("app") as HTMLElement;
    Object.assign(root.style, { width: "390px", height: "844px" });
    const { app } = window as unknown as Shown;
    app.write({ screen });
    app.play(true);
    app.wear();
  }, one?.screen ?? "");
  await expect(page.locator("#app canvas")).toBeVisible();
  await quiet(page);
  const engine = await photoOf(page);
  await show(page, one as Sized);
  await expect(page.locator("#app canvas")).toBeHidden();
  await expectSame(page, test.info(), { html: await photoOf(page), engine });
  expect(Math.min(...(await sizes(page)))).toBeGreaterThan(USUAL);
});

for (const [count, width, there] of [
  [300, 390, "all of its rows, each as high as its words"],
  [1500, 390, "only the rows that one sees, all of them equally high"],
  // Here, some names need more lines than a row has room for, with whatever font.
  [1500, 300, "rows that lie on no other one, also when their words have no room"],
] as const) {
  test(`a list of ${count} has ${there}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openPage(page, `chats/${count} chats`);
    await setLetters(page, USUAL * 2);
    const rows = page.locator(".qd .r>*");
    // A chat is drawn 72 pixels high.
    await expect.poll(() => rows.first().evaluate((one) => one.clientHeight)).toBe(144);
    if (count === 300) {
      await expect(rows).toHaveCount(count);
    } else {
      expect(await rows.count()).toBeLessThanOrEqual(200);
      await expect(rows.first()).toHaveCSS("overflow-y", "clip");
    }
    await page.locator(".qd .v").evaluate((view) => {
      view.scrollTop = view.scrollHeight / 2;
    });
    await quiet(page);
    const engine = await photoOf(page);
    await flip(page);
    await drawnBy(page, "HTML");
    await expectSame(page, test.info(), { html: await photoOf(page), engine });
  });
}

test("a page that a build has written has these letters before its code comes", async ({
  page,
}) => {
  const [one] = await open(page);
  await setLetters(page, USUAL * 2);
  await page.evaluate(
    (screen) => (window as unknown as Shown).app.write({ screen }),
    one?.screen ?? "",
  );
  const before = await sizes(page);
  await page.evaluate(() => (window as unknown as Shown).app.play());
  expect(before.length).toBeGreaterThan(10);
  expect(await sizes(page)).toEqual(before);
  expect(Math.min(...before)).toBeGreaterThan(USUAL);
});
