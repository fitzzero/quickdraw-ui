// Words that stand out in a text lie exactly where the browser has them: a piece in the middle of a line, one that goes on in the next
// one, and what lies behind it. That's by day and at night, in a look of its own, and with larger letters.
import { expect, type Page, type TestInfo, test } from "playwright/test";
import type { App } from "./marks-app";
import { expectSame, photoOf } from "./pictures";
import { runApp } from "./run-app";
import { quiet } from "./waits";

type Shown = Window & { app: App };
const [WIDE, HIGH] = [400, 1080];
test.use({ viewport: { width: WIDE, height: HIGH } });

async function open(page: Page, browserName: string, look: string, by = 1): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await runApp(page, "marks-app.ts", [WIDE, HIGH], true);
  await page.evaluate(
    ([name, larger, isSafari]) => {
      const { app } = window as unknown as Shown;
      const { messages } = app.state();
      // Where a single letter is, Safari only says in whole pixels. In a font whose kana aren't as wide as they are high, that shows,
      // also where no words stand out.
      app.set({ messages: messages.filter(({ id }) => !isSafari || id !== 5) });
      app.play({ look: name, by: larger });
    },
    [look, by, browserName === "webkit"] as const,
  );
  await expect(page.locator("canvas")).toBeVisible();
  await quiet(page);
}
/** The engine's picture is the one that the browser would show. */
async function expectNothingMoves(page: Page, info: TestInfo): Promise<void> {
  const engine = await photoOf(page);
  await page.evaluate(() => (window as unknown as Shown).app.setPlain(true));
  await expect(page.locator("canvas")).toBeHidden();
  await quiet(page);
  // Where a link has several pieces, Safari can leave out a pixel in the line below it. Ours goes on there, and at 3x that shows.
  const reach = info.project.name === "webkit 3x" ? 2 : 1;
  await expectSame(page, info, { html: await photoOf(page), engine }, { reach });
  expect(await page.evaluate(() => (window as unknown as Shown).app.said)).toEqual([]);
}

for (const [name, look, by] of [
  ["by day", "day", 1],
  ["at night", "night", 1],
  ["in a look that says how", "loud", 1],
  ["with larger letters", "loud", 1.5],
] as const) {
  test(`words that stand out are where the browser has them, ${name}`, async ({
    page,
    browserName,
  }, info) => {
    await open(page, browserName, look, by);
    await expectNothingMoves(page, info);
  });
}
test("where a piece begins in the middle of an Arabic word, its letters join as the browser joins them", async ({
  page,
  browserName,
}, info) => {
  await open(page, browserName, "day");
  await page.evaluate(() => {
    const { app } = window as unknown as Shown;
    const { words, bold } = app.make;
    // In a title, bold words have the same letters as those around them. In some browsers, only those join.
    app.set({
      heading: words("سأ", bold("شرب"), " ال", bold("قه"), "وة"),
      intro: words("صب", bold("اح"), " الخير، سل", bold("ام"), " والسل", bold("ام"), " لك"),
    });
  });
  await quiet(page);
  await expectNothingMoves(page, info);
});
for (const look of ["loud", "day"]) {
  test(`a link that a hand is on looks as the browser shows it, in the look "${look}"`, async ({
    page,
    browserName,
  }, info) => {
    await open(page, browserName, look);
    // It goes on in the next line, so there is something behind it in two places.
    await page.getByRole("link", { name: "the plan for all" }).hover();
    await quiet(page);
    await expectNothingMoves(page, info);
  });
}
test("and so they are when it gets dark, and in another look that the page puts on", async ({
  page,
  browserName,
}, info) => {
  // Between these two, the page glides.
  await open(page, browserName, "calm");
  await page.evaluate(() => (window as unknown as Shown).app.wear("loud"));
  await page.emulateMedia({ colorScheme: "dark" });
  await quiet(page);
  await expectNothingMoves(page, info);
});
