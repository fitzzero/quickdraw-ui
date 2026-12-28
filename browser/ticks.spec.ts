// Whoever ticks something off stays where they are, also when that goes elsewhere. Only whoever types in it, or has pressed it
// with a key, goes along.
import { expect, type Locator, type Page, test } from "playwright/test";
import { runApp } from "./run-app";
import { drawn } from "./talk";
import type { App } from "./ticks-app";

type Shown = Window & { app: App };
const [WIDE, HIGH] = [390, 600];
test.use({
  ...{ viewport: { width: WIDE, height: HIGH }, hasTouch: true },
  // Nothing glides, so every row is where it goes.
  contextOptions: { reducedMotion: "reduce" },
});
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});

const say = (page: Page, how: Partial<Pick<App, "goesTo" | "after">>): Promise<void> =>
  page.evaluate((to) => void Object.assign((window as unknown as Shown).app, to), how);
/** The rows by their numbers in the list. What somebody has written there says which is which. */
const rows = (page: Page): Promise<Readonly<Record<string, number>>> =>
  page
    .locator(".r")
    .evaluateAll((all) =>
      Object.fromEntries(
        all.map((one) => [one.querySelector("input")?.value, one.getBoundingClientRect().top]),
      ),
    );
const switchAt = (page: Page, at: number): Locator => page.getByRole("switch").nth(at);
const fieldAt = (page: Page, at: number): Locator => page.getByRole("textbox").nth(at);
const scrollTo = async (page: Page, by: number): Promise<void> => {
  await page.locator(".v").evaluate((view, top) => {
    view.scrollTop = top;
  }, by);
  // At rest, the page takes a look at what one sees.
  await page.waitForTimeout(250);
  await drawn(page);
};
const isInSight = (page: Page, name: string): Promise<boolean> =>
  rows(page).then(({ [name]: top = Number.NaN }) => top >= -1 && top < HIGH - 20);

const HANDS = {
  "the mouse": (what: Locator) => what.click(),
  "a finger": (what: Locator) => what.tap(),
} as const;
for (const isPlain of [false, true]) {
  const who = `drawn by the ${isPlain ? "browser" : "engine"}`;
  for (const hand of ["the mouse", "a finger"] as const) {
    test(`whoever ticks something off with ${hand} stays there (${who})`, async ({ page }) => {
      await runApp(page, "ticks-app.ts", [WIDE, HIGH], isPlain);
      const heading = page.getByRole("heading", { name: "To pack" });
      const at = await heading.boundingBox();
      await HANDS[hand](switchAt(page, 0));
      await drawn(page);
      expect(await heading.boundingBox()).toEqual(at);
      for (const goesTo of ["end", "beginning"] as const) {
        for (const after of [undefined, 100]) {
          await say(page, { goesTo, after });
          await scrollTo(page, 700);
          const before = await rows(page);
          const seen = Object.entries(before).filter(([, top]) => top > 0 && top < HIGH - 60);
          const names = seen.sort(([, one], [, other]) => one - other).map(([name]) => name);
          const [first = "", pressed = "", next = ""] = names.slice(1);
          const order = Object.values(before).sort((one, other) => one - other);
          const number = order.indexOf(before[pressed] ?? 0);
          await HANDS[hand](switchAt(page, number));
          await page.waitForTimeout(after === undefined ? 0 : 250);
          await drawn(page);
          const now = await rows(page);
          const message = `to the ${goesTo}, after ${after}`;
          expect(now[first], message).toBeCloseTo(before[first] ?? 0, 0);
          // The next one has the place of the one that has gone.
          expect(now[next], message).toBeCloseTo(before[pressed] ?? 0, 0);
        }
      }
    });
  }

  test(`whoever does it with a key sees where it is now (${who})`, async ({ page }) => {
    await runApp(page, "ticks-app.ts", [WIDE, HIGH], isPlain);
    for (const [goesTo, by, at] of [
      ["end", 0, 1],
      ["beginning", 1200, 25],
    ] as const) {
      for (const after of [undefined, 100]) {
        await say(page, { goesTo, after });
        await scrollTo(page, by);
        const name = await fieldAt(page, at).inputValue();
        await switchAt(page, at).focus();
        await page.keyboard.press("Space");
        await page.waitForTimeout(after === undefined ? 0 : 250);
        await drawn(page);
        expect(await isInSight(page, name), `to the ${goesTo}, after ${after}`).toBe(true);
        await expect(switchAt(page, goesTo === "end" ? 39 : 0)).toBeFocused();
      }
    }
  });

  test(`whoever types in it goes along, and nobody goes with somebody else (${who})`, async ({
    page,
  }) => {
    await runApp(page, "ticks-app.ts", [WIDE, HIGH], isPlain);
    await fieldAt(page, 2).focus();
    await page.keyboard.press("End");
    await page.keyboard.type("!");
    await drawn(page);
    expect(await isInSight(page, "Thing 2!")).toBe(true);
    await expect(fieldAt(page, 39)).toBeFocused();
    // Now somebody else packs the one whose switch has the focus here.
    await scrollTo(page, 0);
    await switchAt(page, 1).focus();
    await page.evaluate(() => (window as unknown as Shown).app.pack(1));
    await drawn(page);
    expect(await page.locator(".v").evaluate(({ scrollTop }) => scrollTop)).toBe(0);
  });
}
